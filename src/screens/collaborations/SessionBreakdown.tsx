import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useTheme } from '../../contexts/ThemeContext';
import type { Collaboration, CollaborationMovement, CollaborationSession } from '../../services/collaborationService';
import { formatMadridInstant } from '../../utils/madridTime';
import { dateTime, money } from '../referrals/ReferralElements';
import { WorkflowBadge, WorkflowCaseButton, WorkflowFigures, WorkflowHint, type WorkflowFigure } from '../referrals/WorkflowUI';
import { fixedAmount } from './agreementShare';

const exclusionLabel = (reason: string | null) => reason ? ({
  NO_CURRENT_AGREEMENT_AT_BOOKING: 'No había un reparto vigente al reservar', BOOKING_AFTER_TERMINATION: 'Reserva posterior al fin del reparto',
  ORIGIN_UNAVAILABLE_AT_BOOKING: 'Origen no habilitado al reservar', ECONOMY_DISABLED_AT_BOOKING: 'Reparto no habilitado al reservar',
  CLINIC_SESSION: 'Cita de clínica excluida', SERVICE_OUTSIDE_SCOPE: 'Servicio fuera del alcance', SERVICE_OUTSIDE_VALIDITY: 'Prestación fuera de vigencia',
  SERVICE_AFTER_TERMINATION: 'Prestación posterior al corte', CANCELLED: 'Cita cancelada', PATIENT_NO_SHOW: 'Ausencia del paciente', FREE_SESSION: 'Sesión gratuita',
  ATTENDANCE_NOT_CONFIRMED: 'Asistencia pendiente', SERVICE_BASE_NOT_CONFIRMED: 'Base pendiente de confirmar',
} as Record<string, string>)[reason] ?? 'Sesión excluida del reparto' : 'Asistencia elegible';

function Movement({ item, wide }: { item: CollaborationMovement; wide: boolean }) {
  const { theme } = useTheme();
  const refund = item.kind === 'REFUND';
  const color = refund ? theme.error : theme.textPrimary;
  const title = item.kind === 'COLLECTION' ? 'Cobro' : refund ? 'Devolución' : 'Corrección de base';
  const icon = item.kind === 'COLLECTION' ? 'arrow-down-outline' : refund ? 'return-up-back-outline' : 'create-outline';
  const strong = { fontFamily: theme.fontSansBold, fontSize: 15, lineHeight: 21, color };
  const regular = { fontFamily: theme.fontSans, fontSize: 14, lineHeight: 20, color: theme.textSecondary };
  return (
    <View style={[styles.movement, { borderColor: theme.borderLight }]}>
      <View style={[styles.marker, { backgroundColor: refund ? theme.errorBg : theme.secondaryMuted }]}>
        <Ionicons name={icon} color={color} size={17} />
      </View>
      <View style={wide ? [styles.wideRow, styles.grow] : styles.stack}>
        <View style={wide ? styles.name : { gap: 2 }}>
          <Text style={strong}>{title}</Text>
          <Text style={regular}>{dateTime(item.occurredAt)}</Text>
        </View>
        {!!item.reference && <Text style={[regular, { color: theme.textPrimary }, wide && styles.grow]}>{item.reference}</Text>}
      </View>
      <View style={[styles.amount, wide && styles.wideAmount]}>
        <Text style={[strong, { textAlign: 'right', fontSize: 17 }]}>{money(item.grossCents)}</Text>
        <Text style={[regular, { textAlign: 'right' }]}>Base {money(item.baseCents)}</Text>
      </View>
    </View>
  );
}

export function SessionBreakdown({ session, collaboration, onOpenCase }: {
  session: CollaborationSession;
  collaboration: Collaboration;
  onOpenCase: () => void;
}) {
  const { theme } = useTheme();
  const [width, setWidth] = useState(0);
  const wide = width >= 720;
  const { origin, recipient } = collaboration;
  const pending = session.exclusionReason === 'ATTENDANCE_NOT_CONFIRMED';
  const awaitingSplit = session.accrualPolicy === 'ATTENDANCE_V2' && pending && session.estimatedRecipientCents == null;
  const showSettlement = !awaitingSplit && session.estimatedRecipientCents == null &&
    ((!session.splitHidden && session.originAmountCents != null) || session.collector === 'ORIGIN');
  const settled = session.settledCents ?? 0;
  const due = session.collector === 'ORIGIN' ? session.recipientAmountCents : session.originAmountCents;
  const collector = session.collector === 'ORIGIN' ? origin.name : recipient.name;
  const issuer = session.issuer === 'ORIGIN' ? origin.name : recipient.name;
  const share = session.splitHidden || session.originShareBps == null ? 'Reparto privado'
    : session.fixedFeeCents == null ? session.originShareBps / 100 + ' % para ' + origin.name
    : 'Fijo por atención hasta ' + fixedAmount(session.fixedFeeCents);
  const modality = session.type === 'VIDEO_CALL' ? 'Online' : session.type === 'PHONE_CALL' ? 'Llamada' : 'Presencial';
  const title = session.date ? session.patientName || 'Referencia · ' + session.referralId.slice(-8) : 'Operación económica · Agenda privada';
  const priceChanged = session.currentPriceCents !== session.bookedPriceCents;
  const figures: WorkflowFigure[] = [];
  if (!session.totalHidden) {
    if (priceChanged && session.currentPriceCents != null) {
      figures.push({ label: 'Precio actualizado', value: money(session.currentPriceCents),
        detail: session.bookedPriceCents != null ? 'Al reservar ' + money(session.bookedPriceCents) : undefined });
    } else if (session.bookedPriceCents != null) {
      figures.push({ label: 'Precio al reservar', value: money(session.bookedPriceCents) });
    }
    if (session.netCollectedCents != null) figures.push({ label: 'Cobro neto registrado', value: money(session.netCollectedCents) });
    if (!awaitingSplit && !session.splitHidden && session.originAmountCents != null) {
      figures.push({ label: session.estimatedOriginCents != null ? 'Previsto por derivar' : 'Por derivar',
        value: money(session.estimatedOriginCents ?? session.originAmountCents), detail: origin.name });
    }
  }
  const attention = session.estimatedRecipientCents ?? session.recipientAmountCents;
  if (!awaitingSplit && attention != null) {
    figures.push({ label: session.estimatedRecipientCents != null ? 'Previsto por atención' : 'Por atención',
      value: money(attention), detail: recipient.name });
  }
  const strong = { fontFamily: theme.fontSansSemiBold, color: theme.textPrimary };
  return (
    <View style={styles.section} onLayout={e => setWidth(e.nativeEvent.layout.width)}>
      <View style={[styles.header, wide && styles.wideRow]}>
        <View style={styles.identity}>
          <View style={[styles.calendar, { backgroundColor: theme.secondaryMuted }]}>
            {session.date ? <>
              <Text style={[strong, styles.day]}>{formatMadridInstant(session.date, { day: '2-digit' })}</Text>
              <Text style={[strong, styles.month]}>{formatMadridInstant(session.date, { month: 'short' }).toUpperCase()}</Text>
            </> : <Ionicons name="lock-closed-outline" size={23} color={theme.textPrimary} />}
          </View>
          <View style={styles.stack}>
            <Text accessibilityRole="header" style={[strong, styles.title]}>{title}</Text>
            <WorkflowHint>Sesión {session.sessionNumber ?? session.sessionId.slice(-8)} · {session.date
              ? dateTime(session.date) + ' · ' + modality
              : session.patientName || 'Referencia · ' + session.referralId.slice(-8)}</WorkflowHint>
          </View>
        </View>
        <View style={styles.controls}>
          <View style={{ maxWidth: '100%' }}>
            <WorkflowBadge label={exclusionLabel(session.exclusionReason)}
              tone={!session.exclusionReason ? 'success' : pending || session.exclusionReason === 'SERVICE_BASE_NOT_CONFIRMED' ? 'pending' : 'neutral'} />
          </View>
          <WorkflowCaseButton fullWidth={width < 286} onPress={onOpenCase} />
        </View>
      </View>
      <WorkflowFigures items={figures} />
      <View style={[styles.facts, wide && styles.wideFacts]}>
        {!session.totalHidden && session.netCollectedCents != null &&
          <WorkflowHint>Base del servicio <Text style={strong}>{session.baseCents == null ? 'Pendiente de confirmar' : money(session.baseCents)}</Text></WorkflowHint>}
        {session.collector && session.issuer && (session.collector === session.issuer
          ? <WorkflowHint>Cobra y factura <Text style={strong}>{collector}</Text></WorkflowHint>
          : <><WorkflowHint>Cobra <Text style={strong}>{collector}</Text></WorkflowHint><WorkflowHint>Factura <Text style={strong}>{issuer}</Text></WorkflowHint></>)}
        <WorkflowHint>Versión {session.versionNumber} · <Text style={strong}>{share}</Text></WorkflowHint>
        {!session.totalHidden && session.heraCommissionCents != null && session.distributableCents != null &&
          <WorkflowHint>Comisión de HERA · {money(session.heraCommissionCents)} · Base de reparto · {money(session.distributableCents)}</WorkflowHint>}
        {showSettlement && <WorkflowHint>En periodos cerrados <Text style={strong}>{money(settled)}</Text> · Sin cerrar <Text style={strong}>{money((due ?? 0) - settled)}</Text></WorkflowHint>}
      </View>
      {awaitingSplit && <WorkflowHint>El reparto se calculará al confirmar la asistencia.</WorkflowHint>}
      {!session.totalHidden && <View style={[styles.records, { borderColor: theme.borderLight }]}>
        <Text accessibilityRole="header" style={[strong, styles.sectionTitle]}>Registros de la sesión</Text>
        {session.movements.map(item => <Movement key={item.id} item={item} wide={wide} />)}
        {session.canRecordAttendance === false && session.estimatedRecipientCents != null &&
          <WorkflowHint>Cuando termine la cita, quien atiende podrá confirmar la asistencia y se calculará el reparto.</WorkflowHint>}
        {!session.movements.length && <WorkflowHint>Aún no hay movimientos registrados.</WorkflowHint>}
      </View>}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 16 },
  header: { gap: 12 },
  identity: { flexDirection: 'row', flexGrow: 1, flexShrink: 1, alignItems: 'center', gap: 12, minWidth: 0 },
  controls: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12, maxWidth: '100%' },
  calendar: { minWidth: 50, minHeight: 54, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center', borderRadius: 13 },
  day: { fontSize: 22, lineHeight: 24 },
  month: { fontSize: 12, letterSpacing: 0.6 },
  title: { fontSize: 21, lineHeight: 26 },
  sectionTitle: { fontSize: 18, lineHeight: 24 },
  facts: { gap: 5 },
  wideFacts: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 24 },
  records: { borderTopWidth: 1, paddingTop: 16, gap: 8 },
  movement: { flexDirection: 'row', gap: 10, paddingVertical: 9, borderBottomWidth: 1, alignItems: 'flex-start' },
  marker: { width: 30, height: 30, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  stack: { flex: 1, minWidth: 0, gap: 2 },
  grow: { flex: 1, minWidth: 0 },
  name: { width: 168, gap: 1 },
  wideRow: { flexDirection: 'row', alignItems: 'center', flexGrow: 1, flexShrink: 1, gap: 18 },
  amount: { alignItems: 'flex-end', maxWidth: '45%', gap: 2 },
  wideAmount: { minWidth: 170 },
});
