import React, { useState } from 'react';
import { View } from 'react-native';
import Svg, { Line, Rect, Text as SvgText } from 'react-native-svg';
import { useTheme } from '../../../contexts/ThemeContext';
import { integerChartAxis, Legend, MONTHS, money } from './StatisticsCharts';

type Series = { label: string; color: string; values: number[] };

export function PeriodBars({ buckets, series, stacked = false, monetary = false }: {
  buckets: string[]; series: Series[]; stacked?: boolean; monetary?: boolean;
}) {
  const { theme } = useTheme();
  const [width, setWidth] = useState(400);
  const values = buckets.map((_, i) => series.map(row => row.values[i]));
  const axis = integerChartAxis(stacked ? values.map(row => row.reduce((sum, n) => sum + n, 0)) : values.flat());
  const y = (n: number) => 144 - (n - axis.min) * 128 / (axis.max - axis.min);
  const left = monetary ? 66 : 38;
  const step = Math.max(1, (width - left - 6) / Math.max(1, buckets.length));
  const bar = Math.min(42, step * 0.8 / (stacked ? 1 : series.length));
  const format = (key: string) => key.length === 10 ? key.slice(-2) : MONTHS[Number(key.slice(5)) - 1].slice(0, 3);
  const description = buckets.map((key, index) => format(key) + ' · ' + series.map(s =>
    s.label + ' ' + (monetary ? money(s.values[index]) : s.values[index])).join(', ')).join('. ');
  return <View style={{flexGrow: 1, justifyContent: 'center', gap: 8}} onLayout={e => setWidth(Math.max(100, e.nativeEvent.layout.width))}>
    <Legend items={series.map((row,i) => ({label:series.some((other,j) => i !== j && row.label === other.label) ? row.label + ' (' + (i + 1) + ')' : row.label, color:row.color, shape:'bar'}))} />
    <Svg width="100%" height={174} viewBox={`0 0 ${width} 174`} accessibilityRole="image" accessibilityLabel={description}>
      {axis.ticks.map(tick => <React.Fragment key={tick}>
        <Line x1={left} x2={width - 4} y1={y(tick)} y2={y(tick)} stroke={tick ? theme.borderLight : theme.borderStrong} />
        <SvgText x={left - 6} y={y(tick) + 4} textAnchor="end" fontSize={10} fill={theme.textSecondary}>
          {tick.toLocaleString('es-ES')}{monetary ? ' €' : ''}
        </SvgText>
      </React.Fragment>)}
      {buckets.map((key, index) => {
        const center = left + (index + 0.5) * step;
        return <React.Fragment key={key}>
          {series.map((row, i) => {
            const start = stacked ? values[index].slice(0, i).reduce((sum, n) => sum + n, 0) : 0;
            const end = start + row.values[index];
            const x = center + bar * (stacked ? -0.5 : i - series.length / 2);
            return <Rect key={i} x={x} y={Math.min(y(start), y(end))} width={bar * 0.93}
              height={Math.abs(y(end) - y(start))} fill={row.color} rx={stacked ? 0 : 2} />;
          })}
          {index % Math.ceil(32 / step) === 0 && <SvgText x={center} y={164} textAnchor="middle" fontSize={11} fill={theme.textSecondary}>{format(key)}</SvgText>}
        </React.Fragment>;
      })}
    </Svg>
  </View>;
}
