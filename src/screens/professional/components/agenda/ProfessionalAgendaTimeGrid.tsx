import Ionicons from '@expo/vector-icons/Ionicons';
import type { ExternalCalendarEvent } from './ExternalCalendarEvent';
import { eventSource, ExternalEventDetail, externalEventTime } from './ExternalCalendarEvent';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { AnimatedPressable } from '../../../../components/common';
import { useTheme } from '../../../../contexts/ThemeContext';
import type { ProfessionalSession } from '../../../../constants/types';
import { formatMadridInstant, MADRID_TIME_ZONE } from '../../../../utils/madridTime';
import { DAY_HOUR_HEIGHT, formatTime, formatSessionTimeRange, getProvenanceLabel, getProvenancePalette, getSessionTypeLabel, getSessionDisplayStatus, getStatusLabel, isToday, toCalendarDateKey } from './professionalAgendaUtils';
import { getAgendaAxis, getAgendaHours, getInstantTop, layoutAgendaItems } from './agendaTimeline';

export interface AgendaScrollPosition { current: number | null; }
interface Props {
  days: Date[];
  sessions: ProfessionalSession[];
  externalEvents?: ExternalCalendarEvent[];
  currentTime: Date;
  scrollPosition: AgendaScrollPosition;
  scrollRequest: number;
  dataReady?: boolean;
  scrollTarget?: Date | null;
  onOpenSession: (id: string) => void;
  scrollRef?: React.RefObject<ScrollView | null>;
}

export function ProfessionalAgendaTimeGrid({ days, sessions, externalEvents = [], currentTime, scrollPosition, scrollRequest, dataReady = true, scrollTarget, onOpenSession, scrollRef }: Props) {
  const { theme } = useTheme();
  const [externalDetail, setExternalDetail] = useState<ExternalCalendarEvent | null>(null);
  const internalRef = useRef<ScrollView | null>(null);
  const ref = scrollRef ?? internalRef;
  const axis = useMemo(() => getAgendaAxis(days), [days]);
  const columns = useMemo(() => days.map((day) => ({ day, hours: getAgendaHours(day), blocks: layoutAgendaItems<ProfessionalSession | ExternalCalendarEvent>([...sessions, ...externalEvents], day, axis, item => 'kind' in item ? { start: Date.parse(item.startsAt), end: Date.parse(item.endsAt), cancelled: false } : { start: item.date.getTime(), end: item.date.getTime() + item.duration * 60_000, cancelled: item.status === 'cancelled' }) })), [days, sessions, externalEvents, axis]);
  const zoneOffsets = [...new Set(columns.flatMap((column) => column.hours.map((hour) => hour.offset.replace('GMT', 'UTC'))))];
  const todayColumn = columns.find((column) => isToday(column.day, currentTime));
  const currentTimeTop = todayColumn ? getInstantTop(currentTime.getTime(), todayColumn.hours, axis) : null;
  const request = useRef<number | null>(null);
  useEffect(() => {
    if (!dataReady || request.current === scrollRequest) return;
    // A scroll event from the previous day can arrive while the new range is loading.
    // An explicit appointment takes precedence over that saved position.
    const target = scrollTarget
      ? columns.map(column => getInstantTop(scrollTarget.getTime(), column.hours, axis)).find(top => top !== null)
      : null;
    let offset = target != null ? Math.max(0, target - DAY_HOUR_HEIGHT) : scrollPosition.current;
    if (offset === null) {
      const first = columns.flatMap(column => column.blocks)
        .filter(block => 'kind' in block.session || block.session.status !== 'cancelled')
        .sort((a, b) => a.top - b.top)[0];
      offset = currentTimeTop !== null ? Math.max(0, currentTimeTop - DAY_HOUR_HEIGHT) : first?.top ?? 8 * DAY_HOUR_HEIGHT;
    }
    const timer = setTimeout(() => {
      if (!ref.current) return;
      ref.current.scrollTo({ y: offset ?? 0, animated: false });
      scrollPosition.current = offset;
      request.current = scrollRequest;
    }, 0);
    return () => clearTimeout(timer);
  }, [axis, columns, currentTimeTop, ref, scrollPosition, scrollRequest, dataReady, scrollTarget]);

  return <View style={{ flex: 1, minHeight: 0, backgroundColor: theme.bgCard }}>
    <View style={[styles.header, { borderColor: theme.borderLight, backgroundColor: theme.bgCard }]}>
      <Text accessibilityLabel={`Zona horaria del calendario: ${MADRID_TIME_ZONE}, ${zoneOffsets.join(' y ')}`} style={[styles.rail, styles.zone, { color: theme.textSecondary, fontFamily: theme.fontSans }]}>{zoneOffsets.join('\n')}</Text>
      {days.map((day) => <View key={toCalendarDateKey(day)} style={styles.dayHeader}>
        <Text style={{ color: theme.textSecondary, fontFamily: theme.fontSansBold, fontSize: 12, lineHeight: 16, letterSpacing: 0.6 }}>{formatMadridInstant(day, { weekday: 'short' }).toLocaleUpperCase('es-ES')}</Text>
        <View style={[styles.dateCircle, isToday(day, currentTime) && { backgroundColor: theme.primary }]}>
          <Text style={{ fontSize: 20, fontFamily: theme.fontSansBold, color: isToday(day, currentTime) ? theme.textOnPrimary : theme.textPrimary }}>{formatMadridInstant(day, { day: 'numeric' })}</Text>
        </View>
      </View>)}
    </View>
    <ScrollView ref={ref} style={{ flex: 1 }} onScroll={(event) => { scrollPosition.current = event.nativeEvent.contentOffset.y; }} scrollEventThrottle={32} showsVerticalScrollIndicator>
      <View style={{ flexDirection: 'row', height: axis.length * DAY_HOUR_HEIGHT }}>
        <View style={styles.rail}>
          {axis.map((row) => <Text key={row.key} style={[styles.hour, { color: theme.textSecondary, borderColor: theme.borderLight, fontFamily: theme.fontSans }]}>{row.label}</Text>)}
          {currentTimeTop !== null ? <View pointerEvents="none" style={{ position: 'absolute', top: Math.max(0, currentTimeTop - 8), right: 4, paddingHorizontal: 5, borderRadius: 8, backgroundColor: theme.warning }}><Text accessibilityLabel={`Hora actual en Madrid: ${formatTime(currentTime)}`} style={{ color: theme.textOnPrimary, fontFamily: theme.fontSansBold, fontSize: 11 }}>{formatTime(currentTime)}</Text></View> : null}
        </View>
        {columns.map(({ day, hours, blocks }) => {
          const nowTop = getInstantTop(currentTime.getTime(), hours, axis);
          return <View key={toCalendarDateKey(day)} style={[styles.column, { borderColor: theme.borderLight, backgroundColor: theme.bgCard }]}>
            {axis.map((row, index) => {
              const slot = hours.find((hour) => hour.key === row.key);
              return <View pointerEvents="none" key={row.key} style={[styles.gridHour, { top: index * DAY_HOUR_HEIGHT, borderColor: theme.borderLight, backgroundColor: !slot ? theme.bgMuted : undefined }]}>
                <View style={[styles.halfHour, { borderColor: theme.borderLight }]} />
                {!slot ? <Text style={{ fontSize: 11, color: theme.textSecondary, fontFamily: theme.fontSans }}>{row.key.endsWith(':1') ? 'Sin repetición' : 'Cambio de hora'}</Text> : hours.length === 25 && slot.hour === 2 ? <Text style={{ fontSize: 10, color: theme.textSecondary }}>{slot.offset}</Text> : null}
              </View>;
            })}
            {blocks.map((block) => {
              const { session } = block;
              if ('kind' in session) return <AnimatedPressable key={block.key} onPress={() => setExternalDetail(session)} hoverLift={false}
                accessibilityRole="button" accessibilityLabel={session.title + ', ' + externalEventTime(session) + ', ' + eventSource(session)}
                style={[styles.event, { top: block.top + 1, height: Math.max(12, block.height - 2), left: `${block.lane / block.lanes * 100}%`, width: `${100 / block.lanes}%`, backgroundColor: session.kind==='REFERRAL'?theme.agendaProvenance.referral.background:theme.bgMuted, borderLeftColor: session.kind==='REFERRAL'?theme.agendaProvenance.referral.border:theme.textMuted, opacity: session.kind==='REFERRAL' || session.busy ? 1 : 0.7 }]}>
                <View style={{ flexDirection: 'row', gap: 3, alignItems: 'flex-start' }}><Ionicons name={session.kind==='REFERRAL'?'people-outline':'logo-google'} size={10} color={theme.textSecondary} /><Text numberOfLines={block.height >= (session.kind==='REFERRAL'?48:68) ? 2 : 1} style={{ flex: 1, color: theme.textPrimary, fontFamily: theme.fontSansSemiBold, fontSize: 12, lineHeight: 14 }}>{block.height < 34 ? externalEventTime(session) + ' · ' : ''}{session.title}</Text></View>
                {block.height >= 34 && <Text numberOfLines={1} style={{ color: theme.textSecondary, fontFamily: theme.fontSans, fontSize: 11 }}>{externalEventTime(session)}{session.kind==='REFERRAL'?' · Derivada':session.busy ? '' : ' · Libre'}</Text>}
              </AnimatedPressable>;
              const conflict = session.status !== 'cancelled' && externalEvents.some(e => e.busy && Date.parse(e.startsAt) < session.date.getTime() + session.duration * 60_000 && Date.parse(e.endsAt) > session.date.getTime());
              const palette = getProvenancePalette(theme, session);
              const status = getStatusLabel(getSessionDisplayStatus(session, currentTime));
              const description = `${conflict ? 'Coincide con otro compromiso. ' : ''}${session.clientName}, ${formatSessionTimeRange(session)}, ${getProvenanceLabel(session.provenance, session.relationshipContext)}, ${status}${hours.length !== 24 ? `, ${block.offset}` : ''}`;
              return <AnimatedPressable key={block.key} onPress={() => onOpenSession(session.id)} hoverLift={false} pressScale={0.99}
                accessibilityRole="button" accessibilityLabel={description}
                style={[styles.event, { top: block.top + 1, height: Math.max(12, block.height - 2), paddingVertical: block.height < 28 ? 0 : 3, left: `${block.lane / block.lanes * 100}%`, width: `${100 / block.lanes}%`, backgroundColor: theme.bgCard, borderLeftColor: palette.border }]}>
                <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: palette.background }]} />
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <Text numberOfLines={1} style={{ flex: 1, color: session.status === 'cancelled' ? theme.textSecondary : theme.textPrimary, fontFamily: theme.fontSansBold, fontSize: 12, lineHeight: 15, textDecorationLine: session.status === 'cancelled' ? 'line-through' : 'none' }}>{session.status === 'cancelled' ? 'Cancelada · ' : ''}{block.height < 34 ? `${formatSessionTimeRange(session)} · ` : ''}{session.clientName}</Text>
                  {session.status === 'pending' && block.height < 34 ? <Text style={{ color: theme.textPrimary, fontFamily: theme.fontSansBold, fontSize: 10, lineHeight: 15 }}>Pendiente</Text> : null}
                </View>
                {block.height >= 34 ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
                  {session.status === 'pending' ? <Text style={{ color: theme.textPrimary, fontFamily: theme.fontSansBold, fontSize: 10, lineHeight: 13 }}>Pendiente</Text> : null}
                  <Text numberOfLines={1} style={{ flexShrink: 1, color: theme.textPrimary, fontFamily: theme.fontSans, fontSize: 12, lineHeight: 13 }}>{formatSessionTimeRange(session)}{hours.length === 25 ? ` · ${block.offset}` : ''}</Text>
                </View> : null}
                {conflict && block.height >= 48 && <Text numberOfLines={1} style={{ color: theme.warning, fontFamily: theme.fontSansSemiBold, fontSize: 11 }}>Coincide con otro compromiso</Text>}
                {block.height >= 48 ? <Text numberOfLines={1} style={{ color: theme.textSecondary, fontFamily: theme.fontSans, fontSize: 11, lineHeight: 12 }}>{getProvenanceLabel(session.provenance, session.relationshipContext)}</Text> : null}
                {block.height >= 68 && session.status !== 'pending' ? <Text numberOfLines={1} style={{ color: theme.textSecondary, fontFamily: theme.fontSans, fontSize: 11 }}>{status}</Text> : null}
                {block.height >= 86 ? <Text numberOfLines={1} style={{ color: theme.textSecondary, fontFamily: theme.fontSans, fontSize: 11 }}>{getSessionTypeLabel(session.type)}</Text> : null}
              </AnimatedPressable>;
            })}
            {nowTop !== null ? <View pointerEvents="none" style={[styles.now, { top: nowTop, borderColor: theme.warning }]} /> : null}
          </View>;
        })}
      </View>
    </ScrollView>
    <ExternalEventDetail event={externalEvents.find(e=>e.id===externalDetail?.id) ?? null} onClose={() => setExternalDetail(null)} />
  </View>;
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', borderBottomWidth: 1, paddingRight: 12 },
  rail: { width: 68 }, zone: { fontSize: 11, alignSelf: 'flex-end', padding: 8 },
  dayHeader: { flex: 1, alignItems: 'center', paddingVertical: 8, gap: 3 },
  dateCircle: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  hour: { height: DAY_HOUR_HEIGHT, borderTopWidth: 1, fontSize: 11, textAlign: 'right', paddingRight: 8, paddingTop: 3 },
  column: { flex: 1, minWidth: 0, position: 'relative', borderLeftWidth: 1 },
  gridHour: { position: 'absolute', left: 0, right: 0, height: DAY_HOUR_HEIGHT, borderTopWidth: 1 },
  halfHour: { position: 'absolute', top: DAY_HOUR_HEIGHT / 2, left: 0, right: 0, borderTopWidth: StyleSheet.hairlineWidth, opacity: 0.5 },
  event: { position: 'absolute', zIndex: 2, borderLeftWidth: 3, borderRadius: 5, paddingHorizontal: 5, paddingVertical: 3, overflow: 'hidden', borderRightWidth: 2, borderRightColor: 'transparent' },
  now: { position: 'absolute', zIndex: 1, left: 0, right: 0, borderTopWidth: 2 },
});
