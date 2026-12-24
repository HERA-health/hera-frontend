import { PeriodBars } from './PeriodBars';
import { billingMetricComparison } from '../../../screens/professional/utils/billingMetricComparison';
import type { AppNavigationProp } from '../../../constants/types';
import { useNavigation } from '@react-navigation/native';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import Svg, { Line, Path, Circle, Text as SvgText } from 'react-native-svg';
import { useTheme } from '../../../contexts/ThemeContext';
import {
  getOriginBreakdown,
  type OriginBreakdown,
  type StatisticsPeriod,
  type StatisticsData,
} from '../../../services/statisticsService';
import { ReferralCard, ReferralText } from '../../../screens/referrals/ReferralElements';
import {
  WorkflowButton,
  WorkflowColumns,
  WorkflowHeading,
  WorkflowHint,
  workflow,
} from '../../../screens/referrals/WorkflowUI';
import { DistributionChart, integerChartAxis, Legend, Meter, money } from './StatisticsCharts';

type Origin = OriginBreakdown['rows'][number]['origin'];
const labels: Record<Origin, string> = {
  own: 'Pacientes propios',
  directory: 'Directorio HERA',
  referrals: 'Red profesional',
  other: 'Sin determinar',
};

function OriginTrend({ data, activity }: { data: OriginBreakdown; activity: boolean }) {
  const { theme } = useTheme();
  const [width, setWidth] = useState(440);
  const colors = {
    own: theme.secondaryDark,
    directory: theme.primary,
    referrals: theme.agendaProvenance.referral.border,
    other: theme.textMuted,
  };
  const series = (Object.keys(labels) as Origin[])
    .filter((origin) => origin !== 'other' || data.rows.some((row) => row.origin === 'other'))
    .map((origin) => ({
      label: labels[origin],
      color: colors[origin],
      values: data.buckets.map((key) => {
        const row = data.rows.find((item) => item.bucket === key && item.origin === origin);
        return activity ? (row?.sessions ?? 0) : (row?.income ?? 0);
      }),
    }));
  const axis = integerChartAxis(series.flatMap((line) => line.values));
  const x = (index: number) =>
    data.buckets.length <= 1 ? (width + 42) / 2 : 55 + ((width - 76) * index) / (data.buckets.length - 1);
  const y = (value: number) => 140 - ((value - axis.min) / (axis.max - axis.min)) * 112;
  const interval = Math.max(1, Math.ceil(data.buckets.length / (width > 460 ? 7 : 4)));
  return (
    <View style={{ flexGrow: 1, justifyContent: 'center', gap: 10 }} onLayout={(e) => setWidth(Math.max(100, e.nativeEvent.layout.width))}>
      <Legend items={series.map((line) => ({ ...line, shape: 'line' }))} />
      <Svg
        width="100%"
        height={170}
        viewBox={'0 0 ' + width + ' 170'}
        accessibilityRole="image"
        accessibilityLabel={
          activity
            ? 'Sesiones realizadas por origen a lo largo del periodo'
            : 'Importes cobrados por origen a lo largo del periodo'
        }
      >
        {axis.ticks.map((value) => (
          <React.Fragment key={value}>
            <Line x1={52} x2={width - 14} y1={y(value)} y2={y(value)} stroke={theme.borderLight} />
            <SvgText x={46} y={y(value) + 4} textAnchor="end" fontSize={10} fill={theme.textSecondary}>
              {value.toLocaleString('es-ES')}
              {activity ? '' : ' €'}
            </SvgText>
          </React.Fragment>
        ))}
        {series.map((s) => (
          <React.Fragment key={s.label}>
            <Path
              d={s.values.map((v, i) => (i ? 'L' : 'M') + x(i) + ' ' + y(v)).join(' ')}
              stroke={s.color}
              strokeWidth={2}
              fill="none"
            />
            {s.values.map((v, i) => (
              <Circle key={i} cx={x(i)} cy={y(v)} r={2.5} fill={s.color} />
            ))}
          </React.Fragment>
        ))}
        {data.buckets.map(
          (key, i) =>
            i % interval === 0 && (
              <SvgText
                key={key}
                x={x(i)}
                y={162}
                textAnchor="middle"
                fill={theme.textSecondary}
                fontSize={11}
              >
                {key.length === 10
                  ? key.slice(-2)
                  : new Intl.DateTimeFormat('es-ES', { month: 'short', timeZone: 'UTC' }).format(
                      new Date(key + '-15T12:00Z'),
                    )}
              </SvgText>
            ),
        )}
      </Svg>
    </View>
  );
}

export function OriginActivityPanel({
  period,
  activity,
  summary,
  previousSummary,
  compare = false,
  compact = false,
}: {
  period: StatisticsPeriod;
  activity: boolean;
  summary?: StatisticsData['current'];
  previousSummary?: StatisticsData['previous'];
  compare?: boolean;
  compact?: boolean;
}) {
  const { theme } = useTheme();
  const navigation = useNavigation<AppNavigationProp>();
  const [data, setData] = useState<OriginBreakdown>(),
    [failure, setFailure] = useState(false),
    [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let current = true;
    setFailure(false);
    setData(undefined);
    void getOriginBreakdown(period, activity)
      .then((value) => {
        if (current) setData(value);
      })
      .catch(() => {
        if (current) setFailure(true);
      });
    return () => {
      current = false;
    };
  }, [period, attempt, activity]);
  if (failure)
    return (
      <ReferralCard>
        <ReferralText error>No se pudo cargar el desglose por origen.</ReferralText>
        <WorkflowButton onPress={() => setAttempt((a) => a + 1)}>Reintentar</WorkflowButton>
      </ReferralCard>
    );
  if (!data) return <ActivityIndicator accessibilityLabel="Cargando actividad por origen" />;
  const current = data.rows.filter((row) => row.bucket === 'current');
  const colors = {
    own: theme.secondaryDark,
    directory: theme.primary,
    referrals: theme.agendaProvenance.referral.border,
    other: theme.textMuted,
  };
  const groups = (Object.keys(labels) as Origin[])
    .filter((origin) => origin !== 'other' || data.rows.some((row) => row.origin === origin))
    .map((origin) => {
      const row = current.find((r) => r.origin === origin);
      return {
        origin,
        label: labels[origin],
        color: colors[origin],
        income: row?.income ?? 0,
        sessions: row?.sessions ?? 0,
        patients: row?.patients ?? 0,
      };
    });
  const sum = (field: 'income' | 'sessions' | 'patients') =>
    groups.reduce((total, row) => total + row[field], 0);
  const before = data.rows.filter(row => row.bucket === 'previous');
  const previous = before.reduce((n, row) => n + (activity ? row.sessions : row.income), 0);
  const metric = (label: string, value: number, prior: number | undefined, color: string, monetary = false) => {
    const change = compare && prior !== undefined ? billingMetricComparison(value, prior) : '';
    return <ReferralCard key={label} style={{flexGrow: 1, flexBasis: 144, minWidth: 0, padding: 14, gap: 6}}>
      <Text style={{fontFamily:theme.fontSansMedium, fontSize:13, color:theme.textPrimary}}>{label}</Text>
      <View style={workflow.actions}>
        <Text style={{fontFamily:theme.fontSansBold, fontSize:21, color}}>{monetary ? money(value) : value}</Text>
        {!!change && <Text style={{fontFamily:theme.fontSansMedium, fontSize:11,
          color:change.startsWith('−') ? theme.error : change.startsWith('+') ? theme.success : theme.textSecondary}}>{change}</Text>}
      </View>
    </ReferralCard>;
  };
  const amount = activity ? 'patients' : 'income';
  const total = sum(amount);
  const modalities = [
    { key: 'online', label: 'Videollamada' },
    { key: 'inPerson', label: 'Presencial' },
    { key: 'phone', label: 'Telefónica' },
  ] as const;
  const modalityMeters = (
    <View style={{ flexGrow: 1, justifyContent: 'space-evenly', gap: 16 }}>
      {modalities.map((m) => (
        <Meter
          key={m.key}
          label={m.label}
          count={current.reduce((n, r) => n + r[m.key], 0)}
          max={sum('sessions')}
          color={theme.secondaryDark}
        />
      ))}
    </View>
  );
  const sessions = <ReferralCard style={workflow.panel}>
    <WorkflowHeading title="Sesiones por origen" />
    <PeriodBars stacked buckets={data.buckets} series={groups.map(g => ({
      label: g.label, color: g.color,
      values: data.buckets.map(key => data.rows.find(r => r.origin === g.origin && r.bucket === key)?.sessions ?? 0),
    }))} />
  </ReferralCard>;
  const distribution = <DistributionChart
    items={groups.map(g => ({ ...g, count: g[amount] }))}
    total={total} monetary={!activity} unit={activity ? 'pacientes' : 'cobros netos'} detail="del periodo"
    empty={activity ? 'Sin pacientes atendidos en el periodo.' : 'Saldo de cobros del periodo igual a cero.'}
  />;
  if (compact)
    return (
      <>
      <WorkflowColumns gap={16} primaryWeight={1.6}>
        <ReferralCard style={workflow.panel}>
          <WorkflowHeading title="Evolución de ingresos por origen" />
          <OriginTrend data={data} activity={false} />
        </ReferralCard>
        <ReferralCard style={workflow.panel}>
          <WorkflowHeading title="Ingresos por origen" />
          {distribution}
        </ReferralCard>
      </WorkflowColumns>
      <WorkflowColumns gap={16} primaryWeight={1.3}>
        {sessions}
        {summary && <ReferralCard style={workflow.panel}>
          <WorkflowHeading title="Pacientes nuevos y recurrentes" />
          <DistributionChart total={summary.attendedPatients} items={[
            {label:'Nuevos', count:summary.newPatients, color:theme.primary},
            {label:'Recurrentes', count:summary.attendedPatients - summary.newPatients, color:theme.agendaProvenance.referral.border},
          ]} unit="pacientes" detail="atendidos" empty="Sin pacientes atendidos en el periodo." />
        </ReferralCard>}
        <ReferralCard style={workflow.panel}>
          <WorkflowHeading title="Actividad por tipo de sesión" />
          {modalityMeters}
        </ReferralCard>
      </WorkflowColumns>
      </>
    );
  return (
    <View style={{ gap: 16 }}>
      <WorkflowHeading
        title={activity ? 'Actividad de la consulta' : 'Origen de ingresos'}
        subtitle={
          activity
            ? 'Pacientes atendidos y sesiones completadas en el periodo elegido.'
            : 'Cobros de pacientes y devoluciones del periodo, agrupados por procedencia.'
        }
      />
      <View style={[workflow.actions, {alignItems: 'stretch'}]}>
        {metric(activity ? 'Sesiones realizadas' : 'Total cobrado', activity ? sum('sessions') : total, previous, theme.textPrimary, !activity)}
        {activity ? summary && <>
          {metric('Pacientes atendidos', summary.attendedPatients, previousSummary?.attendedPatients, theme.secondaryDark)}
          {metric('Ingresos cobrados', summary.income, previousSummary?.income, theme.secondaryDark, true)}
          {metric('Pacientes nuevos', summary.newPatients, previousSummary?.newPatients, theme.secondaryDark)}
          {metric('Pacientes recurrentes', summary.attendedPatients - summary.newPatients, previousSummary && previousSummary.attendedPatients - previousSummary.newPatients, theme.secondaryDark)}
        </> : groups.map(g => metric(g.label, g.income, before.find(r => r.origin === g.origin)?.income ?? 0, g.color, true))}
      </View>
      <WorkflowColumns gap={16} primaryWeight={1.6}>
        <ReferralCard style={workflow.panel}>
          <WorkflowHeading
            title={activity ? 'Evolución de la actividad' : 'Evolución de ingresos por origen'}
          />
          <OriginTrend data={data} activity={activity} />
        </ReferralCard>
        <ReferralCard style={workflow.panel}>
          <WorkflowHeading title={activity ? 'Pacientes por origen' : 'Distribución de ingresos'} />
          {distribution}
        </ReferralCard>
      </WorkflowColumns>
      <WorkflowColumns gap={16} primaryWeight={1.25}>
        {!activity && sessions}
        {!activity && <ReferralCard style={workflow.panel}>
          <WorkflowHeading title="Pacientes por origen" />
          <DistributionChart items={groups.map(g => ({...g, count: g.patients}))} total={sum('patients')}
            unit="pacientes" detail="atendidos" empty="Sin pacientes atendidos en el periodo." />
        </ReferralCard>}
        <ReferralCard style={workflow.panel}>
          <WorkflowHeading title="Detalle por origen" />
          <View style={{flexDirection:'row', gap:4, alignItems:'center'}}>
            {['Origen','Pacientes','Sesiones','Cobros'].map((col,i) => <Text key={col} style={{
              flex:i === 0 ? 1.5 : 1, textAlign:i === 0 ? 'left' : 'right', fontSize:12,
              fontFamily:theme.fontSansMedium, color:theme.textSecondary,
            }}>{col}</Text>)}
          </View>
          {groups.map((g) => (
            <View
              key={g.origin}
              style={{flexDirection:'row',alignItems:'center',gap:4,borderTopWidth:1,borderColor:theme.borderLight,paddingTop:10}}
            >
              {[g.label,g.patients,g.sessions,money(g.income)].map((value,i) => <Text key={i} style={{
                fontFamily:i === 0 ? theme.fontSansSemiBold : theme.fontSansMedium, color:i === 0 ? g.color : theme.textPrimary,
                flex:i === 0 ? 1.5 : 1, fontSize:13, textAlign:i === 0 ? 'left' : 'right',
              }}>{value}</Text>)}
            </View>
          ))}
        </ReferralCard>
        {activity && <ReferralCard style={workflow.panel}>
          <WorkflowHeading title="Actividad por tipo de sesión" />
          {modalityMeters}
        </ReferralCard>}
      </WorkflowColumns>
      {activity && (
        <ReferralCard>
          <WorkflowHeading
            title="Pacientes recientes"
            subtitle="Las últimas atenciones del periodo seleccionado."
          />
          {data.recent?.length ? (
            data.recent.map((p) => (
              <View
                key={p.clientId}
                style={[
                  workflow.footer,
                  { paddingTop: 8, borderTopWidth: 1, borderColor: theme.borderLight },
                ]}
              >
                <View style={{ flex: 1, minWidth: 160 }}>
                  <ReferralText>{p.name}</ReferralText>
                  <WorkflowHint>{labels[p.origin]}</WorkflowHint>
                </View>
                <WorkflowHint>
                  {new Date(p.lastVisit).toLocaleDateString('es-ES', { timeZone: 'Europe/Madrid' })} ·{' '}
                  {p.sessions} {p.sessions === 1 ? 'sesión' : 'sesiones'}
                </WorkflowHint>
                <WorkflowButton
                  size="small"
                  variant="outline"
                  onPress={() => navigation.navigate('ClientProfile', { clientId: p.clientId })}
                >
                  Ver ficha
                </WorkflowButton>
              </View>
            ))
          ) : (
            <WorkflowHint>Sin pacientes atendidos en el periodo.</WorkflowHint>
          )}
        </ReferralCard>
      )}
    </View>
  );
}
