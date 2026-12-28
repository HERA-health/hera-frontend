import type { ProfessionalHomeSession } from '../../../services/dashboardService';
import { formatMadridInstant, getMadridDateKey } from '../../../utils/madridTime';

export const formatTime = (instant: string | Date): string =>
  formatMadridInstant(instant, { hour: '2-digit', minute: '2-digit' });

export const formatDuration = (minutes: number): string => {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (!minutes) return '0 h';
  if (!hours) return `${rest} min`;
  return rest ? `${hours} h ${rest} min` : `${hours} h`;
};

export const sessionEnd = (session: ProfessionalHomeSession): Date =>
  new Date(Date.parse(session.startsAt) + session.durationMinutes * 60_000);

export const modality = {
  VIDEO_CALL: { label: 'Videollamada', icon: 'videocam-outline' },
  PHONE_CALL: { label: 'Teléfono', icon: 'call-outline' },
  IN_PERSON: { label: 'Presencial', icon: 'location-outline' },
} as const;

export function timeUntilSession(session: ProfessionalHomeSession, generatedAt: string): string | null {
  const minutes = Math.ceil((Date.parse(session.startsAt) - Date.parse(generatedAt)) / 60_000);
  return minutes > 0 ? formatDuration(minutes) : null;
}

export function nextSessionLabel(session: ProfessionalHomeSession, generatedAt: string, stale: boolean): string {
  const date = formatMadridInstant(session.startsAt, { weekday: 'long', day: 'numeric', month: 'long' });
  if (stale) return date;
  if (session.inProgress) return 'En curso';
  if (getMadridDateKey(new Date(session.startsAt)) !== getMadridDateKey(new Date(generatedAt))) {
    return `Próxima cita · ${date}`;
  }
  const remaining = timeUntilSession(session, generatedAt);
  return remaining ? `Próxima cita · En ${remaining}` : 'Próxima cita';
}

type DayRow =
  | { kind: 'completed'; sessions: ProfessionalHomeSession[] }
  | { kind: 'appointment'; session: ProfessionalHomeSession; gap: number };

// Only fold consecutive completed visits. Pending requests stay at their actual time.
export function buildDayRows(sessions: ProfessionalHomeSession[], expanded: boolean): DayRow[] {
  const rows: DayRow[] = [];
  let latestEnd = 0;
  for (const session of sessions) {
    const previous = rows[rows.length - 1];
    if (session.status === 'COMPLETED' && !expanded) {
      if (previous?.kind === 'completed') previous.sessions.push(session);
      else rows.push({ kind: 'completed', sessions: [session] });
    } else {
      const gap = previous?.kind === 'appointment' && previous.session.status === 'CONFIRMED'
        && session.status === 'CONFIRMED'
        ? Math.max(0, Math.floor((Date.parse(session.startsAt) - latestEnd) / 60_000))
        : 0;
      rows.push({ kind: 'appointment', session, gap });
    }
    latestEnd = Math.max(latestEnd, sessionEnd(session).getTime());
  }
  return rows;
}
