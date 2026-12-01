import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { AnimatedPressable } from '../../../components/common';
import { CompactTimeSlotPicker } from '../../../components/common/CompactTimeSlotPicker';
import { borderRadius, spacing } from '../../../constants/colors';
import { useTheme } from '../../../contexts/ThemeContext';
import * as sessionsService from '../../../services/sessionsService';
import type { AvailableSlotDay } from '../../../services/sessionsService';
import { calendarVerificationNeedsAttention, PATIENT_CALENDAR_WARNING } from '../../../services/externalCalendarContracts';
import { formatMadridDateKey, getMadridDateKey } from '../../../utils/madridTime';
import { useDiscoveryRevalidation } from '../../../hooks/useDiscoveryRevalidation';
import type { SelectedProfileSlot } from '../types';

interface SelectableAvailabilityPreviewProps {
  specialistId: string;
  optionId?: string;
  firstVisit?: boolean;
  nextAvailable?: string | null;
  canBook?: boolean;
  selectedSlot?: SelectedProfileSlot | null;
  onSlotChange: (selection: SelectedProfileSlot | null) => void;
  timeZoneLabel?: string;
  onSelectionInvalidated?: () => void;
  onValidationChange?: (validated: boolean) => void;
  compact?: boolean;
  onOpenFullCalendar?: () => void;
  revalidateOnFocus?: boolean;
}

const DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const DATE_RANGE_DAYS = 28;
const DATE_SCROLL_STEP = 252;

interface DateScrollMetrics {
  contentWidth: number;
  offsetX: number;
  viewportWidth: number;
}

const addDaysToDateKey = (dateKey: string, days: number): string => {
  const [year, month, day] = dateKey.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + days, 12)).toISOString().slice(0, 10);
};

const resolveStartDateKey = (nextAvailable?: string | null): string => {
  const todayKey = getMadridDateKey();
  if (!nextAvailable) return todayKey;
  if (DATE_KEY_PATTERN.test(nextAvailable)) {
    return nextAvailable < todayKey ? todayKey : nextAvailable;
  }
  const parsedDate = new Date(nextAvailable);
  if (Number.isNaN(parsedDate.getTime())) return todayKey;
  const resolvedDateKey = getMadridDateKey(parsedDate);
  return resolvedDateKey < todayKey ? todayKey : resolvedDateKey;
};

const getDayLabel = (dateKey: string): string =>
  formatMadridDateKey(dateKey, { weekday: 'short' }).replace('.', '');

const getDayNumberLabel = (dateKey: string): string =>
  formatMadridDateKey(dateKey, { day: 'numeric', month: 'short' });

export const SelectableAvailabilityPreview: React.FC<SelectableAvailabilityPreviewProps> = ({
  specialistId,
  optionId,
  firstVisit = false,
  nextAvailable,
  canBook = true,
  selectedSlot,
  onSlotChange,
  timeZoneLabel = 'Horarios en Europe/Madrid',
  onSelectionInvalidated,
  onValidationChange,
  compact = false,
  onOpenFullCalendar,
  revalidateOnFocus = false,
}) => {
  const { theme, isDark } = useTheme();
  const styles = useMemo(() => createStyles(theme, isDark), [theme, isDark]);
  const startDate = useMemo(() => resolveStartDateKey(nextAvailable), [nextAvailable]);
  const dates = useMemo(
    () => Array.from({ length: DATE_RANGE_DAYS }, (_, index) => addDaysToDateKey(startDate, index)),
    [startDate],
  );
  const dateScrollRef = useRef<ScrollView>(null);
  const previousAvailabilityContextRef = useRef({ specialistId, startDate, optionId });
  const [selectedDate, setSelectedDate] = useState(selectedSlot?.date ?? dates[0]);
  const [firstVisibleDate, setFirstVisibleDate] = useState(0);
  const [slotCache, setSlotCache] = useState<Record<string, AvailableSlotDay>>({});
  const [loadingDate, setLoadingDate] = useState<string | null>(null);
  const [errorDate, setErrorDate] = useState<string | null>(null);
  const activeSlotRequest = useRef<{ cacheKey: string } | null>(null);
  // Rendering/selection callbacks are not inputs to the availability query.
  // Read their latest values when a response arrives without restarting it.
  const responseHandlers = useRef({ selectedSlot, onSlotChange, onSelectionInvalidated, onValidationChange });
  responseHandlers.current = { selectedSlot, onSlotChange, onSelectionInvalidated, onValidationChange };
  const [dateScrollMetrics, setDateScrollMetrics] = useState<DateScrollMetrics>({
    contentWidth: 0,
    offsetX: 0,
    viewportWidth: 0,
  });

  useEffect(() => {
    const previousContext = previousAvailabilityContextRef.current;
    if (
      previousContext.specialistId === specialistId
      && previousContext.startDate === startDate
      && previousContext.optionId === optionId
    ) return;
    previousAvailabilityContextRef.current = { specialistId, startDate, optionId };
    setSelectedDate(dates[0]);
    setFirstVisibleDate(0);
    setErrorDate(null);
    dateScrollRef.current?.scrollTo({ x: 0, animated: false });
    setDateScrollMetrics((current) => ({ ...current, offsetX: 0 }));
    onSlotChange(null);
  }, [dates, onSlotChange, specialistId, startDate, optionId]);

  const cacheKey = `${specialistId}:${optionId ?? 'default'}:${firstVisit}:${selectedDate}`;
  useDiscoveryRevalidation(useCallback(() => {
    if (!canBook || activeSlotRequest.current?.cacheKey === cacheKey) return;
    responseHandlers.current.onValidationChange?.(false);
    setSlotCache(current => {
      const updated = { ...current };
      delete updated[cacheKey];
      return updated;
    });
  }, [cacheKey, canBook]), revalidateOnFocus);

  useEffect(() => {
    let active = true;
    const loadSlots = async () => {
      if (!canBook) return;
      if (slotCache[cacheKey]) {
        setLoadingDate(null);
        setErrorDate(null);
        responseHandlers.current.onValidationChange?.(true);
        return;
      }
      const request = { cacheKey };
      activeSlotRequest.current = request;
      setLoadingDate(selectedDate);
      setErrorDate(null);
      responseHandlers.current.onValidationChange?.(false);
      try {
        const day = await sessionsService.getAvailableSlotDay(specialistId, selectedDate, optionId, undefined, firstVisit);
        if (!active) return;
        const availableSlots = day.slots.filter((slot) => slot.available !== false);
        const { selectedSlot, onSlotChange, onSelectionInvalidated, onValidationChange } = responseHandlers.current;
        setSlotCache((current) => ({
          ...current,
          [cacheKey]: { slots: availableSlots, verification: day.verification },
        }));
        if (selectedSlot?.date === selectedDate && !availableSlots.some(slot =>
          slot.startTime === selectedSlot.slot.startTime && slot.endTime === selectedSlot.slot.endTime
        )) {
          onSlotChange(null);
          onSelectionInvalidated?.();
        }
        onValidationChange?.(true);
      } catch {
        if (active) {
          setErrorDate(selectedDate);
          responseHandlers.current.onSlotChange(null);
        }
      } finally {
        if (activeSlotRequest.current === request) activeSlotRequest.current = null;
        if (active) setLoadingDate(null);
      }
    };
    void loadSlots();
    return () => { active = false; };
  }, [canBook, cacheKey, selectedDate, slotCache, specialistId, optionId, firstVisit]);

  if (!canBook) return null;

  const day = slotCache[cacheKey];
  const selectedSlots = day?.slots ?? [];
  const loading = loadingDate === selectedDate;
  const hasError = errorDate === selectedDate;
  const maximumDateScroll = Math.max(
    0,
    dateScrollMetrics.contentWidth - dateScrollMetrics.viewportWidth,
  );
  const visibleDateCount = Math.max(1, Math.floor((dateScrollMetrics.viewportWidth + 6) / 54));
  const compactDateStart = Math.min(firstVisibleDate, Math.max(0, dates.length - visibleDateCount));
  const visibleDates = compact ? dates.slice(compactDateStart, compactDateStart + visibleDateCount) : dates;
  const canScrollDatesBack = compact ? compactDateStart > 0 : dateScrollMetrics.offsetX > 1;
  const canScrollDatesForward = compact ? compactDateStart + visibleDateCount < dates.length : dateScrollMetrics.offsetX < maximumDateScroll - 1;

  const scrollDates = (direction: -1 | 1) => {
    if (compact) {
      setFirstVisibleDate(Math.max(0, Math.min(dates.length - visibleDateCount, compactDateStart + direction * visibleDateCount)));
      return;
    }
    const nextOffset = Math.max(
      0,
      Math.min(maximumDateScroll, dateScrollMetrics.offsetX + direction * DATE_SCROLL_STEP),
    );
    dateScrollRef.current?.scrollTo({ x: nextOffset, animated: true });
    setDateScrollMetrics((current) => ({ ...current, offsetX: nextOffset }));
  };

  const handleDateSelect = (date: string) => {
    if (date === selectedDate) return;
    setSelectedDate(date);
    onValidationChange?.(false);
    if (selectedSlot && selectedSlot.date !== date) onSlotChange(null);
  };

  const previousDates = <AnimatedPressable
    accessibilityRole="button" accessibilityLabel="Ver días anteriores"
    accessibilityState={{ disabled: !canScrollDatesBack }}
    disabled={!canScrollDatesBack} hoverLift={false} pressScale={0.95}
    onPress={() => scrollDates(-1)}
    style={[styles.dateNavButton, compact && styles.inlineDateArrow, !canScrollDatesBack && styles.dateNavButtonDisabled]}>
    <Ionicons name="chevron-back" size={17} color={theme.textPrimary} />
  </AnimatedPressable>;
  const nextDates = <AnimatedPressable
    accessibilityRole="button" accessibilityLabel="Ver días siguientes"
    accessibilityState={{ disabled: !canScrollDatesForward }}
    disabled={!canScrollDatesForward} hoverLift={false} pressScale={0.95}
    onPress={() => scrollDates(1)}
    style={[styles.dateNavButton, compact && styles.inlineDateArrow, !canScrollDatesForward && styles.dateNavButtonDisabled]}>
    <Ionicons name="chevron-forward" size={17} color={theme.textPrimary} />
  </AnimatedPressable>;

  return (
    <View style={[styles.container, compact && { gap: 8 }]}>
      <View style={styles.headerRow}>
        <View style={{ flex: 1 }}>
          <Text accessibilityRole="header" aria-level={2} style={[styles.title, compact && { fontSize: 15, lineHeight: 21 }]}>{compact ? 'Disponibilidad' : 'Elige tu horario'}</Text>
          <Text style={styles.subtitle}>{timeZoneLabel}</Text>
        </View>
        {compact ? onOpenFullCalendar ? <AnimatedPressable accessibilityRole="button" onPress={onOpenFullCalendar}
          hoverLift={false} style={{ minHeight: 44, justifyContent: 'center', maxWidth: 164 }}>
          <Text style={[styles.retryText, { textAlign: 'right' }]}>Ver calendario completo →</Text>
        </AnimatedPressable> : null : <View style={styles.liveBadge}>
          <Ionicons name="flash-outline" size={13} color={theme.secondaryDark} />
          <Text style={styles.liveBadgeText}>Actualizado</Text>
        </View>}
      </View>

      {!compact ? <View style={styles.dateNavigation}>
        <Text style={styles.dateRangeLabel}>Próximos {DATE_RANGE_DAYS} días</Text>
        <View style={styles.dateNavigationActions}>{previousDates}{nextDates}</View>
      </View> : null}
      <View style={compact && styles.inlineDates}>
      {compact ? previousDates : null}
      <ScrollView
        ref={dateScrollRef}
        style={compact && styles.dateScroller}
        horizontal
        scrollEnabled={!compact}
        nestedScrollEnabled
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={[styles.dateStrip, compact && { gap: 6, paddingRight: 0, flexGrow: 1 }]}
        onContentSizeChange={(contentWidth) => {
          setDateScrollMetrics((current) => ({ ...current, contentWidth }));
        }}
        onLayout={(event) => {
          const viewportWidth = event.nativeEvent.layout.width;
          setDateScrollMetrics((current) => ({ ...current, viewportWidth }));
        }}
        onScroll={(event) => {
          const offsetX = event.nativeEvent.contentOffset.x;
          setDateScrollMetrics((current) => (
            Math.abs(current.offsetX - offsetX) < 1
              ? current
              : { ...current, offsetX }
          ));
        }}
        scrollEventThrottle={32}
      >
        {visibleDates.map((date) => {
          const active = date === selectedDate;
          return (
            <AnimatedPressable
              key={date}
              testID={`availability-date-${date}`}
              accessibilityRole="button"
              accessibilityLabel={`Ver disponibilidad del ${formatMadridDateKey(date, {
                weekday: 'long',
                day: 'numeric',
                month: 'long',
              })}`}
              accessibilityState={{ selected: active }}
              hoverLift={false}
              pressScale={0.97}
              onPress={() => handleDateSelect(date)}
              style={[styles.dateButton, compact && { width: 0, flex: 1, minHeight: 52, paddingHorizontal: 2 }, active && styles.dateButtonSelected]}
            >
              <Text style={[styles.dateWeekday, active && styles.dateTextSelected]}>{getDayLabel(date)}</Text>
              <Text style={[styles.dateDay, active && styles.dateTextSelected]}>{getDayNumberLabel(date)}</Text>
            </AnimatedPressable>
          );
        })}
      </ScrollView>
      {compact ? nextDates : null}
      </View>

      <View style={styles.slotsArea}>
        {selectedSlots.length > 0 && calendarVerificationNeedsAttention(day?.verification) && (
          <Text accessibilityRole="alert" style={styles.stateText}>{PATIENT_CALENDAR_WARNING}</Text>
        )}
        {loading ? (
          <View style={styles.stateBox}>
            <ActivityIndicator size="small" color={theme.primary} />
            <Text style={styles.stateText}>Consultando horarios</Text>
          </View>
        ) : hasError ? (
          <View style={styles.stateBox}>
            <Ionicons name="cloud-offline-outline" size={18} color={theme.warning} />
            <Text style={styles.stateText}>No pudimos cargar este día.</Text>
            <AnimatedPressable
              hoverLift={false}
              pressScale={0.98}
              onPress={() => {
                setSlotCache((current) => {
                  const next = { ...current };
                  delete next[cacheKey];
                  return next;
                });
                setErrorDate(null);
              }}
              style={styles.retryButton}
            >
              <Text style={styles.retryText}>Reintentar</Text>
            </AnimatedPressable>
          </View>
        ) : selectedSlots.length === 0 ? (
          <View style={styles.stateBox}>
            <Ionicons name="calendar-clear-outline" size={18} color={theme.textMuted} />
            <Text style={styles.stateText}>No hay horas libres este día.</Text>
          </View>
        ) : (
          <CompactTimeSlotPicker
            columns={compact ? 3 : 2}
            slots={selectedSlots}
            selectedTime={selectedSlot?.date === selectedDate ? selectedSlot.slot.startTime : null}
            resetKey={`${specialistId}-${selectedDate}-${optionId}`}
            onSelect={slot => onSlotChange({ date: selectedDate, slot })}
            renderSlot={(slot) => {
              const active = selectedSlot?.date === selectedDate
                && selectedSlot.slot.startTime === slot.startTime;
              return (
                <AnimatedPressable
                  key={`${selectedDate}-${slot.startTime}`}
                  accessibilityRole="button"
                  accessibilityLabel={`${active ? 'Quitar' : 'Elegir'} ${slot.startTime}`}
                  accessibilityState={{ selected: active }}
                  hoverLift={false}
                  pressScale={0.97}
                  onPress={() => onSlotChange(active ? null : { date: selectedDate, slot })}
                  style={[styles.slotButton, compact && { paddingVertical: 6, paddingHorizontal: 4 }, active && styles.slotButtonSelected]}
                >
                  <Ionicons name="time-outline" size={16} color={active ? theme.textOnPrimary : theme.primary} accessible={false} />
                  <Text style={[styles.slotText, active && styles.slotTextSelected]}>{slot.startTime}</Text>
                </AnimatedPressable>
              );
            }}
          />
        )}
      </View>
    </View>
  );
};

const createStyles = (
  theme: ReturnType<typeof useTheme>['theme'],
  isDark: boolean,
) => StyleSheet.create({
  container: { gap: spacing.md },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  title: { fontSize: 18, lineHeight: 23, fontFamily: theme.fontHeading, color: theme.textPrimary },
  subtitle: { marginTop: 2, fontSize: 12, color: theme.textSecondary },
  liveBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: borderRadius.full,
    backgroundColor: theme.secondaryAlpha12,
  },
  liveBadgeText: { fontSize: 11, fontFamily: theme.fontSansSemiBold, color: theme.secondaryDark },
  dateNavigation: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  dateRangeLabel: {
    fontSize: 11,
    lineHeight: 16,
    fontFamily: theme.fontSansSemiBold,
    color: theme.textMuted,
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  dateNavigationActions: { flexDirection: 'row', gap: spacing.xs },
  inlineDates: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dateScroller: { flex: 1, minWidth: 0 },
  inlineDateArrow: { flexShrink: 0, width: 40, height: 44, borderWidth: 0, backgroundColor: 'transparent' },
  dateNavButton: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: borderRadius.full,
    borderWidth: 1,
    borderColor: theme.border,
    backgroundColor: isDark ? theme.bgElevated : theme.bgCard,
  },
  dateNavButtonDisabled: { opacity: 0.34 },
  dateStrip: { gap: spacing.xs, paddingRight: spacing.xs },
  dateButton: {
    width: 76,
    minHeight: 58,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xs,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: theme.border,
    backgroundColor: isDark ? theme.bgElevated : theme.primaryMuted,
  },
  dateButtonSelected: { borderColor: theme.primary, backgroundColor: theme.primary },
  dateWeekday: {
    fontSize: 11,
    lineHeight: 14,
    fontFamily: theme.fontSansSemiBold,
    color: isDark ? theme.textSecondary : theme.textPrimary,
    textTransform: 'capitalize',
  },
  dateDay: {
    marginTop: 3,
    fontSize: 13,
    lineHeight: 17,
    fontFamily: theme.fontSansSemiBold,
    color: theme.textPrimary,
    textTransform: 'capitalize',
  },
  dateTextSelected: { color: theme.textOnPrimary },
  slotsArea: { minHeight: 78 },
  slotButton: {
    width: '100%',
    minWidth: 0,
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.sm,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: theme.primaryAlpha20,
    backgroundColor: isDark ? theme.bgElevated : theme.primaryAlpha12,
  },
  slotButtonSelected: { backgroundColor: theme.primary, borderColor: theme.primary },
  slotText: { fontSize: 13, fontFamily: theme.fontSansSemiBold, color: theme.textPrimary },
  slotTextSelected: { color: theme.textOnPrimary },
  stateBox: {
    minHeight: 78,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.md,
    gap: spacing.xs,
    borderRadius: borderRadius.md,
    backgroundColor: isDark ? theme.bgElevated : theme.primaryMuted,
  },
  stateText: {
    fontSize: 12,
    lineHeight: 17,
    color: isDark ? theme.textSecondary : theme.textPrimary,
    textAlign: 'center',
  },
  retryButton: { minHeight: 32, justifyContent: 'center', paddingHorizontal: spacing.sm },
  retryText: { fontSize: 12, fontFamily: theme.fontSansSemiBold, color: theme.primary },
});

export default SelectableAvailabilityPreview;
