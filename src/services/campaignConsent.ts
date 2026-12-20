import { Platform } from 'react-native';
import { api, publicApi } from './api';

const web = () => Platform.OS === 'web' && typeof window !== 'undefined';
const version = '2026-12-20';
type Landing = { campaign: string; click: Record<string, string> };
type Choice = {
  version: string;
  send: boolean;
  secret: string | null;
  receipt?: string;
  expiresAt?: number;
  revoking?: boolean;
  pending?: string;
};
export type CampaignSettings = {
  key: string;
  send: boolean;
  enabled: boolean;
  decided: boolean;
  account: boolean;
  paused?: boolean;
};
let landing: Landing | undefined;
let active: CampaignSettings | undefined;
let generation = 0;
let disabledUntil = 0;
const valid = (s: unknown): s is string => typeof s === 'string' && /^[a-f0-9]{64}$/.test(s);

// Strip the ad parameters before navigation or links reuse the address.
// Only keep a candidate in page memory until the separate advertising choice.
export function readCampaign(url: URL): Landing | undefined {
  const campaign = url.searchParams.get('hera_campaign');
  const click: Record<string, string> = {};
  for (const k of ['gclid', 'gbraid', 'wbraid']) {
    const value = url.searchParams.get(k);
    if (value && /^[A-Za-z0-9_.~-]{1,512}$/.test(value)) click[k] = value;
    url.searchParams.delete(k);
  }
  url.searchParams.delete('hera_campaign');
  if (!campaign || !/^[1-9]\d{0,19}$/.test(campaign)) return;
  if (
    !/^\/(?:especialista\/[^/]+|e\/[^/]+|especialistas|psicologos-online|psicologos\/[^/]+|reservar\/[^/]+)?\/?$/.test(
      url.pathname
    )
  )
    return;
  return { campaign, click };
}
export function captureCampaignLanding() {
  if (!web() || !window.location?.href) return;
  const url = new URL(window.location.href);
  if (!['hera_campaign', 'gclid', 'gbraid', 'wbraid'].some((key) => url.searchParams.has(key))) return;
  landing = readCampaign(url);
  if (url.href !== window.location.href) {
    try {
      window.history.replaceState(window.history.state, '', url.href);
    } catch {
      landing = undefined;
    }
  }
}
captureCampaignLanding();
const saved = (key: string): Choice | undefined => {
  const raw = window.localStorage.getItem(key);
  if (!raw) return;
  const data: unknown = JSON.parse(raw);
  if (
    !data ||
    typeof data !== 'object' ||
    !('version' in data) ||
    typeof data.version !== 'string' ||
    !('send' in data) ||
    typeof data.send !== 'boolean' ||
    !('secret' in data) ||
    !(data.secret === null || valid(data.secret))
  )
    return;
  return {
    version: data.version,
    send: data.send,
    secret: data.secret,
    receipt: 'receipt' in data && valid(data.receipt) ? data.receipt : undefined,
    expiresAt: 'expiresAt' in data && typeof data.expiresAt === 'number' ? data.expiresAt : undefined,
    revoking: 'revoking' in data && data.revoking === true,
    pending: 'pending' in data && valid(data.pending) ? data.pending : undefined,
  };
};
function write(key: string, choice: Choice) {
  window.localStorage.setItem(key, JSON.stringify(choice));
}
const randomKey = () =>
  Array.from(window.crypto.getRandomValues(new Uint8Array(32)), (b) => b.toString(16).padStart(2, '0')).join('');
export function stopCampaign(discard = false) {
  active = undefined;
  generation++;
  if (discard) {
    landing = undefined;
    disabledUntil = 0;
  }
}

async function applyVisit(settings: CampaignSettings, choice: Choice, epoch: number) {
  if (!choice.secret || choice.revoking || epoch !== generation) return;
  const source = landing;
  if (!source) {
    active = settings;
    return;
  }
  // Invalidate the previous receipt while a new candidate is checked. A slow
  // response must never overwrite a later visit or a withdrawal in another tab.
  const pending = randomKey();
  const previous = { ...choice, pending: undefined };
  write(settings.key, { ...choice, pending, receipt: undefined, expiresAt: undefined });
  landing = undefined;
  const params = {
    version,
    send: settings.send,
    secret: choice.secret,
    accepted: true,
    campaign: source.campaign,
    ...(settings.send && Object.keys(source.click).length ? { click: source.click } : {}),
  };
  const client = settings.account ? api : publicApi;
  try {
    const result = await client.post<{ receipt: string; expiresAt: number } | null>(
      '/legal/campaigns/' + (settings.account ? 'account' : 'visitor'),
      params,
      { timeout: 5000 }
    );
    const latest = saved(settings.key);
    if (latest?.pending !== pending || latest.revoking || latest.secret !== choice.secret) return;
    if (result.data === null) write(settings.key, previous);
    else if (result.data && valid(result.data.receipt) && Number.isFinite(result.data.expiresAt)) {
      write(settings.key, { ...previous, receipt: result.data.receipt, expiresAt: result.data.expiresAt });
    } else throw new Error('Invalid campaign response');
    if (epoch === generation) active = settings;
  } catch (error) {
    if (epoch === generation && saved(settings.key)?.pending === pending) landing = source;
    throw error;
  }
}
async function withdraw(key: string, choice: Choice) {
  const cleared = { ...choice, receipt: undefined, expiresAt: undefined, pending: undefined };
  write(key, { ...cleared, revoking: true });
  await publicApi.post('/legal/campaigns/revoke', { secret: choice.secret }, { timeout: 5000 });
  if (saved(key)?.secret === choice.secret) write(key, { ...cleared, secret: null, revoking: false });
}

export function pausedCampaign(user?: { id: string; type: string } | null): CampaignSettings | undefined {
  if (!web() || (user && user.type !== 'client')) return;
  const key = 'hera:campaign:' + (user ? 'account:' + user.id : 'visitor');
  try {
    const choice = saved(key);
    if (choice?.secret)
      return { key, account: Boolean(user), enabled: !choice.revoking, decided: true, send: choice.send, paused: true };
  } catch {
    // Storage may be disabled in this browser.
  }
}
export async function loadCampaign(user?: { id: string; type: string } | null): Promise<CampaignSettings | undefined> {
  if (!web()) return;
  if (user && user.type !== 'client') {
    stopCampaign(true);
    return;
  }
  const epoch = ++generation;
  active = undefined;
  const key = 'hera:campaign:' + (user ? 'account:' + user.id : 'visitor');
  let choice = saved(key);
  if (choice?.receipt && (choice.expiresAt ?? 0) <= Date.now()) {
    choice = { ...choice, receipt: undefined, expiresAt: undefined };
    write(key, choice);
  }
  if (choice?.revoking) {
    await withdraw(key, choice);
    choice = saved(key);
  }
  // Focus and visibility changes can occur together. Only cache a negative
  // decision, and always allow a pending withdrawal to run first.
  if (disabledUntil > Date.now()) {
    landing = undefined;
    return pausedCampaign(user);
  }
  const { data } = await publicApi.get<{ enabled: boolean; send: boolean; version: string }>('/legal/campaigns', {
    timeout: 5000,
  });
  if (epoch !== generation) return;
  choice = saved(key);
  if (data.enabled !== true || typeof data.send !== 'boolean' || data.version !== version) {
    if (data.enabled === false) disabledUntil = Date.now() + 60000;
    landing = undefined;
    return pausedCampaign(user);
  }
  const decided = choice?.version === version && choice.send === data.send;
  const settings = {
    key,
    account: Boolean(user),
    send: data.send,
    enabled: decided && Boolean(choice?.secret),
    decided,
  };
  if (decided && choice?.secret) await applyVisit(settings, choice, epoch);
  else if (decided) landing = undefined;
  return settings;
}
export async function saveCampaign(settings: CampaignSettings, enabled: boolean) {
  stopCampaign(!enabled);
  const epoch = generation;
  const old = saved(settings.key);
  if (settings.paused && enabled) return;
  if (old?.secret && (!enabled || old.send !== settings.send || old.version !== version || old.revoking))
    await withdraw(settings.key, old);
  if (epoch !== generation) return;
  const existing = saved(settings.key);
  const choice: Choice = {
    ...existing,
    version,
    send: settings.send,
    secret: enabled ? (existing?.secret ?? randomKey()) : null,
  };
  write(settings.key, choice);
  if (enabled) await applyVisit({ ...settings, enabled, decided: true }, choice, epoch);
}

// Never persist an attribution token as part of the idempotent booking payload.
export function campaignHeaders(account: boolean): [] | [{ headers: Record<string, string> }] {
  if (!web() || !active || active.account !== account) return [];
  try {
    const choice = saved(active.key);
    if (
      choice?.secret &&
      choice.receipt &&
      !choice.pending &&
      !choice.revoking &&
      choice.version === version &&
      choice.send === active.send &&
      (choice.expiresAt ?? 0) > Date.now()
    ) {
      return [{ headers: { 'X-Hera-Campaign': choice.receipt } }];
    }
  } catch {
    stopCampaign();
  }
  return [];
}
