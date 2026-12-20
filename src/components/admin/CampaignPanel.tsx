import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import type { Theme } from '../../constants/theme';
import { useTheme } from '../../contexts/ThemeContext';
import { SimpleDropdown } from '../common/SimpleDropdown';
import type { MetricsFilters } from '../../services/adminMetricsTypes';
import { balance, CampaignReport, getCampaignReport, percentage, spendPer } from '../../services/campaignMetrics';
import { formatMetricsDate, formatMetricsTime } from '../../utils/adminMetricsFormat';

const money = (cents?: number | null) =>
  cents == null ? '—' : (cents / 100).toLocaleString('es-ES', { style: 'currency', currency: 'EUR' });
const integer = (n?: number | null) => (n == null ? '—' : n.toLocaleString('es-ES'));
const suffix = 'hera_campaign={campaignid}';
const counts = [
  ['requests', 'Solicitudes creadas'],
  ['pending', 'Pendientes de confirmación'],
  ['unconfirmedCancelled', 'Canceladas sin confirmar'],
  ['confirmed', 'Primeras citas confirmadas'],
  ['free', 'Con primera visita gratuita'],
  ['priced', 'Sin gratuidad inicial'],
  ['uniquePatients', 'Pacientes únicos con primera cita'],
  ['newPatients', 'Pacientes nuevos en HERA'],
  ['paying', 'Pacientes con primer pago acreditado'],
];
const outcomes = [
  ['scheduled', 'Próximas citas'],
  ['attended', 'Sesiones realizadas'],
  ['cancelled', 'Canceladas tras confirmar'],
  ['absent', 'Inasistencias'],
  ['unknown', 'Asistencia sin registrar'],
];
const horizons = [
  ['d30', '30 días'],
  ['d90', '90 días'],
  ['m6', '6 meses'],
  ['m12', '12 meses'],
  ['total', 'Acumulado'],
];
type Props = { filters: MetricsFilters; reload: number; compact: boolean };
export function CampaignPanel({ filters, reload, compact }: Props) {
  const { theme } = useTheme();
  const s = useMemo(() => styles(theme), [theme]);
  const [selected, select] = useState<string>();
  const [data, setData] = useState<CampaignReport>();
  const [error, setError] = useState(false);
  const [copy, setCopy] = useState('');
  const [details, toggle] = useState(false);
  const { preset, from, to } = filters;
  useEffect(() => {
    const controller = new AbortController();
    setError(false);
    setData(undefined);
    setCopy('');
    void getCampaignReport({ preset, from, to, compare: 'false' }, selected, controller.signal)
      .then((value) => {
        if (!controller.signal.aborted) setData(value);
      })
      .catch(() => {
        if (!controller.signal.aborted) setError(true);
      });
    return () => controller.abort();
  }, [selected, preset, from, to, reload]);
  if (error)
    return (
      <Text accessibilityRole="alert" style={s.note}>
        No se pudieron leer las campañas. Revisa las fechas y pulsa Actualizar.
      </Text>
    );
  if (!data) return <ActivityIndicator accessibilityLabel="Consultando campañas" color={theme.primary} />;
  if (!data.enabled)
    return (
      <Text style={s.note}>
        La conexión de Google Ads está desactivada. Los demás indicadores de administración siguen disponibles.
      </Text>
    );
  const m = data.metrics;
  const spend = data.spend;
  const cost = spend?.cents ?? 0;
  const ratio = spendPer(m?.commission_total ?? 0, cost);
  const selectedCampaign = data.catalog.find((c) => c.campaign === data.campaign);
  const access =
    data.failure === 'credentials'
      ? 'Revisar permisos de Google Ads.'
      : data.failure === 'region'
        ? 'La cuenta debe usar euros y horario de Madrid.'
        : data.failure
          ? 'Importación interrumpida.'
          : '';
  const row = (key: string, name: string, a: string, b: string, emphasis = false) => (
    <View key={key} style={[s.row, emphasis && s.emphasis]}>
      <Text style={[s.label, emphasis && s.bold]}>{name}</Text>
      <Text style={[s.cell, compact && s.small, emphasis && s.bold]}>{a}</Text>
      <Text style={[s.cell, compact && s.small, emphasis && s.bold]}>{b}</Text>
    </View>
  );
  const rates = (items: string[][], relative = false) =>
    items.map(([key, label]) => {
      const n = m?.[key];
      const pct = relative ? percentage(n, m?.confirmed) : null;
      return row(
        key,
        label + (pct === null ? '' : ' · ' + pct.toLocaleString('es-ES', { maximumFractionDigits: 1 }) + ' %'),
        integer(n),
        money(spendPer(cost, n)),
        key === 'confirmed' || key === 'attended'
      );
    });
  return (
    <View style={s.wrap}>
      <View style={[s.toolbar, compact && s.stack]}>
        <View style={s.selector}>
          <Text accessibilityRole="header" style={s.heading}>
            Captación por campaña
          </Text>
          {data.catalog.length > 0 && (
            <SimpleDropdown
              compact
              presentation="portal"
              accessibilityLabel="Campaña de Google Ads"
              value={data.campaign ?? ''}
              options={data.catalog.map((c) => ({ value: c.campaign, label: c.name + ' · ' + c.campaign }))}
              onSelect={select}
            />
          )}
        </View>
        <View style={s.timing}>
          <Text style={s.bold}>
            {data.refreshedAt ? 'Google Ads · ' + formatMetricsTime(data.refreshedAt) : 'Sin importaciones completas'}
          </Text>
          {!!data.through && <Text style={s.note}>Gasto hasta el {formatMetricsDate(data.through)} · Madrid</Text>}
        </View>
      </View>
      {(data.stale || data.failure) && (
        <Text style={s.warning} accessibilityRole="alert">
          {access} {data.through ? 'Se muestra la última lectura completa.' : 'Pendiente de sincronización.'}
        </Text>
      )}
      {!selectedCampaign && data.through && (
        <Text style={s.note}>No se encontraron campañas en la cuenta conectada.</Text>
      )}
      {selectedCampaign && !spend && (
        <Text style={s.note}>
          Sin cobertura completa para estas fechas.{' '}
          {data.firstDay
            ? 'Elige un periodo desde el ' + formatMetricsDate(data.firstDay) + ' hasta el último día importado.'
            : ''}
        </Text>
      )}
      {spend && (
        <>
          <Text style={s.note}>
            Visitas del {formatMetricsDate(data.from)} al {formatMetricsDate(data.to)} y sus resultados posteriores. El
            gasto puede incluir días anteriores a la medición. Solo se atribuyen reservas desde que se vinculó la
            campaña y durante 30 días tras cada visita.
          </Text>
          <View style={s.summary}>
            {[
              ['Inversión', money(cost)],
              ['Impresiones', integer(spend.impressions)],
              ['Clics', integer(spend.clicks)],
              ['Coste por clic', money(spendPer(cost, spend.clicks))],
            ].map(([label, value]) => (
              <View key={label} style={[s.stat, compact && s.mobileStat]}>
                <Text style={s.note}>{label}</Text>
                <Text style={s.number}>{value}</Text>
              </View>
            ))}
          </View>
          {!selectedCampaign?.patient ? (
            <Text style={s.note}>Esta campaña no está marcada para captación de pacientes.</Text>
          ) : !data.privateEnabled ? (
            <Text style={s.note}>
              La medición de reservas está desactivada. Solo se muestra el rendimiento publicitario.
            </Text>
          ) : !m ? (
            <Text style={s.note}>Los datos de reservas no están disponibles en este momento.</Text>
          ) : (
            <>
              <View style={[s.columns, compact && s.stack]}>
                <View style={[s.sheet, compact && s.mobileSheet]}>
                  <Text style={s.heading}>De la solicitud al pago</Text>
                  {row('heading', 'Indicador', 'Total', 'Coste por resultado')}
                  {rates(counts)}
                  <Text style={s.note}>
                    Una persona puede reservar con varios profesionales. Solo unimos fichas verificadas. Los cobros sin
                    constancia en HERA quedan fuera.
                  </Text>
                  <Text style={s.heading}>Resultado de las primeras citas</Text>
                  {rates(outcomes, true)}
                  <Text style={s.note}>
                    Los porcentajes se calculan sobre las primeras citas confirmadas. Cada coste divide el gasto entre
                    los casos de esa fila.
                  </Text>
                </View>
                <View style={[s.sheet, compact && s.mobileSheet]}>
                  <Text style={s.heading}>Recuperación de la inversión</Text>
                  <Text style={s.number}>{money(balance(m.commission_total, cost))}</Text>
                  <Text style={s.note}>
                    Saldo tras publicidad, antes de otros costes.{' '}
                    {m.commission_total != null && ratio !== null
                      ? money(ratio * 100) + ' de comisión por euro invertido.'
                      : ''}
                  </Text>
                  {row('head', 'Desde la primera confirmación', 'Comisión', 'Saldo')}
                  {horizons.map(([k, label]) =>
                    row(
                      k,
                      label + (m['open_' + k] ? ' · en curso' : ''),
                      money(m['commission_' + k]),
                      money(balance(m['commission_' + k], cost)),
                      k === 'total'
                    )
                  )}
                  <Text style={s.note}>
                    Importes acumulados con ajustes. Las comisiones reconocidas pueden estar pendientes de cobro.
                    Compara los plazos completos.
                  </Text>
                  <Text style={s.heading}>Medición en Google Ads</Text>
                  {row('ads', 'Acción', 'Enviadas', 'Con error')}
                  {(['booking', 'payment'] as const).map((key) =>
                    row(
                      key,
                      (key === 'booking' ? 'Primera cita' : 'Primer pago') + (data[key] ? '' : ' · inactiva'),
                      integer(m[key + '_submitted']),
                      integer(m[key + '_failed'])
                    )
                  )}
                  <Text style={s.note}>
                    Enviada indica recepción técnica. Google puede atribuir resultados distintos por permisos, plazos y
                    criterios de recuento.
                  </Text>
                  <Text style={s.note}>
                    En reintento · citas {integer(m.booking_retry)} · pagos {integer(m.payment_retry)}. Bloqueadas ·
                    citas {integer(m.booking_blocked)} · pagos {integer(m.payment_blocked)}.
                  </Text>
                  <Text style={s.heading}>Sin atribuir · todo HERA</Text>
                  <Text style={s.note}>
                    Solicitudes de pacientes creadas en el periodo sin campaña identificada · {integer(m.unattributed)}.
                    Incluye tráfico directo y citas sin permiso de medición. Quedan fuera de los costes de esta campaña.
                  </Text>
                </View>
              </View>
              <Text style={s.note}>
                {data.previous ? 'Lectura anterior. ' : ''}
                {data.computedAt ? 'Reservas calculadas el ' + formatMetricsTime(data.computedAt) + '. ' : ''}«—» indica
                datos protegidos, sin base suficiente o sin coste calculable. Si hay pocos pacientes, prueba con un
                periodo más amplio.
              </Text>
            </>
          )}
        </>
      )}
      {!!selectedCampaign?.patient && (
        <View style={s.help}>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: details }}
            onPress={() => toggle(!details)}
          >
            <Text style={s.link}>{details ? 'Ocultar configuración' : 'Cómo vincular los anuncios a HERA'}</Text>
          </Pressable>
          {details && (
            <>
              <Text style={s.note}>
                Añade este parámetro al sufijo de URL final en Google Ads. Conserva los demás parámetros separados con
                &amp; y activa el etiquetado automático si se ha autorizado el envío. Elige como destino un perfil o el
                directorio público.
              </Text>
              <Text selectable style={s.bold}>
                {suffix}
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={async () => {
                  try {
                    setCopy((await Clipboard.setStringAsync(suffix)) ? 'Copiado' : 'Selecciona el texto para copiarlo');
                  } catch {
                    setCopy('Selecciona el texto para copiarlo');
                  }
                }}
              >
                <Text style={s.link}>{copy || 'Copiar parámetro'}</Text>
              </Pressable>
              <Text style={s.note}>
                La última campaña válida conserva la atribución durante 30 días en este navegador. Las visitas sin
                permiso, sin referencia válida o desde otro dispositivo pueden quedarse sin atribuir.
              </Text>
            </>
          )}
        </View>
      )}
    </View>
  );
}
const styles = (t: Theme) =>
  StyleSheet.create({
    wrap: { gap: 16 },
    toolbar: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12 },
    selector: { flexGrow: 1, flexShrink: 1, maxWidth: 530, gap: 10 },
    timing: { gap: 4 },
    summary: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      borderTopWidth: 1,
      borderBottomWidth: 1,
      borderColor: t.border,
      paddingVertical: 16,
      rowGap: 16,
    },
    stat: { flexGrow: 1, flexBasis: '24%', gap: 4 },
    mobileStat: { flexBasis: '49%' },
    columns: { flexDirection: 'row', gap: 18 },
    stack: { flexDirection: 'column', alignItems: 'stretch' },
    sheet: {
      flexGrow: 1,
      flexBasis: '0%',
      minWidth: 0,
      gap: 8,
      padding: 14,
      borderRadius: 14,
      backgroundColor: t.bgCard,
      borderColor: t.border,
      borderWidth: 1,
    },
    mobileSheet: { flexGrow: 0, flexBasis: 'auto' },
    heading: { fontSize: 18, fontFamily: t.fontSansBold, color: t.textPrimary, marginVertical: 6 },
    number: { fontFamily: t.fontSansBold, fontSize: 23, color: t.primary, fontVariant: ['tabular-nums'] },
    note: { fontFamily: t.fontSans, fontSize: 13, lineHeight: 19, color: t.textSecondary },
    warning: { color: t.warning, fontFamily: t.fontSansMedium },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderColor: t.border,
      paddingVertical: 7,
      gap: 5,
    },
    label: { fontFamily: t.fontSans, color: t.textPrimary, flex: 1, fontSize: 14 },
    cell: {
      fontFamily: t.fontSans,
      color: t.textPrimary,
      textAlign: 'right',
      fontVariant: ['tabular-nums'],
      width: '25%',
      fontSize: 14,
    },
    small: { fontSize: 12 },
    bold: { fontFamily: t.fontSansBold, color: t.textPrimary },
    emphasis: { borderBottomColor: t.primary },
    help: { gap: 10, alignItems: 'flex-start' },
    link: { fontFamily: t.fontSansBold, color: t.primary, paddingVertical: 6 },
  });
