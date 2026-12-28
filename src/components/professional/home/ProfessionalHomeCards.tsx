import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { useTheme } from '../../../contexts/ThemeContext';
import type { ProfessionalHomeData, ProfessionalHomeSession } from '../../../services/dashboardService';
import { getMadridDateKey } from '../../../utils/madridTime';
import { AnimatedPressable, Button } from '../../common';
import { TourTarget } from '../../onboarding/TourTarget';
import type { HomeStyles } from './professionalHomeStyles';
import { buildDayRows, formatDuration, formatTime, modality, nextSessionLabel, sessionEnd, timeUntilSession } from './professionalHomeDay';

interface DayProps {
  styles: HomeStyles;
  data: ProfessionalHomeData;
  hideNames: boolean;
  stale: boolean;
  joining: boolean;
  onOpen: (id: string) => void;
  onJoin: (id: string) => void;
  onAgenda: () => void;
  onCreate: () => void;
}

function SessionDetails({ session, styles, featured = false }: {
  session: ProfessionalHomeSession;
  styles: HomeStyles;
  featured?: boolean;
}) {
  const { theme } = useTheme();
  const type = modality[session.type];
  const color = featured ? theme.landingCtaMutedText : theme.textSecondary;
  const origin = session.origin === 'CLINIC' ? session.clinicName ?? 'Clínica' : 'Particular';
  return (
    <View style={styles.meta}>
      <Ionicons name={type.icon} size={16} color={color} />
      <Text style={[styles.metaText, { color }]}>{type.label} · {session.durationMinutes} min · {origin}</Text>
    </View>
  );
}

function TimeRail({ start, end, first, last, styles, marker = 'session' }: {
  start?: string | Date;
  marker?: 'now' | 'finish' | 'session' | 'featured' | 'completed';
  end?: Date;
  first?: boolean;
  last?: boolean;
  styles: HomeStyles;
}) {
  const { theme } = useTheme();
  const timeStyle = marker === 'featured' ? styles.hotStart : marker === 'session' ? styles.start : styles.end;
  return (
    <>
      <View style={styles.time}>
        {start && <Text style={timeStyle}>{formatTime(start)}</Text>}
        {end && <Text style={styles.end}>{formatTime(end)}</Text>}
      </View>
      <View style={styles.track}>
        <View style={[styles.connector, first && styles.invisible]} />
        {marker === 'completed' && <Ionicons name="checkmark-circle" size={18} color={theme.textSecondary} />}
        {marker === 'now' && <View style={styles.nowNode} />}
        {marker === 'featured' && <View style={styles.hotNode}><View style={styles.core} /></View>}
        {start && (marker === 'session' || marker === 'finish') && <View style={styles.node} />}
        <View style={[styles.connector, last && styles.invisible]} />
      </View>
    </>
  );
}

function NextSession({ session, day, countdownAbove = false }: {
  session: ProfessionalHomeSession;
  day: DayProps;
  countdownAbove?: boolean;
}) {
  const { styles, hideNames, data, stale, joining, onOpen, onJoin } = day;
  const { theme } = useTheme();
  const canJoin = session.canJoinVideo;
  const label = countdownAbove ? 'Próxima cita' : nextSessionLabel(session, data.generatedAt, stale);
  return (
    <TourTarget id="professional.home.next-session" fill style={styles.heroContainer}>
      <View style={styles.hero}>
        <View style={styles.heroBody}>
          <View style={styles.row}>
            <View style={[styles.dot, { backgroundColor: theme.secondaryLight }]} />
            <Text style={styles.heroLabel}>
              {label}
              {session.serviceName && <Text style={styles.serviceName}>  ·  {session.serviceName}</Text>}
            </Text>
          </View>
          <Text style={styles.heroTitle} numberOfLines={2}>{hideNames ? 'Paciente' : session.patient.displayName}</Text>
          <SessionDetails session={session} styles={styles} featured />
        </View>
        <View style={styles.heroActions}>
          <AnimatedPressable onPress={() => onOpen(session.id)} style={styles.action} hoverLift={false}>
            <Text style={styles.heroLink}>Ver cita</Text>
            {!canJoin && <Ionicons name="chevron-forward" size={16} color={theme.landingCtaText} />}
          </AnimatedPressable>
          {canJoin && (
            <Button size="small" loading={joining} onPress={() => onJoin(session.id)}
              icon={<Ionicons name="videocam-outline" size={18} color={theme.landingCta} />}
              style={styles.heroButton} textStyle={styles.heroButtonText}>Unirse</Button>
          )}
        </View>
      </View>
    </TourTarget>
  );
}

function SingleVisit({ session, day }: { session: ProfessionalHomeSession; day: DayProps }) {
  const { data, styles, stale, onCreate } = day;
  const { theme } = useTheme();
  const remaining = stale || session.inProgress ? null : timeUntilSession(session, data.generatedAt);
  const end = sessionEnd(session);
  const endsTomorrow = getMadridDateKey(end) !== data.today.date;
  return (
    <View style={!remaining && styles.empty}>
      {remaining && (
        <View style={styles.timelineRow}>
          <TimeRail styles={styles} first marker="now" start={data.generatedAt} />
          <View style={styles.milestone}>
            <Text style={styles.nowText}>Ahora</Text>
            <View style={styles.pauseLine} />
            <View style={[styles.row, styles.shrink]}>
              <Ionicons name="time-outline" size={16} color={theme.textSecondary} />
              <Text style={[styles.pauseText, styles.shrink]}>{remaining} hasta la cita</Text>
            </View>
          </View>
        </View>
      )}
      <View style={styles.timelineRow}>
        <TimeRail styles={styles} first={!remaining} marker="featured" start={session.startsAt} />
        <NextSession session={session} day={day} countdownAbove={Boolean(remaining)} />
      </View>
      <View style={styles.timelineRow}>
        <TimeRail styles={styles} last marker="finish" start={end} />
        <View style={styles.milestone}>
          <Text style={[styles.body, styles.shrink]}>{endsTomorrow ? 'Fin de la sesión (+1 día)' : 'Fin de la sesión'}</Text>
          <View style={styles.pauseLine} />
          <AnimatedPressable style={styles.action} onPress={onCreate} hoverLift={false}>
            <Ionicons name="add" size={18} color={theme.link} />
            <Text style={styles.link}>Nueva cita</Text>
          </AnimatedPressable>
        </View>
      </View>
    </View>
  );
}

const statuses = {
  PENDING: ['Pendiente', 'pending'],
  COMPLETED: ['Completada', 'completed'],
  CONFIRMED: ['Confirmada', 'confirmed'],
  CANCELLED: ['Cancelada', 'cancelled'],
} as const;

function Appointment({ session, day, first, last }: {
  session: ProfessionalHomeSession;
  day: DayProps;
  first: boolean;
  last: boolean;
}) {
  const { theme } = useTheme();
  const { data, styles, hideNames, onOpen } = day;
  const featured = data.nextSession?.id === session.id ? data.nextSession : null;
  if (featured && data.today.sessions.length === 1 && data.today.sessions[0].id === session.id) {
    return <SingleVisit day={day} session={featured} />;
  }
  const [label, tone] = statuses[session.status];
  return (
    <View style={styles.timelineRow}>
      <TimeRail styles={styles} start={session.startsAt} end={sessionEnd(session)}
        marker={featured ? 'featured' : session.status === 'COMPLETED' ? 'completed' : 'session'} first={first} last={last} />
      {featured ? <NextSession session={featured} day={day} /> : (
        <AnimatedPressable onPress={() => onOpen(session.id)} style={styles.session} hoverLift={false} pressScale={0.995}>
          <View style={styles.sessionBody}>
            <View style={styles.shrink}>
              <Text style={styles.sessionName} numberOfLines={1}>{hideNames ? 'Paciente' : session.patient.displayName}</Text>
              <SessionDetails session={session} styles={styles} />
            </View>
            <View style={styles.state}>
              <View style={[styles.dot, { backgroundColor: theme.status[tone].border }]} />
              <Text style={[styles.stateText, { color: theme.status[tone].text }]}>{label}</Text>
            </View>
          </View>
          <Ionicons name="chevron-forward" size={16} color={theme.textSecondary} />
        </AnimatedPressable>
      )}
    </View>
  );
}

export function TodayAgenda(day: DayProps): React.ReactElement {
  const { styles, data: { nextSession, today }, onAgenda, onCreate } = day;
  const { theme } = useTheme();
  const [expanded, setExpanded] = useState(false);
  const rows = buildDayRows(today.sessions, expanded);
  const count = today.sessions.length;
  const pending = today.sessions.filter(session => session.status === 'PENDING').length;
  const booked = count - pending;
  const summary = [
    booked > 0 && `${booked} ${booked === 1 ? 'cita' : 'citas'} · ${formatDuration(today.bookedMinutes)} de consulta`,
    pending > 0 && (pending === 1 ? '1 solicitud pendiente' : `${pending} solicitudes pendientes`),
  ].filter(Boolean).join(' · ');
  const separateSession = nextSession && !today.sessions.some(session => session.id === nextSession.id)
    ? <View style={styles.empty}><Appointment day={day} session={nextSession} first last /></View>
    : null;
  const hasCompleted = today.sessions.some(session => session.status === 'COMPLETED');

  return (
    <View>
      <TourTarget id="professional.home.today" fill style={styles.shrink}>
        <View style={styles.dayHeader}>
          <View style={styles.daySummary}>
            <Text accessibilityRole="header" style={styles.heading}>Hoy</Text>
            {summary ? (
              <Text style={[styles.body, styles.shrink]}>{summary}</Text>
            ) : nextSession && !nextSession.inProgress ? <Text style={styles.body}>Sin citas programadas</Text> : null}
          </View>
          <AnimatedPressable style={styles.action} onPress={onAgenda} hoverLift={false}>
            <Ionicons name="calendar-outline" size={16} color={theme.link} />
            <Text style={styles.link}>Abrir agenda</Text>
          </AnimatedPressable>
        </View>
      </TourTarget>
      {nextSession?.inProgress && separateSession}
      {expanded && hasCompleted && (
        <AnimatedPressable accessibilityState={{ expanded }} style={styles.action} onPress={() => setExpanded(false)} hoverLift={false}>
          <Ionicons name="chevron-up" size={15} color={theme.link} />
          <Text style={styles.link}>Agrupar citas completadas</Text>
        </AnimatedPressable>
      )}
      {rows.map((row, index) => {
        const first = index === 0;
        const last = index === rows.length - 1;
        if (row.kind === 'completed') {
          const { sessions } = row;
          return (
            <View key={sessions[0].id} style={styles.timelineRow}>
              <TimeRail styles={styles} first={first} last={last} marker="completed"
                start={sessions[0].startsAt} end={sessionEnd(sessions[sessions.length - 1])} />
              <AnimatedPressable style={styles.fold} onPress={() => setExpanded(true)} accessibilityState={{ expanded }} hoverLift={false}>
                <Text style={styles.foldText}>{sessions.length === 1 ? '1 cita completada' : `${sessions.length} citas completadas`}</Text>
                <Ionicons name="chevron-down" size={16} color={theme.textSecondary} />
              </AnimatedPressable>
            </View>
          );
        }
        return (
          <React.Fragment key={row.session.id}>
            {row.gap > 0 && (
              <View style={styles.timelineRow}>
                <TimeRail styles={styles} />
                <View style={[styles.pause, styles.grow]}>
                  <Ionicons name="cafe-outline" size={15} color={theme.textSecondary} />
                  <Text style={styles.pauseText}>{formatDuration(row.gap)} entre citas</Text>
                  <View style={styles.pauseLine} />
                </View>
              </View>
            )}
            <Appointment session={row.session} first={first} last={last} day={day} />
          </React.Fragment>
        );
      })}
      {!nextSession?.inProgress && separateSession}
      {!nextSession && (
        <TourTarget id="professional.home.next-session" fill style={styles.empty}>
          <View style={styles.hero}>
            <View style={styles.heroBody}>
              <Text style={styles.heroTitle}>{count ? 'Sin próximas citas confirmadas' : 'Hoy no tienes citas'}</Text>
              <Text style={[styles.metaText, { color: theme.landingCtaMutedText }]}>Tu próxima cita aparecerá aquí al confirmarse.</Text>
            </View>
            <Button size="small" style={styles.heroButton} textStyle={styles.heroButtonText}
              onPress={onCreate} icon={<Ionicons name="add" size={18} color={theme.landingCta} />}>Nueva cita</Button>
          </View>
        </TourTarget>
      )}
    </View>
  );
}
