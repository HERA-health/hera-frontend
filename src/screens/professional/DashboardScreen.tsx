import { OriginActivityPanel } from '../../components/professional/statistics/OriginActivityPanel';
import { WorkflowTabs } from '../referrals/WorkflowUI';
import { NetworkStatistics } from '../collaborations/NetworkStatistics';
import React, { useCallback, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { navigateProfessionalSection } from '../../navigation/professionalNavigation';
import { Button } from '../../components/common/Button';
import { useTheme } from '../../contexts/ThemeContext';
import type { Theme } from '../../constants/theme';
import { SimpleDropdown } from '../../components/common/SimpleDropdown';
import { useAppAlertState } from '../../components/common/alert';
import { TourTarget } from '../../components/onboarding/TourTarget';
import { useProfessionalTourAutoStart, useProfessionalTourStepPreparation } from '../../components/onboarding/professionalTourContext';
import { useProfessionalTourScrollPreparation } from '../../components/onboarding/useProfessionalTourScrollPreparation';
import { useFocusedRateLimitRecovery } from '../../hooks/useGeneralRateLimit';
import { useBillingRefresh } from '../../hooks/useBillingRefresh';
import { subscribeProfessionalHomeChanges } from '../../services/dashboardService';
import { getStatistics, StatisticsData, StatisticsPeriod } from '../../services/statisticsService';
import { billingMetricComparison } from './utils/billingMetricComparison';
import { Meter, MONTHS, money, OriginChart, StatisticsTimeChart } from '../../components/professional/statistics/StatisticsCharts';

export function currentStatisticsMonth(): { year: number; month: number } {
  const parts = new Intl.DateTimeFormat('en', { timeZone: 'Europe/Madrid', year: 'numeric', month: 'numeric' }).formatToParts(new Date());
  return { year: Number(parts.find(p => p.type === 'year')?.value), month: Number(parts.find(p => p.type === 'month')?.value) };
}

function Control({ label, children, icon, onPress, disabled = false, selected = false }: {
  label: string; children: React.ReactNode; onPress: () => void; disabled?: boolean; selected?: boolean;
  icon?: React.ComponentProps<typeof Ionicons>['name'];
}) {
  const { theme } = useTheme();
  const [focused, setFocused] = useState(false);
  const color = selected ? theme.actionPrimaryText : theme.textPrimary;
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled, selected }} disabled={disabled}
    onPress={onPress} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
    style={{ minWidth: 40, minHeight: 40, paddingHorizontal: 12, justifyContent: 'center', alignItems: 'center', borderRadius: icon ? 22 : 7,
      ...(icon && { flexDirection: 'row', flexShrink: 1, flexGrow: 1, gap: 6 }),
      backgroundColor: selected ? theme.actionPrimary : 'transparent', borderWidth: 2, borderColor: focused ? theme.focus : 'transparent', opacity: disabled ? .35 : 1 }}>
    {icon && <Ionicons name={icon} size={16} color={color} />}
    {typeof children === 'string' ? <Text style={{ fontSize: 13, color, flexShrink: 1, textAlign: 'center', fontFamily: icon && selected ? theme.fontSansSemiBold : theme.fontSansMedium }}>{children}</Text> : children}
  </Pressable>;
}

function Panel({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return <View style={styles.panel}>
    <View style={styles.panelHeader}><Text accessibilityRole="header" style={styles.panelTitle}>{title}</Text>{subtitle && <Text style={styles.caption}>{subtitle}</Text>}</View>
    {children}
  </View>;
}

export function DashboardScreen() {
  const navigation = useNavigation();
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [view,setView] = useState<'general'|'network'|'origins'|'activity'>('general');
  const [availableWidth, setAvailableWidth] = useState(0);
  const today = currentStatisticsMonth();
  const [period, setPeriod] = useState<StatisticsPeriod>({ period: 'month', ...today });
  const [compare, setCompare] = useState(false);
  useFocusEffect(useCallback(() => () => setCompare(false), []));
  const [selectedMonth, setSelectedMonth] = useState(today.month);
  const [data, setData] = useState<StatisticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const request = useRef(0);
  const scroll = useProfessionalTourScrollPreparation();
  const { isVisible: isAlertVisible } = useAppAlertState();
  const wide = availableWidth >= 1080;
  const medium = availableWidth >= 680;
  const fourKpis = availableWidth >= 720;
  const compactKpis = fourKpis ? !wide : availableWidth < 530;
  const load = useCallback(async () => {
    const id = ++request.current;
    setLoading(true); setError(null);
    try {
      const result = await getStatistics(period);
      if (id === request.current) setData(result);
    } catch (failure: unknown) {
      if (id === request.current) setError(failure instanceof Error ? failure.message : 'No se pudieron cargar las estadísticas');
    } finally {
      if (id === request.current) setLoading(false);
    }
  }, [period]);
  useFocusEffect(useCallback(() => {
    void load();
    const unsubscribe = subscribeProfessionalHomeChanges(() => { void load(); });
    return () => { request.current++; unsubscribe(); };
  }, [load]));
  useBillingRefresh(load, false);
  useFocusedRateLimitRecovery(() => { void load(); });
  useProfessionalTourAutoStart('professional_dashboard_v1', !loading && !error && data !== null && !isAlertVisible);
  const prepareIncome = useCallback(() => scroll.prepareTarget('professional.dashboard.income-chart'), [scroll]);
  const prepareKpis = useCallback(() => scroll.prepareTarget('professional.dashboard.kpis'), [scroll]);
  const prepareDetails = useCallback(() => scroll.prepareTarget('professional.dashboard.detail-charts'), [scroll]);
  useProfessionalTourStepPreparation('professional.dashboard.income-chart', prepareIncome);
  useProfessionalTourStepPreparation('professional.dashboard.kpis', prepareKpis);
  useProfessionalTourStepPreparation('professional.dashboard.detail-charts', prepareDetails);

  const changePeriod = (next: StatisticsPeriod) => {
    request.current++;
    setData(null); setLoading(true); setError(null); setPeriod(next);
  };
  const lastMonth = (year: number) => Math.min(selectedMonth, year === today.year ? today.month : 12);
  const quarterStart = (month: number) => 1 + 3 * Math.floor((month - 1) / 3);
  const selectPeriod = (mode: StatisticsPeriod['period'], year = period.year, month = lastMonth(year)) => {
    if (mode === 'year') return changePeriod({ period: mode, year });
    setSelectedMonth(month);
    changePeriod({ period: mode, year, month: mode === 'quarter' ? quarterStart(month) : month });
  };
  const changeYear = (year: number) => selectPeriod(period.period, year);
  const first = period.period === 'year' ? 1 : period.month - (period.period === 'sixMonths' ? 5 : 0);
  const last = period.period === 'year' ? 12 : period.month + (period.period === 'quarter' ? 2 : 0);
  const monthKey = (month: number) => new Date(Date.UTC(period.year, month - 1, 1)).toISOString().slice(0, 7);
  const from = monthKey(first), until = monthKey(last);
  const formatPeriod = (start: string, end: string) => {
    const startYear = start.slice(0, 4), endYear = end.slice(0, 4);
    if (period.period === 'year') return startYear;
    const startMonth = MONTHS[Number(start.slice(5)) - 1];
    if (start === end) return `${startMonth} ${startYear}`;
    const endMonth = MONTHS[Number(end.slice(5)) - 1];
    return `${startMonth.slice(0, 3)}${startYear === endYear ? '' : ' ' + startYear} – ${endMonth.slice(0, 3)} ${endYear}`;
  };
  const periodLabel = formatPeriod(from, until);
  const periodMonths = last - first + 1;
  const previousLabel = compare && view !== 'network'
    ? formatPeriod(monthKey(first - periodMonths), monthKey(first - 1)) : null;
  const kpiItems: Array<{ key: keyof StatisticsData['current']; label: string; helper: string; icon: React.ComponentProps<typeof Ionicons>['name'] }> = [
    { key: 'income', label: 'Ingresos cobrados', helper: 'Cobros menos devoluciones', icon: 'wallet-outline' },
    { key: 'completed', label: 'Sesiones completadas', helper: 'Sesiones atendidas', icon: 'calendar-outline' },
    { key: 'newPatients', label: 'Pacientes nuevos', helper: 'Primera sesión completada', icon: 'person-add-outline' },
    { key: 'attendedPatients', label: 'Pacientes atendidos en el período', helper: 'Personas únicas en el período', icon: 'people-outline' },
  ];
  const visible = !loading && !error ? data : null;
  const periodOptions = (
    <View style={[styles.controlGroup, styles.segment, !medium && { width: '100%', justifyContent: 'space-between' }]}>
      <Control label="Vista mensual" selected={period.period === 'month'} onPress={() => selectPeriod('month')}>Mes</Control>
      <Control label="Vista trimestral" selected={period.period === 'quarter'} onPress={() => selectPeriod('quarter')}>Trimestre</Control>
      <Control label="Últimos seis meses" selected={period.period === 'sixMonths'} onPress={() => selectPeriod('sixMonths', today.year, today.month)}>6 meses</Control>
      <Control label="Vista anual" selected={period.period === 'year'} onPress={() => selectPeriod('year')}>Año</Control>
    </View>
  );
  return <View style={styles.screen} onLayout={event => setAvailableWidth(event.nativeEvent.layout.width)}>
    <ScrollView ref={scroll.scrollRef} {...scroll.scrollProps} contentContainerStyle={[styles.content, !medium && { padding: 16 }]}>
      <View style={styles.header}>
        <View style={{ gap: 4, flexGrow: 1, flexBasis: 180 }}>
          <Text accessibilityRole="header" style={styles.title}>Estadísticas</Text>
          <View style={styles.periodLine}>
            <Text style={styles.periodLabel}>{periodLabel}</Text>
            {visible?.period.inProgress && <Text style={styles.inProgress}>En curso</Text>}
            {previousLabel && <View style={[styles.controlGroup, { gap: 6 }]}>
              <Ionicons name="swap-horizontal-outline" size={16} color={theme.textSecondary} />
              <Text accessibilityLabel={`Período anterior, ${previousLabel}`} style={styles.subtitle}>{previousLabel}</Text>
            </View>}
          </View>
        </View>
        <View style={[styles.filters, !medium && { width: '100%', justifyContent: 'space-between' }]}>
          <View style={styles.controlGroup}>
            <Control label="Año anterior" disabled={period.year <= 1900} onPress={() => changeYear(period.year - 1)}><Ionicons name="chevron-back" size={16} color={theme.textPrimary} /></Control>
            <Text style={styles.year}>{period.year}</Text>
            <Control label="Año siguiente" disabled={period.year >= today.year} onPress={() => changeYear(period.year + 1)}><Ionicons name="chevron-forward" size={16} color={theme.textPrimary} /></Control>
          </View>
          {medium && periodOptions}
          {period.period !== 'year' && <View style={{ minWidth: period.period === 'month' ? 134 : 176, flexGrow: medium ? 0 : 1 }}>
            <SimpleDropdown key={availableWidth} compact presentation="portal" keyboardNavigation
              accessibilityLabel={period.period === 'quarter' ? 'Trimestre de las estadísticas' : period.period === 'sixMonths' ? 'Mes final de los seis meses' : 'Mes de las estadísticas'}
              optionsMinWidth={220} optionsAlign="right" maxHeight={300}
              options={MONTHS.map((name, i) => ({
                label: period.period === 'quarter' ? name.slice(0, 3) + ' - ' + MONTHS[(i + 2) % 12].slice(0, 3)
                  : period.period === 'sixMonths' ? 'Hasta ' + name.toLowerCase() : name, value: i + 1,
              })).filter(option => (period.period !== 'quarter' || option.value % 3 === 1) && (period.year < today.year || option.value <= today.month))}
              value={period.month} onSelect={month => selectPeriod(period.period, period.year, month)} />
          </View>}
          {!medium && periodOptions}
        </View>
      </View>
      <View style={styles.toolbar}>
        <View style={{ maxWidth: '100%' }}>
          <WorkflowTabs value={view} onSelect={setView} options={[
            {value:'general',label:'Resumen general',icon:'stats-chart-outline',accessibilityLabel:'Ver estadísticas generales'},
            {value:'origins',label:'Origen de ingresos',icon:'pie-chart-outline'},
            {value:'activity',label:medium ? 'Actividad de la consulta' : 'Actividad',icon:'pulse-outline',accessibilityLabel:'Actividad de la consulta'},
            {value:'network',label:'Red profesional',icon:'people-outline',accessibilityLabel:'Ver estadísticas de la red profesional'},
          ]} />
        </View>
        {view !== 'network' && <View style={[styles.controlGroup, styles.analysisMode, !medium && { width: '100%' }]}>
          <Control label="Período actual" icon="calendar-outline" selected={!compare} onPress={() => setCompare(false)}>Período actual</Control>
          <Control label="Comparar períodos" icon="swap-horizontal-outline" selected={compare} onPress={() => setCompare(true)}>Comparar períodos</Control>
        </View>}
      </View>
      {view==='origins' || view==='activity' ? <OriginActivityPanel key={view} period={period} activity={view==='activity'} summary={visible?.current} previousSummary={visible?.previous} compare={compare} /> : view === 'network' ? <NetworkStatistics dashboard expanded from={from} until={until} chartMonths={visible?.series.map(row => row.key.slice(0, 7))} /> : <>
      {loading && <View accessibilityRole="progressbar" accessibilityLabel="Cargando estadísticas" style={styles.message}><ActivityIndicator color={theme.primary} /><Text style={styles.subtitle}>Preparando tu resumen…</Text></View>}
      {error && <View style={styles.message}><Ionicons name="alert-circle-outline" size={28} color={theme.error} /><Text accessibilityRole="alert" style={styles.subtitle}>{error}</Text><Control label="Reintentar estadísticas" selected onPress={() => { void load(); }}>Reintentar</Control></View>}
      {visible && <>
        <TourTarget id="professional.dashboard.kpis" fill style={{ width: '100%' }}>
          <View style={styles.kpis}>{kpiItems.map(item => {
            const comparison = compare ? billingMetricComparison(visible.current[item.key], visible.previous[item.key]) : '';
            const up = comparison.startsWith('+'), down = comparison.startsWith('−');
            return <View key={item.key} style={[styles.kpi, { width: fourKpis ? '23%' : '47%' }, compactKpis && { paddingHorizontal: 10, minWidth: 158 }]}>
              <View style={[styles.kpiHeading, compactKpis && { gap: 5 }]}>
                <View style={[styles.iconBox, compactKpis && { width: 22, height: 22 }]}>
                  <Ionicons name={item.icon} size={compactKpis ? 16 : 18} color={theme.secondaryDark} />
                </View>
                <Text style={[styles.kpiLabel, !wide && { minHeight: 32 }]}>{item.label}</Text>
              </View>
              <View style={[styles.kpiNumbers, compactKpis && { flexDirection: 'column', alignItems: 'flex-start' }]}>
                <Text style={[styles.kpiValue, compactKpis && { fontSize: 24 }]} adjustsFontSizeToFit numberOfLines={1}>{item.key === 'income' ? money(visible.current.income) : visible.current[item.key].toLocaleString('es-ES')}</Text>
                {compare && <View style={[styles.comparison, { backgroundColor: up ? theme.successBg : down ? theme.errorBg : theme.surfaceMuted }]}>
                  <Text style={{ fontFamily: theme.fontSansMedium, fontSize: 11, color: up ? theme.success : down ? theme.error : theme.textSecondary }}>{up ? '↗ ' : down ? '↘ ' : ''}{comparison}</Text>
                </View>}
              </View>
              <Text style={[styles.caption, { marginTop: 'auto' }, compactKpis && { minHeight: 32 }]}>{item.helper}</Text>
            </View>;
          })}</View>
        </TourTarget>
        <OriginActivityPanel period={period} activity={false} compact summary={visible.current} />
        <View style={styles.mainRow}>
          <View style={{ width: wide ? '45%' : '100%', flexGrow: 1 }}>
            <TourTarget id="professional.dashboard.income-chart" fill style={{ width: '100%', flex: 1 }}><View style={{ flex: 1 }}><Panel title="Ingresos y sesiones" subtitle={period.period === 'month' ? 'Evolución diaria' : 'Evolución mensual'}><StatisticsTimeChart key={`${periodLabel}-income`} data={visible} kind="income" /></Panel></View></TourTarget>
          </View>
          <View style={{ width: wide ? '25%' : medium ? '47%' : '100%', flexGrow: 1 }}><Panel title="Origen de tus pacientes" subtitle="Nuevos en el periodo"><OriginChart data={visible} /></Panel></View>
          <View style={{ width: wide ? '25%' : medium ? '47%' : '100%', flexGrow: 1 }}><Panel title="Actividad de sesiones" subtitle={periodLabel}>
            <View style={{ gap: 20, marginTop: 8 }}>
              <Meter label="Completadas" count={visible.activity.completed} max={Math.max(...Object.values(visible.activity), 1)} color={theme.primary} />
              <Meter label="Pendientes" count={visible.activity.pending} max={Math.max(...Object.values(visible.activity), 1)} color={theme.secondary} />
              <Meter label="Canceladas" count={visible.activity.cancelled} max={Math.max(...Object.values(visible.activity), 1)} color={theme.warning} />
              <Meter label="No asistidas" count={visible.activity.noShow} max={Math.max(...Object.values(visible.activity), 1)} color={theme.error} />
            </View>
            <Text style={[styles.caption, { marginTop: 16 }]}>Las ausencias solo incluyen las registradas expresamente.</Text>
          </Panel></View>
        </View>
        <TourTarget id="professional.dashboard.detail-charts" fill style={{ width: '100%' }}><View><Panel title="Evolución de pacientes" subtitle="Pacientes únicos en cada intervalo"><StatisticsTimeChart key={`${periodLabel}-patients`} data={visible} kind="patients" /></Panel></View></TourTarget>
        <View style={styles.secondaryHeader}><Text accessibilityRole="header" style={styles.panelTitle}>Más sobre tu consulta</Text><Text style={styles.caption}>Valoraciones y ritmo de actividad · {periodLabel}</Text></View>
        <View style={styles.mainRow}>
          <View style={{ width: medium ? '47%' : '100%', flexGrow: 1 }}><Panel title="Valoraciones" subtitle="Reseñas recibidas en HERA durante el periodo">
            {visible.reviews.total === 0 ? <Text style={[styles.subtitle, { paddingVertical: 28 }]}>Sin reseñas en este periodo.</Text> : <View style={styles.reviewContent}>
              <View style={{ gap: 8, alignItems: 'center' }}><Text style={styles.rating}>{visible.reviews.average.toLocaleString('es-ES', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</Text><Text accessibilityLabel="Sobre cinco estrellas" style={{ color: theme.warningAmber }}>★★★★★</Text><Text style={styles.caption}>{visible.reviews.total} {visible.reviews.total === 1 ? 'reseña' : 'reseñas'}</Text></View>
              <View style={{ flex: 1, gap: 10 }}>{visible.reviews.breakdown.map(row => <Meter key={row.stars} label={`${row.stars} estrellas`} count={row.count} max={Math.max(...visible.reviews.breakdown.map(r => r.count), 1)} color={theme.secondary} />)}</View>
            </View>}
            <Button size="small" variant="outline" style={{ alignSelf: 'flex-start' }}
              onPress={() => navigateProfessionalSection(navigation, 'ProfessionalProfile', { initialTab: 'reviews' })}>Ver mis reseñas</Button>
          </Panel></View>
          <View style={{ width: medium ? '47%' : '100%', flexGrow: 1 }}><Panel title="Sesiones por día" subtitle="Completadas · lunes a domingo">
            <View style={{ gap: 10 }}>{visible.weekdays.map(row => <Meter key={row.day} label={['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'][row.day - 1]} count={row.count} max={Math.max(...visible.weekdays.map(d => d.count), 1)} color={theme.secondary} />)}</View>
          </Panel></View>
        </View>
      </>}
      </>}
    </ScrollView>
  </View>;
}

function createStyles(theme: Theme) {
  return StyleSheet.create({
    screen: { flex: 1, backgroundColor: theme.bg }, content: { padding: 24, gap: 16, paddingBottom: 32 },
    header: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 16 },
    title: { fontFamily: theme.fontSansBold, fontSize: 27, letterSpacing: -.6, color: theme.textPrimary },
    subtitle: { fontFamily: theme.fontSans, fontSize: 13, color: theme.textSecondary, lineHeight: 20 },
    filters: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 10, maxWidth: '100%' }, controlGroup: { flexDirection: 'row', alignItems: 'center' },
    segment: { backgroundColor: theme.bgCard, borderWidth: 1, borderColor: theme.borderLight, borderRadius: 9, padding: 1 },
    year: { fontSize: 13, fontFamily: theme.fontSansMedium, color: theme.textPrimary, minWidth: 42, textAlign: 'center' },
    periodLine: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center', minHeight: 22 },
    periodLabel: { fontFamily: theme.fontSansSemiBold, fontSize: 14, color: theme.textPrimary },
    inProgress: { fontFamily: theme.fontSansMedium, fontSize: 12, color: theme.textPrimary, backgroundColor: theme.secondaryMuted,
      paddingHorizontal: 8, paddingVertical: 3, borderRadius: 12, overflow: 'hidden' },
    toolbar: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12 },
    analysisMode: { marginLeft: 'auto', backgroundColor: theme.bgCard, borderWidth: 1, borderColor: theme.border, borderRadius: 24, padding: 2 },
    caption: { fontFamily: theme.fontSans, fontSize: 11, color: theme.textSecondary, lineHeight: 16 },
    kpis: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
    kpi: { flexGrow: 1, backgroundColor: theme.bgCard, borderRadius: 12, borderWidth: 1, borderColor: theme.borderLight, paddingHorizontal: 16, paddingVertical: 12, gap: 6 },
    kpiNumbers: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: 8, rowGap: 4 },
    kpiHeading: { flexDirection: 'row', alignItems: 'center', gap: 9 },
    iconBox: { width: 28, height: 28, borderRadius: 7, backgroundColor: theme.secondaryMuted, alignItems: 'center', justifyContent: 'center' },
    kpiLabel: { flex: 1, lineHeight: 16, fontFamily: theme.fontSansMedium, color: theme.textPrimary, fontSize: 12 },
    kpiValue: { fontFamily: theme.fontSansBold, color: theme.textPrimary, fontSize: 27, letterSpacing: -.6 },
    comparison: { borderRadius: 6, paddingHorizontal: 7, paddingVertical: 4, flexShrink: 1 },
    mainRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'stretch', gap: 16 },
    panel: { flex: 1, backgroundColor: theme.bgCard, borderRadius: 12, borderWidth: 1, borderColor: theme.borderLight, paddingHorizontal: 18, paddingTop: 18, paddingBottom: 14,
      shadowColor: theme.shadowCard, shadowOpacity: .3, shadowRadius: 5, shadowOffset: { width: 0, height: 2 } },
    panelHeader: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'baseline', gap: 6, marginBottom: 16 },
    panelTitle: { color: theme.textPrimary, fontFamily: theme.fontSansBold, fontSize: 14 }, secondaryHeader: { gap: 4, marginTop: 8 },
    reviewContent: { flexDirection: 'row', alignItems: 'center', gap: 28, paddingVertical: 10 },
    rating: { fontSize: 40, fontFamily: theme.fontSansBold, color: theme.textPrimary },
    message: { minHeight: 240, alignItems: 'center', justifyContent: 'center', gap: 14 },
  });
}
export default DashboardScreen;
