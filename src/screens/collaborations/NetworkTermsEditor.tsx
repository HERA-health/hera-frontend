import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { AnimatedPressable } from '../../components/common';
import { useTheme } from '../../contexts/ThemeContext';
import { getMadridDateKey, formatMadridDateKey } from '../../utils/madridTime';
import type { AgreementDraft } from '../../services/professionalNetworkService';
import { ReferralCard, ReferralCheck, ReferralField } from '../referrals/ReferralElements';
import { WorkflowDate, WorkflowHeading, WorkflowHint, WorkflowSelect } from '../referrals/WorkflowUI';

export function emptyTerms(): AgreementDraft {
  return {
    object: '',
    scope: '',
    termination:
      'Cualquiera de las partes puede finalizar la colaboración con efectos desde una fecha futura comunicada en HERA. Se conservan las obligaciones anteriores y la continuidad asistencial del paciente.',
    share: '',
    from: getMadridDateKey(),
    until: '',
    duration: 'OPEN',
    renewalMonths: 12,
    settlement: 'MONTHLY',
    online: true,
    inPerson: true,
    phone: false,
    reciprocal: false,
    additional: '',
  };
}
export function otherShare(value: string) {
  if (!/^\d{1,3}(?:[.,]\d{1,2})?$/.test(value)) return '';
  const basis = Math.round(Number(value.replace(',', '.')) * 100);
  return basis >= 0 && basis <= 10000 ? String((10000 - basis) / 100).replace('.', ',') : '';
}
export function draftIssue(d: AgreementDraft) {
  const part = otherShare(d.share);
  if (!part || part === '0')
    return 'El porcentaje de origen debe estar entre 0 y 99,99 %.';
  if (!d.online && !d.inPerson && !d.phone) return 'Elige al menos una modalidad de atención.';
  if (!d.from || (d.duration === 'FIXED' && (!d.until || d.until < d.from)))
    return 'Revisa las fechas de vigencia del acuerdo.';
  return '';
}
type Change = (change: Partial<AgreementDraft>) => void;
type Props = { d: AgreementDraft; change: Change; disabled?: boolean };
const formats = [
  { key: 'online', label: 'Consultas online' },
  { key: 'inPerson', label: 'Consultas presenciales' },
  { key: 'phone', label: 'Consultas telefónicas' },
] as const;
const durations = [
  { value: 'OPEN', label: 'Indefinida', hint: 'Sin fecha de finalización.' },
  { value: 'FIXED', label: 'Por periodo', hint: 'Con fecha de inicio y fin.' },
  {
    value: 'RENEW',
    label: 'Renovable automáticamente',
    hint: 'Continúa por periodos hasta su finalización.',
  },
] as const;
function Choice({
  title,
  hint,
  selected,
  disabled,
  onPress,
  paired,
}: {
  title: string;
  hint: string;
  selected: boolean;
  disabled?: boolean;
  paired?: boolean;
  onPress: () => void;
}) {
  const { theme } = useTheme();
  return (
    <AnimatedPressable
      accessibilityRole="radio"
      accessibilityLabel={title}
      accessibilityHint={hint}
      accessibilityState={{ checked: selected, disabled }}
      disabled={disabled}
      hoverLift={false}
      onPress={onPress}
      style={[
        s.choice,
        paired && { flexBasis: 142 },
        {
          borderColor: selected ? theme.secondaryDark : theme.border,
          backgroundColor: selected ? theme.successLight : theme.bgCard,
        },
      ]}
    >
      <Ionicons
        name={selected ? 'radio-button-on' : 'radio-button-off'}
        size={18}
        color={selected ? theme.secondaryDark : theme.textMuted}
      />
      <View style={s.copy}>
        <Text style={{ fontFamily: theme.fontSansSemiBold, color: theme.textPrimary, fontSize: 14 }}>
          {title}
        </Text>
        <Text
          style={{ fontFamily: theme.fontSans, color: theme.textSecondary, fontSize: 12, lineHeight: 17 }}
        >
          {hint}
        </Text>
      </View>
    </AnimatedPressable>
  );
}
export function TermsRole({ d, change, disabled }: Props) {
  return (
    <ReferralCheck
      label="También me interesa recibir pacientes. Para ello hará falta otro acuerdo en sentido inverso."
      checked={!!d.reciprocal}
      onChange={reciprocal => change({ reciprocal })}
      disabled={disabled}
    />
  );
}
export function TermsSplit({ d, change, disabled }: Props) {
  const [editingRecipient, setEditingRecipient] = React.useState(false);
  const [recipient, setRecipient] = React.useState('');
  return (
    <View style={s.row}>
      <View style={s.shareField}>
        <ReferralField
          required
          label="Mi comisión por derivación (%)"
          keyboardType="decimal-pad"
          maxLength={6}
          placeholder="Ej. 40"
          hint="Indica 0 si no vas a cobrar comisión."
          value={d.share}
          editable={!disabled}
          onChangeText={(value) => {
            setEditingRecipient(false);
            change({ share: value });
          }}
        />
      </View>
      <View style={s.shareField}>
        <ReferralField
          required
          label="Su parte por atención (%)"
          keyboardType="decimal-pad"
          maxLength={6}
          placeholder="Ej. 60"
          value={editingRecipient ? recipient : otherShare(d.share)}
          editable={!disabled}
          onChangeText={(value) => {
            setEditingRecipient(true);
            setRecipient(value);
            change({ share: otherShare(value) });
          }}
        />
      </View>
    </View>
  );
}
export function TermsValidity({ d, change, disabled }: Props) {
  return (
    <View style={s.row}>
      <View style={s.field}>
        {durations.map((v) => (
          <Choice
            key={v.value}
            title={v.label}
            hint={v.hint}
            selected={(d.duration ?? 'FIXED') === v.value}
            disabled={disabled}
            onPress={() => change({ duration: v.value })}
          />
        ))}
      </View>
      <View style={s.field}>
        <WorkflowDate
          label="Inicio"
          disabled={disabled}
          value={d.from}
          onChangeText={(from) => change({ from })}
        />
        {(d.duration ?? 'FIXED') === 'FIXED' && (
          <WorkflowDate
            label="Último día de vigencia"
            disabled={disabled}
            value={d.until}
            onChangeText={(until) => change({ until })}
          />
        )}
        {d.duration === 'RENEW' && (
          <WorkflowSelect
            label="Frecuencia de renovación"
            value={d.renewalMonths === 6 ? '6' : '12'}
            disabled={disabled}
            options={[
              { value: '6', label: 'Cada seis meses' },
              { value: '12', label: 'Cada año' },
            ]}
            onSelect={(v) => change({ renewalMonths: v === '6' ? 6 : 12 })}
          />
        )}
      </View>
    </View>
  );
}
export function TermsModalities({ d, change, disabled }: Props) {
  return (
    <View style={{ gap: 6 }}>
      {formats.map(({ key, label }) => (
        <ReferralCheck
          key={key}
          label={label}
          checked={d[key]}
          disabled={disabled}
          onChange={(v) => change({ [key]: v })}
        />
      ))}
    </View>
  );
}
export function TermsExtra({ d, change, disabled }: Props) {
  return (
    <ReferralField
      label="Condiciones adicionales (opcional)"
      style={{ minHeight: 64 }}
      placeholder="Acuerdos, aclaraciones o límites relevantes para esta colaboración."
      multiline
      maxLength={500}
      editable={!disabled}
      value={d.additional ?? ''}
      onChangeText={(additional) => change({ additional })}
    />
  );
}
export function TermsSummary({
  d,
  name,
  email,
  brief = false,
  invitation,
}: {
  invitation?: 'SENDER' | 'INVITEE';
  brief?: boolean;
  d: AgreementDraft;
  name?: string;
  email?: string;
}) {
  const { theme } = useTheme();
  const period = durations.find((x) => x.value === (d.duration ?? 'FIXED'))?.label;
  const day = (value: string) =>
    formatMadridDateKey(value, { day: 'numeric', month: 'short', year: 'numeric' });
  const rows = [
    ['person-outline', 'Colaborador', [name, email].filter(Boolean).join('\n') || 'Pendiente de completar'],
    ['people-outline', 'Tipo de colaboración', invitation === 'INVITEE' ? name + ' deriva y tú atiendes' : 'Tú derivas' + (name ? ' y ' + name + ' atiende' : '')],
    [
      'swap-horizontal-outline',
      'Reparto económico',
      otherShare(d.share)
        ? 'Por derivación · ' + d.share + ' %\nPor atención · ' + otherShare(d.share) + ' %'
        : 'Pendiente de definir',
    ],
    ['layers-outline', 'Base de cálculo', 'Tras descuentos y antes de impuestos. En el Directorio se descuenta primero la comisión de HERA.'],
    ['calendar-outline', 'Liquidación', d.settlement === 'SESSION' ? 'Por sesión' : 'Mensual'],
    [
      'videocam-outline',
      'Modalidades',
      formats
        .filter((f) => d[f.key])
        .map((f) => f.label.replace('Consultas ', ''))
        .join(' · ') || 'Pendiente de definir',
    ],
    [
      'time-outline',
      'Vigencia',
      [
        period,
        d.from && 'Desde ' + day(d.from),
        (d.duration ?? 'FIXED') === 'FIXED' && d.until && 'Hasta ' + day(d.until),
        d.duration === 'RENEW' && (d.renewalMonths === 6 ? 'Cada seis meses' : 'Cada año'),
      ]
        .filter(Boolean)
        .join('\n'),
    ],
    ...(d.additional ? [['document-text-outline', 'Condiciones adicionales', d.additional] as const] : []),
  ] as const;
  return (
    <ReferralCard style={s.card}>
      <WorkflowHeading icon="reader-outline" title={invitation ? invitation === 'INVITEE' ? 'Condiciones orientativas de ' + name : 'Condiciones orientativas' : 'Resumen del acuerdo'} />
      {invitation && <WorkflowHint>El reparto solo se aplicará cuando ambos aceptéis la propuesta formal.</WorkflowHint>}
      {d.reciprocal && <WorkflowHint>Para derivar también en sentido inverso hace falta un segundo acuerdo.</WorkflowHint>}
      {rows
        .filter(
          ([, label]) =>
            !brief || !['Base de cálculo', 'Liquidación', 'Condiciones adicionales'].includes(label),
        )
        .map(([icon, label, value]) => (
          <View key={label} style={[s.summary, { borderColor: theme.borderLight }]}>
            <Ionicons name={icon} size={16} color={theme.secondaryDark} />
            <View style={s.copy}>
              <Text style={{ fontFamily: theme.fontSansSemiBold, color: theme.textPrimary, fontSize: 13 }}>
                {label}
              </Text>
              <Text
                style={{
                  fontFamily: theme.fontSans,
                  color: theme.textSecondary,
                  lineHeight: 17,
                  fontSize: 13,
                }}
              >
                {value}
              </Text>
            </View>
          </View>
        ))}
    </ReferralCard>
  );
}
export function TermsStepBar({ step, basic = false }: { step: number; basic?: boolean }) {
  const labels = basic ? ['Datos del colaborador', 'Revisión y envío'] : ['Datos del colaborador', 'Condiciones opcionales', 'Revisión y envío'];
  const { theme } = useTheme();
  return (
    <View style={s.steps}>
      {labels.map((label, i) => (
        <View key={label} style={s.step}>
          <View style={s.track}>
            <View
              style={{
                flex: 1,
                height: 1,
                backgroundColor: i === 0 ? 'transparent' : i <= step ? theme.secondaryDark : theme.border,
              }}
            />
            <View
              style={[
                s.dot,
                {
                  backgroundColor: i <= step ? theme.secondaryDark : theme.bgCard,
                  borderColor: i <= step ? theme.secondaryDark : theme.border,
                },
              ]}
            >
              <Text
                style={{
                  color: i <= step ? theme.actionPrimaryText : theme.textPrimary,
                  fontFamily: theme.fontSansBold,
                }}
              >
                {i < step ? '✓' : i + 1}
              </Text>
            </View>
            <View
              style={{
                flex: 1,
                height: 1,
                backgroundColor: i === labels.length - 1 ? 'transparent' : i < step ? theme.secondaryDark : theme.border,
              }}
            />
          </View>
          <Text
            style={{
              color: i === step ? theme.textPrimary : theme.textSecondary,
              fontFamily: i === step ? theme.fontSansBold : theme.fontSans,
              fontSize: 12,
              textAlign: 'center',
            }}
          >
            {label}
          </Text>
        </View>
      ))}
    </View>
  );
}
export const s = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, alignItems: 'stretch' },
  shareField: { flexGrow: 1, flexBasis: 228, minWidth: 0 },
  field: { flexGrow: 1, flexBasis: 154, minWidth: 0, gap: 8 },
  choice: {
    flexGrow: 1,
    flexShrink: 1,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
  },
  copy: { flex: 1, minWidth: 0, gap: 3 },
  card: { padding: 16, gap: 10 },
  summary: { flexDirection: 'row', gap: 9, paddingTop: 6, borderTopWidth: 1 },
  steps: { alignSelf: 'center', width: '100%', maxWidth: 820, flexDirection: 'row', paddingVertical: 6 },
  step: { flex: 1, alignItems: 'center', gap: 5 },
  track: { width: '100%', flexDirection: 'row', alignItems: 'center' },
  dot: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
});
