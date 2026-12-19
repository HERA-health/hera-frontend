import { z } from 'zod';
import api from './api';

const networkNotices = z.array(z.object({
  kind: z.enum(['REFERRAL', 'AGREEMENT', 'CHANGES', 'RESUME']),
  id: z.string().min(1),
  date: z.string().datetime(),
  professional: z.string().optional(),
}));
export type NetworkNotice = z.infer<typeof networkNotices>[number];

export const getNetworkAttention = async () =>
  networkNotices.parse((await api.get('/collaborations/attention')).data);

const listeners = new Set<() => void>();
export function subscribeNetworkChanges(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
export function notifyNetworkChanged() {
  listeners.forEach(listener => listener());
}
