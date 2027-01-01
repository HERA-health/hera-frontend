import { ParticipantName } from './ProfessionalIdentity';
import { openPrivateDocument } from '../../utils/openPrivateDocument';
import { useNavigation } from '@react-navigation/native';
import type { AppNavigationProp } from '../../constants/types';
import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { getNetworkMetrics, type NetworkMetrics } from '../../services/collaborationService';
import { ReferralCard as Card, ReferralText as Text, money, styles } from '../referrals/ReferralElements';
import { CommissionSplit, CommissionTrend, MonthlyTrend } from './NetworkActivityCharts';
import { PeriodBars } from '../../components/professional/statistics/PeriodBars';
import { DistributionChart, Legend } from '../../components/professional/statistics/StatisticsCharts';
import { useTheme } from '../../contexts/ThemeContext';
import {
  WorkflowTabs,
  WorkflowButton as Button,
  WorkflowCaseButton,
  WorkflowSelect,
  WorkflowColumns,
  WorkflowDate,
  workflow,
  WorkflowMetric,
  WorkflowHeading,
  WorkflowHint,
} from '../referrals/WorkflowUI';

interface Props {
  dashboard?: boolean;
  chartMonths?: string[];
  accounting?: boolean;
  periodId?: string;
  collaboratorId?: string;
  agreementId?: string;
  referralId?: string;
  from?: string;
  until?: string;
  expanded?: boolean;
  embedded?: boolean;
  onBillingMonth?: (month: string, partnerId?: string) => void;
}
function CaseLink({ id }: { id: string }) {
  const navigation = useNavigation<AppNavigationProp>();
  return <WorkflowCaseButton onPress={() => navigation.navigate('Referrals', { id })} />;
}

function NetworkOverview({
  data,
  chartMonths,
  selectPartner,
}: {
  data: NetworkMetrics;
  chartMonths?: string[];
  selectPartner: (id: string) => void;
}) {
  const { theme } = useTheme();
  const received = data.totals.find((r) => r.role === 'RECIPIENT')?.recipientCents;
  const sent = data.totals.find((r) => r.role === 'ORIGIN')?.generatedCents ?? 0;
  const [measure, setMeasure] = useState<'income' | 'sessions' | 'patients'>('income');
  const monetary = measure === 'income';
  const dates = [...new Set([...(chartMonths ?? []), ...data.months.flatMap(m => m.month ? [m.month] : [])])].sort();
  const amount = (row: NetworkMetrics['months'][number]) => measure === 'income'
    ? (row.role === 'ORIGIN' ? (row.generatedCents ?? 0) : (row.recipientCents ?? 0)) / 100
    : row[measure];
  const points = dates.map(month => {
    const rows = data.months.filter(m => m.month === month);
    const received = rows.find(m => m.role === 'RECIPIENT');
    const sent = rows.find(m => m.role === 'ORIGIN');
    return { month, first: received ? amount(received) : 0, second: sent ? amount(sent) : 0 };
  });
  const unknown =
    received === null || data.months.some((m) => m.role === 'RECIPIENT' && m.recipientCents === null);
  const rows = data.byPartner ?? [];
  const colors = [theme.primary, theme.agendaProvenance.referral.border, theme.agendaProvenance.own.border, theme.warning];
  const comparison = data.partners.flatMap(partner => {
    const matching = data.partnerMonths?.filter(row => row.partnerId === partner.id) ?? [];
    if (!matching.length) return [];
    const values = dates.map(month => matching.filter(row => row.month === month).reduce((sum, row) => sum + amount(row), 0));
    const total = rows.filter(r => r.partnerId === partner.id).reduce((sum, row) => sum + amount(row), 0);
    return [{
      label: partner.name, values, total,
    }];
  }).sort((a,b) => b.total - a.total);
  const measures = [
    {value:'income',label:'Ingresos'}, {value:'patients',label:'Pacientes'}, {value:'sessions',label:'Sesiones'},
  ] as const;
  const label = measures.find(m => m.value === measure)?.label ?? '';

  return (
    <>
      <WorkflowColumns gap={16} primaryWeight={1.5}>
        <Card style={workflow.panel}>
          <WorkflowHeading title="Evolución de la red profesional" />
          <WorkflowTabs value={measure} options={measures} onSelect={setMeasure} />
          {monetary && unknown ? (
            <WorkflowHint>Parte de los importes históricos por atención está sin desglosar.</WorkflowHint>
          ) : (
            <MonthlyTrend
              points={points}
              labels={['Por pacientes recibidos', 'Por derivaciones enviadas']}
              secondColor={theme.agendaProvenance.referral.border}
              monetary={monetary}
              description={label + ' de la red por atención y por derivación'}
            />
          )}
        </Card>
        <Card style={workflow.panel}>
          <WorkflowHeading title="Distribución de ingresos de la red" />
          {received === null ? (
            <WorkflowHint>El reparto histórico por atención no está disponible.</WorkflowHint>
          ) : (
            <DistributionChart
              monetary
              total={(sent + (received ?? 0)) / 100}
              items={[
                { label: 'Por atención', count: (received ?? 0) / 100, color: theme.primary },
                { label: 'Por derivación', count: sent / 100, color: theme.agendaProvenance.referral.border },
              ]}
              unit="ingresos"
              detail="de la red"
              empty="Sin ingresos de la red en el periodo."
            />
          )}
        </Card>
      </WorkflowColumns>
      {rows.length > 0 && (
        <WorkflowColumns gap={16} primaryWeight={1.16}>
        <Card style={workflow.panel}>
          <WorkflowHeading title="Rendimiento por colaborador" />
          {rows.map((r) => (
            <View
              key={r.role + '-' + r.partnerId}
              style={[workflow.footer, { paddingTop: 8, borderTopWidth: 1, borderColor: theme.borderLight }]}
            >
              <View style={{ flex: 1, minWidth: 160 }}>
                <Text><ParticipantName>{data.partners.find((p) => p.id === r.partnerId)?.name ?? 'Colaborador'}</ParticipantName></Text>
                <WorkflowHint>
                  {r.role === 'ORIGIN' ? 'Derivaciones enviadas' : 'Derivaciones recibidas'}
                </WorkflowHint>
              </View>
              <View style={{ minWidth: 158 }}>
                <WorkflowHint>
                  {r.patients} {r.patients === 1 ? 'paciente' : 'pacientes'} · {r.sessions} {r.sessions === 1 ? 'sesión' : 'sesiones'}
                </WorkflowHint>
              </View>
              <View style={{ minWidth: 84, alignItems: 'flex-end' }}>
                <Text>
                  {r.role === 'ORIGIN'
                    ? r.generatedCents==null?'—':money(r.generatedCents)
                    : r.recipientCents === null
                      ? '—'
                      : money(r.recipientCents)}
                </Text>
              </View>
              {r.partnerId && (
                <Button size="small" variant="outline" onPress={() => selectPartner(r.partnerId!)}>
                  Filtrar
                </Button>
              )}
            </View>
          ))}
        </Card>
        {comparison.length > 0 && <Card style={workflow.panel}>
          <WorkflowHeading title="Comparativa de colaboradores" subtitle={label + (comparison.length > colors.length ? ' · Primeros cuatro del período' : ' por mes')} />
          {monetary && unknown ? <WorkflowHint>Hay importes sin desglosar. Selecciona pacientes o sesiones.</WorkflowHint> :
            <PeriodBars buckets={dates} monetary={monetary}
              series={comparison.slice(0, colors.length).map((s, i) => ({...s, color:colors[i]}))} />}
        </Card>}
        </WorkflowColumns>
      )}
    </>
  );
}

export function NetworkStatistics({
  dashboard = false,
  chartMonths,
  accounting = false,
  periodId,
  collaboratorId,
  agreementId,
  referralId,
  from,
  until,
  expanded = false,
  embedded = false,
  onBillingMonth,
}: Props) {
  const { theme } = useTheme();

  const [exportError, setExportError] = useState('');
  const [role, setRole] = useState<'ALL' | 'ORIGIN' | 'RECIPIENT'>('ALL');
  const [opened, setOpen] = useState(false);
  const open = embedded || expanded || opened;
  const [partner, setPartner] = useState('');
  const [state, setState] = useState('');
  const [settlement, setSettlement] = useState('');
  const [selectedPeriod, setSelectedPeriod] = useState('');
  const [data, setData] = useState<NetworkMetrics>();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!open) return;
    let active = true;
    setLoading(true);
    setError('');
    void getNetworkMetrics({
      comparePartners: dashboard && from && until ? '1' : undefined,
      detail: dashboard || collaboratorId || agreementId ? '1' : undefined,
      collaboratorId: collaboratorId || partner || undefined,
      agreementId,
      periodBasis: accounting ? 'SETTLEMENT' : undefined,
      periodId,
      referralId,
      from: from || selectedPeriod || undefined,
      until: until || selectedPeriod || undefined,
      caseStatus: state || undefined,
      settlement: settlement || undefined,
    })
      .then((result) => {
        if (active) setData(result);
      })
      .catch(() => {
        if (active) setError('No se pudo consultar la actividad de la red.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [
    open,
    accounting,
    dashboard,
    periodId,
    collaboratorId,
    partner,
    agreementId,
    referralId,
    from,
    until,
    selectedPeriod,
    state,
    settlement,
    attempt,
  ]);
  if (!open)
    return (
      <Button
        variant="outline"
        size="small"
        style={{ alignSelf: 'flex-start' }}
        icon={<Ionicons name="stats-chart-outline" size={17} color={theme.secondaryDark} />}
        onPress={() => setOpen(true)}
      >
        Ver actividad de la red profesional
      </Button>
    );
  const Panel = embedded || dashboard ? React.Fragment : Card;
  return (
    <Panel>
      {!embedded && !dashboard && <WorkflowHeading title="Actividad de la red profesional" />}
      <View style={workflow.filterbar}>
        {!collaboratorId && !agreementId && !referralId && data?.partners.length ? (
          <View style={workflow.filterItem}>
            <WorkflowSelect
              label="Colaborador"
              value={partner}
              onSelect={setPartner}
              options={[
                { value: '', label: 'Toda mi red' },
                ...data.partners.map((p) => ({ value: p.id, label: p.name })),
              ]}
            />
          </View>
        ) : null}
        <View style={workflow.filterItem}>
          <WorkflowSelect
            label="Estado del caso"
            value={state}
            onSelect={setState}
            options={[
              { value: '', label: 'Todos' },
              { value: 'ACCEPTED', label: 'Activos' },
                  {value:'PAUSED',label:'En pausa'},
              { value: 'FINISHED', label: 'Finalizados' },
            ]}
          />
        </View>
        <View style={workflow.filterItem}>
          <WorkflowSelect
            label="Liquidación"
            value={settlement}
            onSelect={setSettlement}
            options={[
              { value: '', label: 'Todas' },
              { value: 'PENDING', label: 'Pendiente' },
              { value: 'INCLUDED', label: 'Incluida' },
              { value: 'CLOSED', label: 'Liquidada' },
            ]}
          />
        </View>
        {!from && (
          <View style={workflow.filterItem}>
            <WorkflowDate
              label={accounting || settlement ? 'Mes de liquidación' : 'Mes de la sesión'}
              granularity="month"
              value={selectedPeriod}
              onChangeText={setSelectedPeriod}
            />
          </View>
        )}
      </View>
      {dashboard && data && !loading && !error && (
        <>
          <WorkflowHeading title="Rendimiento de la red profesional" />
          <View style={styles.row}>
            <WorkflowMetric
              icon="wallet-outline"
              label="Total de la red"
              value={
                data.totals.some((r) => r.role === 'RECIPIENT' && r.recipientCents == null)
                  ? '—'
                  : money(
                      data.totals.reduce(
                        (sum, r) => sum + (r.role === 'ORIGIN' ? (r.generatedCents ?? 0) : (r.recipientCents ?? 0)),
                        0,
                      ),
                    )
              }
            />
            <WorkflowMetric
              icon="people-outline"
              label="Ingresos por pacientes recibidos"
              value={
                data.totals.find((r) => r.role === 'RECIPIENT')?.recipientCents === null
                  ? '—'
                  : money(data.totals.find((r) => r.role === 'RECIPIENT')?.recipientCents ?? 0)
              }
            />
            <WorkflowMetric
              icon="swap-horizontal-outline"
              label="Comisiones por derivaciones enviadas"
              value={money(data.totals.find((r) => r.role === 'ORIGIN')?.generatedCents ?? 0)}
            />
            <WorkflowMetric
              icon="calendar-outline"
              label="Sesiones realizadas"
              value={data.totals.reduce((n, r) => n + r.sessions, 0)}
            />
            <WorkflowMetric
              icon="share-outline"
              label="Pacientes derivados"
              value={data.totals.find((r) => r.role === 'ORIGIN')?.patients ?? 0}
            />
          </View>
          <WorkflowTabs
            value={role}
            onSelect={setRole}
            options={[
              { value: 'ALL', label: 'Toda la red' },
              { value: 'ORIGIN', label: 'Derivaciones realizadas' },
              { value: 'RECIPIENT', label: 'Derivaciones recibidas' },
            ]}
          />
        </>
      )}
      {loading ? (
        <ActivityIndicator />
      ) : error ? (
        <>
          <Text error>{error}</Text>
          <Button onPress={() => setAttempt((n) => n + 1)}>Reintentar</Button>
        </>
      ) : data?.totals.length && dashboard && role === 'ALL' ? (
        <NetworkOverview data={data} chartMonths={chartMonths} selectPartner={setPartner} />
      ) : data?.totals.length ? (
        !data.totals.some((row) => role === 'ALL' || row.role === role) ? (
          <WorkflowHint>No hay actividad en este sentido para los filtros seleccionados.</WorkflowHint>
        ) : (
          data.totals
            .filter((row) => role === 'ALL' || row.role === role)
            .map((row) => {
              const months = data.months
                .filter((m) => m.role === row.role)
                .sort((a, b) => (a.month ?? '').localeCompare(b.month ?? ''));
              const ranking = (data.byPartner ?? [])
                .filter((p) => p.role === row.role && p.partnerId)
                .sort((a, b) => (b.generatedCents??0) - (a.generatedCents??0));
              const referralActivity = dashboard && role === 'ORIGIN';
              const buckets = referralActivity && chartMonths?.length
                ? [...new Set(chartMonths)] : months.flatMap(m => m.month ? [m.month] : []);
              const peak = Math.max(1, ...ranking.map((p) => Math.max(p.patients, p.sessions)));
              return (
                <View key={row.role} style={{ gap: 16 }}>
                  <Text title>
                    {row.role === 'ORIGIN' ? 'Pacientes derivados' : 'Pacientes recibidos'} · {row.patients}
                  </Text>
                  <Text>
                    {row.active} {row.active === 1 ? 'caso activo' : 'casos activos'} ·{' '}
                    {row.paused ? row.paused+' en pausa · ':''}
                    {row.finished} {row.finished === 1 ? 'finalizado' : 'finalizados'} ·{' '}
                    {row.sessions} {row.sessions === 1 ? 'sesión atendida' : 'sesiones atendidas'}
                  </Text>
              {row.generatedCents!=null && row.includedCents!=null && row.settledCents!=null ? <View style={styles.row}>
                    <WorkflowMetric
                      value={money(row.generatedCents)}
                      label={row.role === 'ORIGIN' ? 'Comisión generada' : 'Comisión a colaboradores'}
                    />
                    <WorkflowMetric
                      value={money(row.generatedCents - row.includedCents - row.settledCents)}
                      label="Pendiente de incluir"
                    />
                    <WorkflowMetric value={money(row.includedCents)} label="Incluida en revisión" />
                <WorkflowMetric value={money(row.settledCents)} label="En periodos cerrados" />
              </View> : <Text>El reparto del otro profesional es privado.</Text>}
              <Text>El cierre de un periodo no confirma el pago. Consulta las transferencias en la ficha del colaborador.</Text>
              {referralActivity && (
                    <View style={workflow.footer}>
                      <Button
                        size="small"
                        variant="outline"
                        onPress={async () => {
                          setExportError('');
                          const formatCents = (cents: number|null) => cents==null?'':(cents / 100).toFixed(2).replace('.', ',');
                          const report = [
                            [
                              'Periodo',
                              'Pacientes derivados',
                              'Sesiones',
                              'Comisión generada (EUR)',
                              'En revisión (EUR)',
                              'En periodos cerrados (EUR)',
                            ],
                            ...months.map((m) => [
                              m.month,
                              m.patients,
                              m.sessions,
                              formatCents(m.generatedCents),
                              formatCents(m.includedCents),
                              formatCents(m.settledCents),
                            ]),
                            [
                              'Total del periodo',
                              row.patients,
                              row.sessions,
                              formatCents(row.generatedCents),
                              formatCents(row.includedCents),
                              formatCents(row.settledCents),
                            ],
                          ]
                            .map((line) => line.join(';'))
                            .join('\r\n');
                          try {
                            await openPrivateDocument(
                              new TextEncoder().encode('\uFEFF' + report).buffer,
                              'red',
                              'derivaciones-' + (from ?? 'historico') + '-' + (until ?? 'actual') + '.csv',
                              'text/csv;charset=utf-8',
                            );
                          } catch {
                            setExportError('No se pudo abrir el informe. Inténtalo de nuevo.');
                          }
                        }}
                      >
                        Descargar informe del periodo
                      </Button>
                      {!!exportError && <Text error>{exportError}</Text>}
                    </View>
                  )}
                  <WorkflowColumns gap={16} primaryWeight={1.35}>
                    <Card style={workflow.panel}>
                      <WorkflowHeading
                        icon="trending-up-outline"
                        title={
                          referralActivity ? 'Evolución de derivaciones y sesiones' : 'Evolución mensual'
                        }
                      />
                      {referralActivity ? <PeriodBars
                        buckets={buckets}
                        series={[
                          {label:'Pacientes derivados',color:theme.secondary,values:buckets.map(key => months.find(m => m.month === key)?.patients ?? 0)},
                          {label:'Sesiones realizadas',color:theme.secondaryDark,values:buckets.map(key => months.find(m => m.month === key)?.sessions ?? 0)},
                        ]} /> : <CommissionTrend months={months} />}
                      {months.map((m) => (
                        <View
                          key={m.month}
                          style={{ gap: 4, borderTopWidth: 1, borderColor: theme.borderLight, paddingTop: 6 }}
                        >
                          <Text>
                            {m.month} · {m.sessions} {m.sessions === 1 ? 'sesión' : 'sesiones'} · {m.generatedCents==null?'—':money(m.generatedCents)} generados ·{' '}
                        {m.settledCents==null?'—':money(m.settledCents)} en periodos cerrados
                            {row.role === 'RECIPIENT' && m.recipientCents !== null
                              ? ' · ' + money(m.recipientCents) + ' por atención'
                              : ''}
                          </Text>
                          {onBillingMonth && m.month && (
                            <Button
                              variant="outline"
                              glyph="receipt-outline"
                              size="small"
                              style={{ alignSelf: 'flex-start' }}
                              onPress={() => {
                                if (m.month && (partner || collaboratorId))
                                  onBillingMonth(m.month, collaboratorId || partner);
                                else if (m.month) onBillingMonth(m.month);
                              }}
                            >
                              Ver {m.month} en Facturación
                            </Button>
                          )}
                        </View>
                      ))}
                    </Card>
                    <Card style={workflow.panel}>
                      <WorkflowHeading
                        icon="pie-chart-outline"
                        title={referralActivity ? 'Derivaciones por colaborador' : 'Reparto de las sesiones'}
                      />
                      {referralActivity ? (
                        <DistributionChart
                          total={ranking.reduce((sum, p) => sum + p.patients, 0)}
                          items={ranking.map((p, i) => ({
                            label:
                              data.partners.find((person) => person.id === p.partnerId)?.name ??
                              'Colaborador',
                            count: p.patients,
                            color: [theme.primary, theme.secondaryDark, theme.warning, theme.link][i % 4],
                          }))}
                          unit="pacientes"
                          detail="en el periodo"
                          empty="Sin pacientes derivados."
                        />
                      ) : (
                  row.generatedCents!=null && <CommissionSplit origin={row.generatedCents} recipient={row.recipientCents} />
                      )}
                    </Card>
                  </WorkflowColumns>
                  {!!data.cases?.some((c) => c.role === row.role) && (
                    <Card>
                      <WorkflowHeading
                        title="Detalle por paciente"
                        subtitle="Las diez incorporaciones más recientes que coinciden con los filtros."
                      />
                      {data.cases
                        .filter((c) => c.role === row.role)
                        .map((c) => (
                          <View
                            key={c.referralId}
                            style={[
                              workflow.footer,
                              { borderTopWidth: 1, borderColor: theme.borderLight, paddingTop: 8 },
                            ]}
                          >
                            <View style={{ flex: 1, minWidth: 150 }}>
                              <Text>{c.patientName ? <ParticipantName>{c.patientName}</ParticipantName> : 'Referencia · ' + c.referralId.slice(-8)}</Text>
                              <WorkflowHint>
                                {data.partners.find((p) => p.id === c.partnerId)?.name} ·{' '}
                                {new Date(c.startedAt).toLocaleDateString('es-ES', {
                                  timeZone: 'Europe/Madrid',
                                })}
                              </WorkflowHint>
                            </View>
                            <WorkflowHint>
                              {c.paused ? 'En pausa' : c.active ? 'Activa' : 'Finalizada'} · {c.sessions} {c.sessions === 1 ? 'sesión' : 'sesiones'} ·{' '}
                              {row.role === 'ORIGIN'
                                ? c.generatedCents===null ? "Reparto no disponible" : money(c.generatedCents) + ' de comisión'
                                : c.recipientCents === null
                                  ? 'Reparto no disponible'
                                  : money(c.recipientCents) + ' por atención'}
                            </WorkflowHint>
                            <CaseLink id={c.referralId} />
                          </View>
                        ))}
                    </Card>
                  )}
                  {!partner && !collaboratorId && !agreementId && !referralId && ranking.length > 0 && (
                    <Card>
                      <WorkflowHeading icon="people-outline" title="Comparativa de colaboradores" />
                      <Legend
                        items={[
                          { label: 'Pacientes', color: theme.primary },
                          { label: 'Sesiones', color: theme.secondaryDark },
                        ]}
                      />
                      {ranking.map((p) => (
                        <View
                          key={p.partnerId}
                          style={{
                            flexDirection: 'row',
                            flexWrap: 'wrap',
                            alignItems: 'center',
                            gap: 12,
                            borderTopWidth: 1,
                            borderColor: theme.borderLight,
                            paddingTop: 8,
                          }}
                        >
                          <Button
                            size="small"
                            style={{ flexGrow: 1, flexBasis: 145 }}
                            variant="secondary"
                            onPress={() => setPartner(p.partnerId ?? '')}
                          >
                            {data.partners.find((person) => person.id === p.partnerId)?.name ?? 'Colaborador'}
                          </Button>
                          <View style={{ flexGrow: 1, flexBasis: 175, gap: 4 }}>
                            <WorkflowHint>
                              {p.patients} {p.patients === 1 ? 'paciente' : 'pacientes'} · {p.sessions} {p.sessions === 1 ? 'sesión' : 'sesiones'}
                            </WorkflowHint>
                            <View
                              style={{
                                height: 6,
                                width: `${(p.patients / peak) * 100}%`,
                                backgroundColor: theme.primary,
                                borderRadius: 3,
                              }}
                            />
                            <View
                              style={{
                                height: 6,
                                width: `${(p.sessions / peak) * 100}%`,
                                backgroundColor: theme.secondaryDark,
                                borderRadius: 3,
                              }}
                            />
                          </View>
                          <Text>{p.generatedCents==null?'—':money(p.generatedCents)} de comisión</Text>
                        </View>
                      ))}
                    </Card>
                  )}
                </View>
              );
            })
        )
      ) : (
        <Text>Sin actividad para los filtros seleccionados.</Text>
      )}
      {!embedded && !expanded ? (
        <Button size="small" variant="ghost" onPress={() => setOpen(false)}>
          Ocultar actividad
        </Button>
      ) : null}
    </Panel>
  );
}
