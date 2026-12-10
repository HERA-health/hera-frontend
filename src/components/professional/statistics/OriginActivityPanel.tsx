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
  WorkflowMetric,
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
    referrals: theme.warning,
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
    <View style={{ gap: 10 }} onLayout={(e) => setWidth(Math.max(100, e.nativeEvent.layout.width))}>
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
  compact = false,
}: {
  period: StatisticsPeriod;
  activity: boolean;
  summary?: StatisticsData['current'];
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
    referrals: theme.warning,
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
  const previous = data.rows
    .filter((row) => row.bucket === 'previous')
    .reduce((n, row) => n + (activity ? row.sessions : row.income), 0);
  const amount = activity ? 'patients' : 'income';
  const total = sum(amount);
  const modalities = [
    { key: 'online', label: 'Videollamada' },
    { key: 'inPerson', label: 'Presencial' },
    { key: 'phone', label: 'Telefónica' },
  ] as const;
  const modalityMeters = modalities.map((m) => (
    <Meter
      key={m.key}
      label={m.label}
      count={current.reduce((n, r) => n + r[m.key], 0)}
      max={sum('sessions')}
      color={theme.secondaryDark}
    />
  ));
  if (compact)
    return (
      <WorkflowColumns primaryWeight={1.6}>
        <ReferralCard>
          <WorkflowHeading title="Evolución de ingresos por origen" />
          <OriginTrend data={data} activity={false} />
        </ReferralCard>
        <ReferralCard>
          <WorkflowHeading title="Actividad por tipo de sesión" />
          {modalityMeters}
        </ReferralCard>
      </WorkflowColumns>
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
      <View style={workflow.inline}>
        <WorkflowMetric
          label={activity ? 'Sesiones realizadas' : 'Total cobrado'}
          value={activity ? sum('sessions') : money(total)}
          icon="stats-chart-outline"
        />
        {activity && summary ? (
          <>
            <WorkflowMetric
              label="Pacientes atendidos"
              value={summary.attendedPatients}
              icon="people-outline"
            />
            <WorkflowMetric label="Ingresos cobrados" value={money(summary.income)} icon="wallet-outline" />
            <WorkflowMetric label="Pacientes nuevos" value={summary.newPatients} icon="person-add-outline" />
            <WorkflowMetric label="Pacientes activos" value={summary.activePatients} icon="pulse-outline" />
          </>
        ) : (
          groups.map((g) => (
            <WorkflowMetric key={g.origin} label={g.label} value={money(g.income)} icon="people-outline" />
          ))
        )}
      </View>
      <WorkflowHint>
        Periodo anterior · {activity ? previous + ' sesiones' : money(previous) + ' cobrados'}
      </WorkflowHint>
      <WorkflowColumns primaryWeight={1.6}>
        <ReferralCard>
          <WorkflowHeading
            title={activity ? 'Evolución de la actividad' : 'Evolución de ingresos por origen'}
          />
          <OriginTrend data={data} activity={activity} />
        </ReferralCard>
        <ReferralCard>
          <WorkflowHeading title={activity ? 'Pacientes por origen' : 'Distribución de ingresos'} />
          <DistributionChart
            items={groups.map((g) => ({ ...g, count: g[amount] }))}
            total={total}
            monetary={!activity}
            unit={activity ? 'pacientes' : 'cobros netos'}
            detail="del periodo"
            empty={
              activity
                ? 'Sin pacientes atendidos en el periodo.'
                : 'Saldo de cobros del periodo igual a cero.'
            }
          />
        </ReferralCard>
      </WorkflowColumns>
      <WorkflowColumns primaryWeight={1.45}>
        <ReferralCard>
          <WorkflowHeading title="Detalle por origen" />
          <View style={workflow.footer}>
            <WorkflowHint>Procedencia</WorkflowHint>
            <WorkflowHint>Pacientes · Sesiones · Cobros</WorkflowHint>
          </View>
          {groups.map((g) => (
            <View
              key={g.origin}
              style={[workflow.footer, { borderTopWidth: 1, borderColor: theme.borderLight, paddingTop: 8 }]}
            >
              <Text style={{ fontFamily: theme.fontSansSemiBold, color: theme.textPrimary }}>{g.label}</Text>
              <WorkflowHint>
                {g.patients} · {g.sessions} · {money(g.income)}
              </WorkflowHint>
            </View>
          ))}
        </ReferralCard>
        <ReferralCard>
          <WorkflowHeading title={activity ? 'Actividad por tipo de sesión' : 'Sesiones por origen'} />
          {activity
            ? modalityMeters
            : groups.map((g) => (
                <Meter
                  key={g.origin}
                  label={g.label}
                  count={g.sessions}
                  max={sum('sessions')}
                  color={g.color}
                />
              ))}
        </ReferralCard>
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
