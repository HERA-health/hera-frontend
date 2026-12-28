import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { useTheme } from '../../../contexts/ThemeContext';
import type { ProfessionalHomeData, ProfessionalHomeSession } from '../../../services/dashboardService';
import { AnimatedPressable, Button } from '../../common';
import { TourTarget } from '../../onboarding/TourTarget';
import type { HomeStyles } from './professionalHomeStyles';
import { buildDayRows, formatDuration, formatTime, modality, nextSessionLabel, sessionEnd } from './professionalHomeDay';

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

function TimeRail({ start, end, featured, completed, first, last, styles }: {
  start?: string;
  end?: Date;
  featured?: boolean;
  completed?: boolean;
  first?: boolean;
  last?: boolean;
  styles: HomeStyles;
}) {
  const { theme } = useTheme();
  return (
    <>
      <View style={styles.time}>
        {start && <Text style={featured ? styles.hotStart : completed ? styles.end : styles.start}>{formatTime(start)}</Text>}
        {end && <Text style={styles.end}>{formatTime(end)}</Text>}
      </View>
      <View style={styles.track}>
        <View style={[styles.connector, first && styles.invisible]} />
        {start && (completed
          ? <Ionicons name="checkmark-circle" size={18} color={theme.textSecondary} />
          : featured
            ? <View style={styles.hotNode}><View style={styles.core} /></View>
            : <View style={styles.node} />)}
        <View style={[styles.connector, last && styles.invisible]} />
      </View>
    </>
  );
}

function NextSession({ session, day }: { session: ProfessionalHomeSession; day: DayProps }) {
  const { styles, hideNames, data, stale, joining, onOpen, onJoin } = day;
  const { theme } = useTheme();
  const canJoin = session.canJoinVideo;
  return (
    <TourTarget id="professional.home.next-session" fill style={styles.heroContainer}>
      <View style={styles.hero}>
        <View style={styles.heroBody}>
          <View style={styles.row}>
            <View style={[styles.dot, { backgroundColor: theme.landingCtaMutedText }]} />
            <Text style={styles.heroLabel}>{nextSessionLabel(session, data.generatedAt, stale)}</Text>
          </View>
          <Text style={styles.heroTitle} numberOfLines={2}>{hideNames ? 'Paciente' : session.patient.displayName}</Text>
          {session.serviceName && <Text style={styles.heroLabel}>{session.serviceName}</Text>}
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
  const [label, tone] = statuses[session.status];
  return (
    <View style={styles.timelineRow}>
      <TimeRail styles={styles} start={session.startsAt} end={sessionEnd(session)}
        featured={Boolean(featured)} completed={session.status === 'COMPLETED'} first={first} last={last} />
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
              <TimeRail styles={styles} first={first} last={last} completed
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
