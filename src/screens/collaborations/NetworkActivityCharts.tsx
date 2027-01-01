import React, { useState } from 'react';
import { formatMadridDateKey } from '../../utils/madridTime';
import { View } from 'react-native';
import Svg, { Circle, Line, Path, Text as SvgText } from 'react-native-svg';
import { integerChartAxis, Legend } from '../../components/professional/statistics/StatisticsCharts';
import { useTheme } from '../../contexts/ThemeContext';
import type { NetworkMetricRow } from '../../services/collaborationService';
import { money, ReferralText } from '../referrals/ReferralElements';

export function CommissionTrend({
  months,
  activity = false,
}: {
  months: NetworkMetricRow[];
  activity?: boolean;
}) {
  const points = months.flatMap((m) =>
    m.month && (activity || (m.generatedCents!==null && m.settledCents!==null))
      ? [
          {
            month: m.month,
            first: activity ? m.patients : (m.generatedCents ?? 0) / 100,
            second: activity ? m.sessions : (m.settledCents ?? 0) / 100,
          },
        ]
      : [],
  );
  return (
    <MonthlyTrend
      points={points}
      labels={activity ? ['Pacientes derivados', 'Sesiones realizadas'] : ['Generada', 'Liquidada']}
      monetary={!activity}
      description={
        activity
          ? 'Evolución de pacientes derivados y sesiones'
          : 'Evolución de la comisión generada y liquidada en euros'
      }
    />
  );
}
export function MonthlyTrend({
  points: input,
  secondColor,
  labels,
  monetary,
  description,
}: {
  points: { month: string; first: number; second: number }[];
  labels: [string, string];
  monetary: boolean;
  description: string;
  secondColor?: string;
}) {
  const { theme } = useTheme();
  const [width, setWidth] = useState(360);
  const points = [...input].sort((a, b) => a.month.localeCompare(b.month));
  if (!points.length) return <ReferralText>Sin actividad mensual.</ReferralText>;
  const dateIndex = (key: string) => Number(key.slice(0, 4)) * 12 + Number(key.slice(5, 7));
  const first = dateIndex(points[0].month);
  const span = dateIndex(points[points.length - 1].month) - first;
  const series = [
    { key: 'first', label: labels[0], color: theme.primary },
    { key: 'second', label: labels[1], color: secondColor ?? theme.warning },
  ] as const;
  const axis = integerChartAxis(points.flatMap((p) => [p.first, p.second]));
  const left = 57,
    right = Math.max(left + 1, width - 34);
  const x = (month: string) =>
    span ? left + ((right - left) * (dateIndex(month) - first)) / span : (left + right) / 2;
  const tickStep = Math.max(1, Math.ceil(points.length / (width > 430 ? 5 : 3)));
  const y = (value: number) => 126 - (108 * (value - axis.min)) / (axis.max - axis.min);
  return (
    <View onLayout={(e) => setWidth(Math.max(1, e.nativeEvent.layout.width))} style={{ gap: 6 }}>
      <Legend items={series.map((s) => ({ label: s.label, color: s.color, shape: 'line' }))} />
      <Svg
        width="100%"
        height={154}
        viewBox={`0 0 ${width} 154`}
        accessibilityRole="image"
        accessibilityLabel={description}
      >
        {axis.ticks.map((value) => (
          <React.Fragment key={value}>
            <Line
              x1={left}
              x2={right}
              y1={y(value)}
              y2={y(value)}
              stroke={value ? theme.borderLight : theme.borderStrong}
              strokeDasharray={value ? '3 4' : undefined}
            />
            <SvgText x={47} y={y(value) + 4} textAnchor="end" fontSize={10} fill={theme.textSecondary}>
              {value.toLocaleString('es-ES')}
              {monetary ? ' €' : ''}
            </SvgText>
          </React.Fragment>
        ))}
        {series.map((s) => (
          <React.Fragment key={s.key}>
            <Path
              d={points.map((m, i) => (i ? 'L' : 'M') + x(m.month) + ' ' + y(m[s.key])).join(' ')}
              stroke={s.color}
              strokeWidth={2.5}
              fill="none"
            />
            {points.map((m) => (
              <Circle
                key={m.month}
                cx={x(m.month)}
                cy={y(m[s.key])}
                r={s.key === 'first' ? 4 : 2.7}
                fill={s.color}
              />
            ))}
          </React.Fragment>
        ))}
        {points
          .filter(
            (_, i) =>
              i === points.length - 1 ||
              (i % tickStep === 0 && (i === 0 || points.length - 1 - i >= tickStep)),
          )
          .map((m) => (
            <SvgText
              key={m.month}
              x={x(m.month)}
              y={146}
              textAnchor="middle"
              fontSize={11}
              fill={theme.textSecondary}
            >
              {formatMadridDateKey(m.month + '-01', { month: 'short', year: '2-digit' })}
            </SvgText>
          ))}
      </Svg>
    </View>
  );
}

export function CommissionSplit({ origin, recipient }: { origin: number; recipient: number | null }) {
  const { theme } = useTheme();
  if (recipient === null)
    return (
      <ReferralText>El desglose histórico por atención no está disponible para este filtro.</ReferralText>
    );
  const total = origin + recipient;
  const circumference = 2 * Math.PI * 43;
  const comparable = origin >= 0 && recipient >= 0 && total > 0;
  return (
    <View style={{ gap: 8, alignItems: 'center' }}>
      {comparable && (
        <Svg
          width={155}
          height={155}
          viewBox="0 0 124 124"
          accessibilityRole="image"
          accessibilityLabel={'Reparto total ' + money(total)}
        >
          <Circle cx={62} cy={62} r={43} fill="none" stroke={theme.secondaryDark} strokeWidth={14} />
          {origin > 0 && (
            <Circle
              cx={62}
              cy={62}
              r={43}
              fill="none"
              stroke={theme.primary}
              strokeWidth={14}
              strokeDasharray={[(circumference * origin) / total, circumference]}
              transform="rotate(-90 62 62)"
            />
          )}
          <SvgText
            x={62}
            y={67}
            textAnchor="middle"
            fontSize={total >= 1000000 ? 11 : 15}
            fill={theme.textPrimary}
          >
            {money(total)}
          </SvgText>
        </Svg>
      )}
      <Legend
        items={[
          { label: 'Profesional que deriva · ' + money(origin), color: theme.primary },
          { label: 'Profesional que atiende · ' + money(recipient), color: theme.secondaryDark },
        ]}
      />
      {!comparable && (
        <ReferralText>
          {origin < 0 || recipient < 0
            ? 'Este periodo incluye ajustes negativos.'
            : 'Sin importes devengados.'}
        </ReferralText>
      )}
    </View>
  );
}
