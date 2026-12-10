import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { AnimatedPressable, type AnimatedPressableHandle } from '../common/AnimatedPressable';
import { SchedulerCalendar } from './SchedulerCalendar';
import { borderRadius, spacing } from '../../constants/colors';
import { useTheme } from '../../contexts/ThemeContext';
import { formatMadridDateKey, getMadridDateKey, parseMadridDateTime } from '../../utils/madridTime';

const months = Array.from({ length: 12 }, (_, index) => ({
  key: String(index + 1).padStart(2, '0'),
  label: formatMadridDateKey(`2026-${String(index + 1).padStart(2, '0')}-01`, { month: 'long' }),
}));
const capitalize = (value: string) => value.charAt(0).toUpperCase() + value.slice(1);

// Keep date keys unchanged at the service boundary; the field only formats their presentation.
export function CalendarField({ label, value, onChangeText, disabled = false, granularity = 'day', allowAllMonths = true, hideLabel = false }: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  disabled?: boolean;
  granularity?: 'day' | 'month';
  allowAllMonths?: boolean;
  hideLabel?: boolean;
}) {
  const { theme } = useTheme();
  const { width, height } = useWindowDimensions();
  const compact = width < 720;
  const trigger = useRef<AnimatedPressableHandle>(null);
  const [open, setOpen] = useState(false);
  const [anchor, setAnchor] = useState<{ x: number; y: number; height: number }>();
  const [panelHeight, setPanelHeight] = useState(400);
  const [year, setYear] = useState(Number((value || getMadridDateKey()).slice(0, 4)));
  const monthly = granularity === 'month';
  const [chooseMonth, setChooseMonth] = useState(false);
  const [calendarDay, setCalendarDay] = useState(getMadridDateKey);
  const validDay = parseMadridDateTime(value, '12:00') ? value : '';
  const shownValue = monthly ? (/^\d{4}-(0[1-9]|1[0-2])$/.test(value) ? value : '') : validDay;
  const close = useCallback(() => {
    setOpen(false);
    if (Platform.OS === 'web') setTimeout(() => trigger.current?.focus(), 0);
  }, []);

  useEffect(() => {
    if (!open) return;
    trigger.current?.measureInWindow((x, y, _width, triggerHeight) => setAnchor({ x, y, height: triggerHeight }));
  }, [open, width, height]);

  useEffect(() => {
    if (!open || Platform.OS !== 'web' || typeof document === 'undefined') return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); close(); }
    };
    document.addEventListener('keydown', onKeyDown, true);
    return () => document.removeEventListener('keydown', onKeyDown, true);
  }, [open, close]);

  const select = (date: string) => { onChangeText(date); close(); };
  const panelWidth = Math.min(368, width - spacing.md * 2);
  const maxHeight = Math.max(0, height - spacing.md * 2);
  const visibleHeight = Math.min(panelHeight, maxHeight);
  const below = anchor ? anchor.y + anchor.height + spacing.xs : spacing.md;
  const top = Math.max(spacing.md, Math.min(
    below + visibleHeight <= height - spacing.md ? below : (anchor?.y ?? height) - visibleHeight - spacing.xs,
    height - visibleHeight - spacing.md,
  ));
  const dateLabel = shownValue ? capitalize(formatMadridDateKey(monthly ? `${shownValue}-01` : shownValue, monthly
    ? { month: 'long', year: 'numeric' }
    : { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }))
    : monthly ? 'Todos los meses' : 'Seleccionar fecha';

  return <View style={styles.field}>
    {!hideLabel && <Text style={[styles.label, { color: theme.textPrimary, fontFamily: theme.fontSansSemiBold }]}>{label}</Text>}
    <AnimatedPressable focusRef={trigger} accessibilityRole="button" accessibilityLabel={label}
      accessibilityHint={dateLabel} accessibilityState={{ expanded: open, disabled }} disabled={disabled}
      hoverLift={false} pressScale={0.98} onPress={() => { const day = (monthly && shownValue ? shownValue + '-01' : shownValue) || getMadridDateKey(); setYear(Number(day.slice(0, 4))); setCalendarDay(day); setChooseMonth(monthly); setOpen(true); }}
      style={[styles.trigger, monthly && { minHeight: 48 }, { borderColor: open ? theme.primary : theme.border, backgroundColor: open ? theme.primaryAlpha12 : theme.bgMuted, opacity: disabled ? 0.5 : 1 }, hideLabel && !open ? { backgroundColor: theme.bgCard, borderColor: 'transparent', borderRadius: 12 } : null]}>
      <View style={styles.copy}>
        <Text style={{ color: theme.textPrimary, fontFamily: monthly ? theme.fontSans : theme.fontSansSemiBold, fontSize: 14 }}>{dateLabel}</Text>
      </View>
      <Ionicons name={open ? 'chevron-up-outline' : 'calendar-outline'} size={19} color={theme.primary} />
    </AnimatedPressable>
    {open ? <Modal transparent visible animationType={Platform.OS === 'web' ? 'none' : 'fade'} statusBarTranslucent onRequestClose={close}>
      <View style={[styles.layer, compact && { justifyContent: 'center', alignItems: 'center', backgroundColor: theme.overlay }]} accessibilityViewIsModal>
        <Pressable accessible={false} testID="commission-date-backdrop" style={StyleSheet.absoluteFill} onPress={close} />
        <View onLayout={event => setPanelHeight(event.nativeEvent.layout.height)} style={[styles.panel, {
          width: panelWidth, maxHeight, borderColor: theme.border, backgroundColor: theme.bgElevated, shadowColor: theme.shadowNeutral,
        }, !compact && { position: 'absolute', top, left: Math.max(spacing.md, Math.min(anchor?.x ?? spacing.md, width - panelWidth - spacing.md)) }]}>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.panelContent}>
            <View style={styles.panelHeader}>
              <Text accessibilityRole="header" style={[styles.copy, { color: theme.textPrimary, fontFamily: theme.fontSansSemiBold, fontSize: 14 }]}>{label}</Text>
              <AnimatedPressable accessibilityRole="button" accessibilityLabel="Cerrar calendario" onPress={close} hoverLift={false} style={styles.iconButton}>
                <Ionicons name="close-outline" size={21} color={theme.textSecondary} />
              </AnimatedPressable>
            </View>
            {chooseMonth ? <>
              <View style={styles.yearRow}>
                <AnimatedPressable accessibilityRole="button" accessibilityLabel="Año anterior" disabled={year <= 1} onPress={() => setYear(year - 1)} hoverLift={false} style={styles.iconButton}><Ionicons name="chevron-back" size={18} color={theme.primary} /></AnimatedPressable>
                <Text accessibilityLiveRegion="polite" style={{ color: theme.textPrimary, fontFamily: theme.fontHeading, fontSize: 20 }}>{year}</Text>
                <AnimatedPressable accessibilityRole="button" accessibilityLabel="Año siguiente" disabled={year >= 9999} onPress={() => setYear(year + 1)} hoverLift={false} style={styles.iconButton}><Ionicons name="chevron-forward" size={18} color={theme.primary} /></AnimatedPressable>
              </View>
              <View style={styles.monthGrid}>
                {months.map(month => {
                  const key = `${String(year).padStart(4, '0')}-${month.key}`;
                  const selected = (monthly ? value : calendarDay.slice(0,7)) === key;
                  return <AnimatedPressable key={month.key} accessibilityRole="button" accessibilityLabel={`${capitalize(month.label)} de ${year}`} accessibilityState={{ selected }}
                    onPress={() => { if (monthly) select(key); else { setCalendarDay(key + '-01'); setChooseMonth(false); } }} hoverLift={false} style={[styles.month, { backgroundColor: selected ? theme.primary : theme.bgMuted, borderColor: selected ? theme.primary : theme.border }]}>
                    <Text style={{ color: selected ? theme.textOnPrimary : theme.textPrimary, fontFamily: selected ? theme.fontSansSemiBold : theme.fontSans, fontSize: 13 }}>{capitalize(month.label)}</Text>
                  </AnimatedPressable>;
                })}
              </View>
              {monthly && allowAllMonths && <AnimatedPressable accessibilityRole="button" onPress={() => select('')} hoverLift={false} style={styles.clear}><Text style={{ color: theme.primary, fontFamily: theme.fontSansSemiBold }}>Todos los meses</Text></AnimatedPressable>}
            </> : <><AnimatedPressable accessibilityRole="button" accessibilityLabel="Cambiar mes o año" onPress={() => setChooseMonth(true)} hoverLift={false} style={styles.clear}><Text style={{color:theme.link,fontFamily:theme.fontSansSemiBold}}>Cambiar mes o año</Text></AnimatedPressable><SchedulerCalendar key={calendarDay} current={calendarDay} markedDates={value ? { [value]: { selected: true, selectedColor: theme.primary, selectedTextColor: theme.textOnPrimary } } : undefined} onSelectDate={select} /></>}
          </ScrollView>
        </View>
      </View>
    </Modal> : null}
  </View>;
}

const styles = StyleSheet.create({
  field: { gap: 7 },
  label: { fontSize: 14 },
  trigger: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 54, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderWidth: 1, borderRadius: borderRadius.lg },
  copy: { flex: 1, minWidth: 0 },
  layer: { flex: 1 },
  panel: { borderWidth: 1, borderRadius: borderRadius.lg, overflow: 'hidden', elevation: 12, shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.12, shadowRadius: 22 },
  panelContent: { padding: spacing.sm },
  panelHeader: { flexDirection: 'row', alignItems: 'center', paddingLeft: spacing.sm },
  iconButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: borderRadius.full },
  yearRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.sm },
  monthGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  month: { width: '32%', flexGrow: 1, minHeight: 44, borderWidth: 1, borderRadius: borderRadius.md, justifyContent: 'center', alignItems: 'center' },
  clear: { minHeight: 44, alignItems: 'center', justifyContent: 'center', marginTop: spacing.sm },
});
