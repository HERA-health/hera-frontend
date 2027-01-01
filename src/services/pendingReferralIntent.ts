import AsyncStorage from '@react-native-async-storage/async-storage';

import { z } from 'zod';
import type { RootStackParamList } from '../constants/types';

// Store only allowlisted navigation fields. Never persist credentials from a guest link.
const key = '@hera_pending_care_navigation_v1';
const reference = z.string().regex(/^[A-Za-z0-9_-]{1,100}$/);
const base = z.object({ expiresAt: z.number().finite() });
const intentSchema = z.discriminatedUnion('route', [
  base.extend({ route: z.literal('Referrals'), id: reference }),
  base.extend({ route: z.literal('MatchingAdvice'), id: reference }),
  base.extend({
    route: z.literal('Collaborations'), id: reference,
    tab: z.enum(['sessions', 'periods', 'patients', 'summary']).optional(),
    versionId: reference.optional(), periodId: reference.optional(),
  }),
  base.extend({
    route: z.literal('ProfessionalClinicWorkspace'), clinicId: reference.optional(),
    section: z.enum(['home', 'agenda', 'patients', 'agreement', 'finance', 'info']).optional(),
    focusId: reference.optional(),
  }),
]);
type Intent = z.infer<typeof intentSchema>;
let pending: Intent | null = null;
const remove = async () => {
  pending = null;
  await AsyncStorage.removeItem(key).catch(() => undefined);
};
const remember = async (value: object) => {
  const result = intentSchema.safeParse({ ...value, expiresAt: Date.now() + 30 * 60_000 });
  if (!result.success) return remove();
  pending = result.data;
  await AsyncStorage.setItem(key, JSON.stringify(pending)).catch(() => undefined);
};
const get = async () => {
  if (!pending) {
    try {
      const raw: unknown = JSON.parse(await AsyncStorage.getItem(key) ?? 'null');
      const parsed = intentSchema.safeParse(raw);
      if (parsed.success && !pending) pending = parsed.data;
    } catch { /* An unavailable local store must not prevent signing in. */ }
  }
  if (pending && pending.expiresAt <= Date.now()) await remove();
  return pending;
};
const clear = async (route: Intent['route']) => {
  if ((await get())?.route === route) await remove();
};
let guestLink: { id: string; token: string } | undefined;
export const rememberReferralIntent = (id: string) => remember({ route: 'Referrals', id });
export async function getPendingReferralIntent() {
  const item = await get();
  return item?.route === 'Referrals' ? item.id : undefined;
}
export const clearPendingReferralIntent = () => clear('Referrals');
export const rememberContinuityIntent = (id: string) => remember({ route: 'MatchingAdvice', id });
export async function getPendingContinuityIntent() {
  const item = await get();
  return item?.route === 'MatchingAdvice' ? item.id : undefined;
}
export const clearPendingContinuityIntent = () => clear('MatchingAdvice');
export const rememberCollaborationIntent = (id: string, params?: RootStackParamList['Collaborations']) =>
  remember({ route: 'Collaborations', id, tab: params?.tab, versionId: params?.versionId, periodId: params?.periodId });
export async function getPendingCollaborationIntent() {
  const item = await get();
  if (item?.route !== 'Collaborations') return undefined;
  const { id, tab, versionId, periodId } = item;
  return { id, tab, versionId, periodId };
}
export const clearPendingCollaborationIntent = () => clear('Collaborations');
export const rememberClinicIntent = (params: RootStackParamList['ProfessionalClinicWorkspace']) =>
  remember({ route: 'ProfessionalClinicWorkspace', clinicId: params?.clinicId, section: params?.section, focusId: params?.focusId });
export async function getPendingClinicIntent() {
  const item = await get();
  if (item?.route !== 'ProfessionalClinicWorkspace') return undefined;
  return { clinicId: item.clinicId, section: item.section, focusId: item.focusId };
}
export const clearPendingClinicIntent = () => clear('ProfessionalClinicWorkspace');
export const getReferralGuestToken = (id?: string) => guestLink?.id === id ? guestLink?.token : undefined;
export function captureReferralUrl(url: string | null): string | null {
  if (!url) return url;
  try {
    const parsed = new URL(url);
    const path = parsed.protocol === 'hera:' ? `${parsed.hostname}${parsed.pathname}` : parsed.pathname.replace(/^\//, '');
    const match = /^derivaciones\/([^/]+)\/?$/.exec(path);
    if (!match) return url;
    const token = parsed.searchParams.get('token');
    if (token) guestLink = { id: decodeURIComponent(match[1]), token: /^[a-f0-9]{64}$/.test(token) ? token : '' };
    parsed.searchParams.delete('token');
    return parsed.toString();
  } catch { return url; }
}
if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  const cleanUrl = captureReferralUrl(window.location.href);
  if (cleanUrl && cleanUrl !== window.location.href) window.history.replaceState(window.history.state, '', cleanUrl);
  if (window.location.pathname.startsWith('/derivaciones')) {
    const meta = document.createElement('meta'); meta.name = 'referrer'; meta.content = 'no-referrer'; document.head.appendChild(meta);
  }
}
