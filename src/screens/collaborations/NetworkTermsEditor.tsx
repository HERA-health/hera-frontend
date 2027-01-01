import { ProfessionalEmail, ParticipantName } from './ProfessionalIdentity';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { AnimatedPressable } from '../../components/common';
import { useTheme } from '../../contexts/ThemeContext';
import { getMadridDateKey, formatMadridDateKey } from '../../utils/madridTime';
import type { AgreementDraft } from '../../services/professionalNetworkService';
import { ReferralCard, ReferralCheck, ReferralField } from '../referrals/ReferralElements';
import { fixedLimit } from './agreementShare';
import { WorkflowDate, WorkflowHeading, WorkflowHint, WorkflowSelect } from '../referrals/WorkflowUI';

export function emptyTerms(): AgreementDraft {
  return {
    collector: 'RECIPIENT', issuer: 'RECIPIENT',
    showTotal: true, showSplit: true, showPeers: false,
    share: '',
    from: getMadridDateKey(),
    until: '',
    duration: 'OPEN',
    renewalMonths: 12,
    settlement: 'MONTHLY',
    online: true,
    inPerson: true,
    phone: false,
  };
}
export function otherShare(value: string) {
  if (!/^\d{1,3}(?:[.,]\d{1,2})?$/.test(value)) return '';
  const basis = Math.round(Number(value.replace(',', '.')) * 100);
  return basis >= 0 && basis <= 10000 ? String((10000 - basis) / 100).replace('.', ',') : '';
}
export function draftIssue(d: AgreementDraft) {
  const part = otherShare(d.share);
  if (d.patientRate?.trim() && (!/^\d+(?:[.,]\d{1,2})?$/.test(d.patientRate.trim()) ||
      Number(d.patientRate.replace(',', '.')) <= 0 || Number(d.patientRate.replace(',', '.')) > 1000000))
    return 'Indica una tarifa positiva con un máximo de dos decimales.';
  if ((d.collector !== 'ORIGIN' || d.issuer !== 'ORIGIN') && (d.showTotal === false || d.patientRate?.trim()))
    return 'Solo puedes ocultar el precio o fijar una tarifa cuando quien deriva cobra y factura.';
  if (d.model === 'FIXED') {
    const value = (d.fixedFee ?? '').trim().replace(',', '.');
    if (!/^\d+(?:\.\d{1,2})?$/.test(value) || Number(value) <= 0 || Number(value) > 1_000_000)
      return 'Indica un importe fijo positivo con hasta dos decimales y un máximo de 1.000.000 €.';
  } else if (!part || part === '0')
    return 'El porcentaje de origen debe estar entre 0 y 99,99 %.';
  if (!d.online && !d.inPerson && !d.phone) return 'Elige al menos una modalidad de atención.';
  if (!d.from || (d.duration === 'FIXED' && (!d.until || d.until < d.from)))
    return 'Revisa las fechas de vigencia.';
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
  symbol,
}: {
  title: string;
  hint: string;
  selected: boolean;
  disabled?: boolean;
  symbol?: 'arrow-forward' | 'arrow-back' | 'swap-horizontal' | '%' | '€';
  onPress: () => void;
}) {
  const { theme } = useTheme();
  const radio = (
    <Ionicons
      name={selected ? 'radio-button-on' : 'radio-button-off'}
      size={18}
      color={selected ? theme.secondaryDark : theme.textMuted}
    />
  );
  const economic = symbol === '%' || symbol === '€';
  const symbolColor = selected ? theme.actionPrimaryText : theme.textPrimary;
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
        symbol && { flexBasis: economic ? 248 : 204, paddingVertical: 12, alignItems: 'center' },
        {
          borderColor: selected ? theme.secondaryDark : theme.border,
          backgroundColor: selected ? theme.successLight : theme.bgCard,
        },
      ]}
    >
      {symbol ? (
        <View accessible={false} style={[s.symbol, { backgroundColor: selected ? theme.secondaryDark : theme.successBg }]}>
          {economic ? (
            <Text style={{ fontFamily: theme.fontSansBold, fontSize: 18, color: symbolColor }}>{symbol}</Text>
          ) : (
            <Ionicons name={symbol} size={21} color={symbolColor} />
          )}
        </View>
      ) : radio}
      <View style={[s.copy, symbol && { alignSelf: 'flex-start' }]}>
        <Text style={{ fontFamily: theme.fontSansSemiBold, color: theme.textPrimary, fontSize: 14 }}>
          {title}
        </Text>
        <Text
          style={{ fontFamily: theme.fontSans, color: theme.textSecondary, fontSize: 12, lineHeight: 17 }}
        >
          {hint}
        </Text>
      </View>
      {symbol && radio}
    </AnimatedPressable>
  );
}
const directions = [
  { value: 'SEND', symbol: 'arrow-forward', label: 'Pasar pacientes', hint: 'Tú derivas y el otro profesional atiende.' },
  { value: 'RECEIVE', symbol: 'arrow-back', label: 'Recibir pacientes', hint: 'El otro profesional deriva y tú atiendes.' },
  { value: 'BOTH', symbol: 'swap-horizontal', label: 'Bidireccional', hint: 'Ambos podéis derivar y atender.' },
] as const;

export function TermsDirection({ d, change, disabled }: Props) {
  return <View style={s.row}>{directions.map(option => (
    <Choice key={option.value} symbol={option.symbol} title={option.label} hint={option.hint}
      selected={(d.direction ?? 'SEND') === option.value} disabled={disabled}
      onPress={() => change({direction: option.value})} />
  ))}</View>;
}

export function TermsModel({ d, change, disabled }: Props) {
  return <View style={s.row}>
    <Choice symbol="%" title="Porcentaje por sesión" hint="El importe se reparte según los porcentajes acordados."
      selected={d.model !== 'FIXED'} disabled={disabled} onPress={() => change({model: 'PERCENT'})} />
    <Choice symbol="€" title="Importe fijo por sesión" hint="Quien atiende conserva el fijo y quien deriva recibe el resto."
      selected={d.model === 'FIXED'} disabled={disabled} onPress={() => change({model: 'FIXED'})} />
  </View>;
}

export function TermsSplit({ d, change, disabled,partner }: Props & {partner?:string}) {
  const theirShare=partner?.trim() ? 'Parte de '+partner.trim()+' por sesión (%)' : 'Su parte por sesión (%)';
  const [editingRecipient, setEditingRecipient] = React.useState(false);
  const [recipient, setRecipient] = React.useState('');
  if (d.model === 'FIXED') return <>
    <ReferralField required label="Importe por sesión para quien atiende (€)" keyboardType="decimal-pad"
      placeholder="Ej. 40,00" maxLength={12} value={d.fixedFee ?? ''} editable={!disabled}
      onChangeText={fixedFee => change({fixedFee})} />
    <WorkflowHint>{fixedLimit}</WorkflowHint>
  </>;
  return (
    <View style={s.row}>
      <View style={s.shareField}>
        <ReferralField
          required
          label={d.direction === 'BOTH' ? 'Parte por sesión de quien deriva (%)' : d.direction === 'RECEIVE' ? theirShare : 'Mi parte por sesión (%)'}
          keyboardType="decimal-pad"
          maxLength={6}
          placeholder="Ej. 40"
          hint="Indica 0 si no hay comisión."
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
          label={d.direction === 'BOTH' ? 'Parte por sesión de quien atiende (%)' : d.direction === 'RECEIVE' ? 'Mi parte por sesión (%)' : theirShare}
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
export function TermsSummary({
  d,
  name,
  email,
  brief = false,
  invitation,
  initialTerms,
  accrualPolicy,
}: {
  initialTerms?: boolean;
  accrualPolicy?: 'ATTENDANCE_V2' | 'COLLECTION_V1';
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
  const emphasis = { fontFamily: theme.fontSansBold, color: theme.textPrimary };
  const collaborator = name ? <ParticipantName>{name}</ParticipantName> : 'el otro profesional';
  const derives = (invitation === 'INVITEE') !== (d.direction === 'RECEIVE');
  const recipientPercentage = otherShare(d.share);
  const rows = [
    ['person-outline', 'Colaborador', name ? <ParticipantName>{name}</ParticipantName> : email ? null : 'Pendiente de completar'],
    ['people-outline', 'Quién deriva y quién atiende', d.direction === 'BOTH'
        ? 'Bidireccional · Cada profesional controla su tarifa, cobro y permisos al derivar.'
      : derives ? <>{collaborator} deriva y tú atiendes</> : <>Tú derivas y {collaborator} atiende</>],
    [
      'swap-horizontal-outline',
      'Reparto económico',
      d.model === 'FIXED'
        ? d.fixedFee ? <>Hasta <Text style={emphasis}>{d.fixedFee} €</Text> por atención. El resto para quien deriva.</> : 'Indica el importe por sesión'
        : recipientPercentage
        ? <>Por derivación · <Text style={emphasis}>{d.share} %</Text>{'\n'}Por atención · <Text style={emphasis}>{recipientPercentage} %</Text></>
        : 'Pendiente de definir',
    ],
    ['layers-outline', 'Base de cálculo', accrualPolicy === 'COLLECTION_V1' ? 'Sobre la base cobrada.' : 'Por asistencia. Tras descuentos y antes de impuestos.'],
    ['card-outline', 'Cobra al paciente', d.collector === 'ORIGIN' ? 'Quien deriva' : 'Quien atiende'],
    ['receipt-outline', 'Emite la factura', d.issuer === 'ORIGIN' ? 'Quien deriva' : 'Quien atiende'],
    ['pricetag-outline','Tarifa por sesión',d.collector==='ORIGIN' && d.issuer==='ORIGIN' && d.patientRate?.trim()
      ? d.patientRate+' €' : 'Tarifa habitual'],
    ['eye-outline','Visibilidad para quien atiende',[
      d.showTotal===false?'Precio completo oculto':'Precio completo visible',
      d.showSplit===false?'Reparto oculto':'Reparto visible',
      d.showPeers?'Puede ver otros colaboradores':'Sin acceso a otros colaboradores',
    ].join(' · ')],
    ['calendar-outline', 'Liquidación', accrualPolicy !== 'COLLECTION_V1' && d.settlement === 'SESSION' ? 'Por sesión' : 'Mensual'],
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
  ] as const;
  return (
    <ReferralCard style={s.card}>
      <WorkflowHeading icon="reader-outline" title={initialTerms ? 'Condiciones iniciales' : invitation ? 'Condiciones propuestas' : 'Resumen de condiciones'} />
      {invitation && <WorkflowHint>Las condiciones se aplicarán a partir de la fecha de vigencia de la colaboración.</WorkflowHint>}
      {rows
        .filter(
          ([icon, label]) => {
            if(invitation && (icon==='pricetag-outline'||icon==='eye-outline'))return false;
            if (!accrualPolicy && (icon === 'layers-outline' || (icon === 'calendar-outline' && !d.settlement))) return false;
            if (icon === 'person-outline' && name && !email && d.direction !== 'BOTH') return false;
            return !brief || !['Base de cálculo', 'Liquidación'].includes(label);
          },
        )
        .map(([icon, label, value]) => (
          <View key={label} style={[s.summary, { borderColor: theme.borderLight }]}>
            <Ionicons name={icon} size={16} color={theme.secondaryDark} />
            <View style={s.copy}>
              <Text style={{ fontFamily: theme.fontSansSemiBold, color: theme.textPrimary, fontSize: 13 }}>
                {label}
              </Text>
              {value && <Text
                style={{
                  fontFamily: theme.fontSans,
                  color: theme.textSecondary,
                  lineHeight: 20,
                  fontSize: 14,
                }}
              >
                {value}
              </Text>}
              {icon === 'person-outline' && email && <ProfessionalEmail email={email} />}
            </View>
          </View>
        ))}
    </ReferralCard>
  );
}
export function TermsStepBar({ step }: { step: number }) {
  const labels = ['Datos del colaborador', 'Condiciones', 'Revisión y envío'];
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
  symbol: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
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
