import { z } from 'zod';
import { api } from './api';
import { getWebAppUrl } from '../config/api';
import { PROFESSIONAL_ASSISTANT_ENABLED } from '../config/professionalAssistant';
import type { ProfessionalHomeData } from './dashboardService';

const entry = z.object({
  id: z.string().regex(/^[a-z0-9][a-z0-9-]{0,69}$/),
  title: z.string(),
  summary: z.string(),
  alt: z.string(),
  image: z.string().regex(/^[a-z0-9-]+\.png$/),
  target: z.enum(['reviews', 'assistant']),
  publishedAt: z.iso.datetime(),
  unread: z.boolean(),
});
export type Update = z.infer<typeof entry>;
export const destinations = {
  reviews: { path: 'Editar perfil → Reseñas', action: 'Ver mis reseñas' },
  assistant: { path: 'Abre «Asistente HERA» desde el menú lateral. En pantallas pequeñas, pulsa el icono de destellos de la barra superior.', action: 'Abrir el Asistente HERA' },
};
const base = '/product-updates';
const query = PROFESSIONAL_ASSISTANT_ENABLED ? '?assistant=1' : '';
const preference = z.object({ subscribed: z.boolean(), canInvite: z.boolean().optional() });

export const imageUrl = (item: Update) => getWebAppUrl() + '/novedades/' + item.image;
export async function fetchUpdates(offer = false) {
  const response = offer
    ? await api.post<unknown>(base + '/offer' + query)
    : await api.get<unknown>(base + query);
  // A destination released for a newer client must not hide the rest of the history.
  return z
    .array(z.unknown())
    .parse(response.data)
    .flatMap((raw) => {
      const parsed = entry.safeParse(raw);
      return parsed.success ? [parsed.data] : [];
    });
}
export async function markOpened(item: Update) {
  await api.put(base + '/' + item.id + '/opened' + query);
}
export async function readUpdatePreference() {
  const response = await api.get<unknown>(base + '/subscription');
  return preference.parse(response.data);
}
export async function updateSubscription(subscribed: boolean) {
  const response = await api.put<unknown>(base + '/subscription', { subscribed });
  return preference.parse(response.data).subscribed;
}
export function hasImminentSession(data: ProfessionalHomeData, now = Date.now()) {
  return [data.nextSession, ...data.today.sessions].some((session) => {
    if (!session || session.status === 'CANCELLED' || session.status === 'COMPLETED') return false;
    const start = Date.parse(session.startsAt);
    return (
      session.inProgress ||
      session.canJoinVideo ||
      (start <= now + 10 * 60000 && start + session.durationMinutes * 60000 > now)
    );
  });
}
