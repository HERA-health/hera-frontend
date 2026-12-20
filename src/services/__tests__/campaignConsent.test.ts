import {
  campaignHeaders,
  captureCampaignLanding,
  loadCampaign,
  pausedCampaign,
  readCampaign,
  saveCampaign,
  stopCampaign,
} from '../campaignConsent';
import { publicApi, api } from '../api';
import { balance, percentage, spendPer } from '../campaignMetrics';
jest.mock('react-native', () => ({ Platform: { OS: 'web' } }));
jest.mock('../api', () => ({ publicApi: { get: jest.fn(), post: jest.fn() }, api: { post: jest.fn() } }));
const originalWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
const memory = new Map<string, string>();
const savedSecret = 'a'.repeat(64);
beforeEach(() => {
  jest.clearAllMocks();
  memory.clear();
  stopCampaign(true);
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: {
      localStorage: {
        getItem: (key: string) => memory.get(key) ?? null,
        setItem: (key: string, value: string) => memory.set(key, value),
      },
      crypto: { getRandomValues: () => new Uint8Array(32) },
    },
  });
  jest.mocked(publicApi.get).mockResolvedValue({ data: { enabled: true, version: '2026-12-20', send: true } });
});
afterEach(() => {
  if (originalWindow) Object.defineProperty(globalThis, 'window', originalWindow);
  else Reflect.deleteProperty(globalThis, 'window');
});
test('retains only a validated campaign and click on public routes, preserving other parameters', () => {
  const url = new URL(
    'https://www.health-hera.com/especialista/demo?hera_campaign=123&gclid=synthetic&optionId=service'
  );
  expect(readCampaign(url)).toEqual({ campaign: '123', click: { gclid: 'synthetic' } });
  expect(url.search).toBe('?optionId=service');
  expect(
    readCampaign(new URL('https://www.health-hera.com/pagos/reserva/test?hera_campaign=123&gclid=demo'))
  ).toBeUndefined();
  expect(readCampaign(new URL('https://www.health-hera.com/?hera_campaign=bad'))).toBeUndefined();
});
test('disabled reporting discards campaign parameters without storage, tracking or repeated focus requests', async () => {
  arrive('123');
  jest.mocked(publicApi.get).mockResolvedValueOnce({ data: { enabled: false, send: false, version: '2026-12-20' } });
  expect(await loadCampaign()).toBeUndefined();
  expect(await loadCampaign()).toBeUndefined();
  expect(publicApi.get).toHaveBeenCalledTimes(1);
  expect(publicApi.post).not.toHaveBeenCalled();
  expect(memory.size).toBe(0);
  expect(campaignHeaders(false)).toEqual([]);
  expect(campaignHeaders(true)).toEqual([]);
});
test('a paused configuration blocks an existing receipt and allows the visitor to withdraw it', async () => {
  const key = 'hera:campaign:visitor';
  memory.set(key, JSON.stringify({
    version: '2026-12-20', send: true, secret: savedSecret, receipt: 'b'.repeat(64), expiresAt: Date.now() + 60000,
  }));
  jest.mocked(publicApi.get).mockResolvedValueOnce({ data: { enabled: false, send: false, version: '2026-12-20' } });
  const settings = await loadCampaign();
  if (!settings?.paused) throw new Error('Missing withdrawal controls');
  expect(campaignHeaders(false)).toEqual([]);
  jest.mocked(publicApi.post).mockResolvedValueOnce({ data: null });
  await saveCampaign(settings, false);
  expect(publicApi.post).toHaveBeenCalledWith('/legal/campaigns/revoke', { secret: savedSecret }, expect.anything());
  expect(memory.get(key)).not.toContain(savedSecret);
});
test('no campaign permission is inherited, even with accepted usage analytics', async () => {
  memory.set('hera:visitor-analytics-preference', JSON.stringify({ enabled: true }));
  const settings = await loadCampaign();
  expect(settings?.decided).toBe(false);
  if (!settings) throw new Error('Missing configuration');
  await saveCampaign(settings, false);
  expect(publicApi.post).not.toHaveBeenCalled();
  expect(campaignHeaders(false)).toEqual([]);
});
test('receipt is scoped to the visitor, expires and stops being sent immediately on withdrawal', async () => {
  const receipt = 'b'.repeat(64);
  const seed = (expiresAt: number) =>
    memory.set(
      'hera:campaign:visitor',
      JSON.stringify({ version: '2026-12-20', send: true, secret: savedSecret, receipt, expiresAt })
    );
  seed(Date.now() + 9000);
  const config = await loadCampaign();
  if (!config) throw new Error('Missing visitor configuration');
  expect(campaignHeaders(false)).toEqual([{ headers: { 'X-Hera-Campaign': receipt } }]);
  expect(campaignHeaders(true)).toEqual([]);
  seed(Date.now() - 100);
  expect(campaignHeaders(false)).toEqual([]);
  seed(Date.now() + 9000);
  jest.mocked(publicApi.post).mockRejectedValueOnce(new Error('offline'));
  await expect(saveCampaign(config, false)).rejects.toThrow('offline');
  expect(campaignHeaders(false)).toEqual([]);
  jest.mocked(publicApi.post).mockResolvedValueOnce({ data: null });
  await loadCampaign();
  expect(publicApi.post).toHaveBeenCalledTimes(2);
  expect(memory.get('hera:campaign:visitor')).not.toContain(receipt);
  await loadCampaign({ id: 'other', type: 'client' });
  expect(campaignHeaders(true)).toEqual([]);
  expect(api.post).not.toHaveBeenCalled();
});
test('incomplete or suppressed results never turn into zero cost', () => {
  expect(spendPer(10000, 0)).toBeNull();
  expect(spendPer(10000, 10)).toBe(1000);
  expect(balance(null, 10000)).toBeNull();
  expect(balance(8000, 10000)).toBe(-2000);
  expect(percentage(null, 10)).toBeNull();
  expect(percentage(0, 10)).toBe(0);
});

function arrive(id: string) {
  const replaceState = jest.fn();
  Object.assign(window, {
    location: { href: 'https://www.health-hera.com/especialistas?hera_campaign=' + id + '&gclid=synthetic' },
    history: { replaceState },
  });
  captureCampaignLanding();
  expect(replaceState).toHaveBeenCalledWith(undefined, '', 'https://www.health-hera.com/especialistas');
}
test('a visit waits for explicit permission, survives focus and a direct visit does not extend it', async () => {
  arrive('123');
  const settings = await loadCampaign();
  if (!settings) throw new Error('Missing config');
  expect(publicApi.post).not.toHaveBeenCalled();
  const receipt = 'd'.repeat(64);
  jest.mocked(publicApi.post).mockResolvedValueOnce({ data: { receipt, expiresAt: Date.now() + 60000 } });
  await saveCampaign(settings, true);
  expect(publicApi.post).toHaveBeenCalledWith(
    '/legal/campaigns/visitor',
    expect.objectContaining({ campaign: '123', click: { gclid: 'synthetic' } }),
    expect.anything()
  );
  expect(memory.get(settings.key)).not.toContain('synthetic');
  expect(campaignHeaders(false)[0]?.headers['X-Hera-Campaign']).toBe(receipt);
  arrive('456');
  const newer = 'c'.repeat(64);
  let release = () => {};
  const barrier = new Promise<void>((resolve) => {
    release = resolve;
  });
  jest.mocked(publicApi.post).mockImplementationOnce(async () => {
    await barrier;
    return { data: { receipt: newer, expiresAt: Date.now() + 60000 } };
  });
  const pending = loadCampaign();
  await Promise.resolve();
  expect(campaignHeaders(false)).toEqual([]);
  await loadCampaign();
  expect(campaignHeaders(false)).toEqual([]);
  release();
  await pending;
  expect(campaignHeaders(false)[0]?.headers['X-Hera-Campaign']).toBe(newer);
  const before = memory.get(settings.key);
  await loadCampaign();
  expect(memory.get(settings.key)).toBe(before);
  expect(publicApi.post).toHaveBeenCalledTimes(2);
});
test('internal choice does not transmit a click and an outage still allows withdrawal', async () => {
  arrive('456');
  jest.mocked(publicApi.get).mockResolvedValueOnce({ data: { enabled: true, send: false, version: '2026-12-20' } });
  const settings = await loadCampaign();
  if (!settings) throw new Error('Missing config');
  jest.mocked(publicApi.post).mockResolvedValue({ data: null });
  await saveCampaign(settings, true);
  expect(jest.mocked(publicApi.post).mock.calls[0][1]).not.toHaveProperty('click');
  expect((await loadCampaign())?.decided).toBe(false);
  jest.mocked(publicApi.get).mockRejectedValueOnce(new Error('offline'));
  await expect(loadCampaign()).rejects.toThrow('offline');
  const paused = pausedCampaign();
  if (!paused) throw new Error('Missing withdrawal');
  await saveCampaign(paused, false);
  expect(pausedCampaign()).toBeUndefined();
  expect(campaignHeaders(false)).toEqual([]);
});
