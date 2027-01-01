import { z } from 'zod';
import api from './api';

const networkNotices = z.array(z.object({
  kind: z.enum(['REFERRAL','EXPIRING','EXPIRED','UPDATED', 'AGREEMENT', 'CHANGES', 'RESUME']),
  id: z.string().min(1),
  versionId:z.string().optional(),validFrom:z.string().datetime().optional(),
  date: z.string().datetime(),
  professional: z.string().optional(),
}));
export type NetworkNotice = z.infer<typeof networkNotices>[number];

export function networkNoticeTitle(item: NetworkNotice): string {
  const title = {
    REFERRAL: 'Nueva derivación',
    AGREEMENT: 'Invitación pendiente',
    EXPIRING: 'Derivación próxima a caducar',
    EXPIRED: 'Derivación caducada · Volver a enviar',
    UPDATED: 'Nuevo reparto de colaboración',
    CHANGES: 'Modificaciones solicitadas',
    RESUME: 'Solicitud de reactivación',
  }[item.kind];
  return item.validFrom
    ? title + ' · Desde el ' + new Date(item.validFrom).toLocaleDateString('es-ES', { timeZone: 'Europe/Madrid' })
    : title;
}

export function networkNoticeTarget(item: NetworkNotice):
  | { route: 'Referrals'; params: { id: string } }
  | { route: 'Collaborations'; params: { id: string } | { id: string; tab: 'patients'; versionId: string } } {
  if (item.kind === 'REFERRAL' || item.kind === 'EXPIRING' || item.kind === 'EXPIRED') {
    return { route:'Referrals', params:{ id:item.id } } as const;
  }
  if (item.kind === 'UPDATED' && item.versionId) {
    return { route:'Collaborations', params:{ id:item.id, tab:'patients', versionId:item.versionId } } as const;
  }
  return { route:'Collaborations', params:{ id:item.id } } as const;
}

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
