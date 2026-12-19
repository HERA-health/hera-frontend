import { fixedAmount } from './agreementShare';
import { ReferralPagination } from '../referrals/ReferralControls';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { WorkflowButton as Button, WorkflowHeader, WorkflowHeading, WorkflowColumns, WorkflowEmpty, WorkflowNotice, WorkflowBadge, WorkflowDate, WorkflowSelect, WorkflowMetric, workflow } from '../referrals/WorkflowUI';
import type { AppNavigationProp } from '../../constants/types';
import { getErrorMessage } from '../../constants/errors';
import * as service from '../../services/collaborationService';
import { getMadridDateKey, formatMadridInstant, parseMadridDateTime } from '../../utils/madridTime';
import { ReferralCard as Card, ReferralText as Text, ReferralField as Field, dateTime, money, styles } from '../referrals/ReferralElements';
import { type CollaborationRun, toCents } from './CollaborationAgreement';
import { SessionInvoiceCompletionNotice } from '../../components/sessions/SessionInvoiceCompletionNotice';

export const exclusionLabel = (reason: string | null) => reason ? ({
  NO_CURRENT_AGREEMENT_AT_BOOKING: 'No había un acuerdo vigente al reservar', BOOKING_AFTER_TERMINATION: 'Reserva posterior al fin del acuerdo',
  ORIGIN_UNAVAILABLE_AT_BOOKING: 'Origen no habilitado al reservar', ECONOMY_DISABLED_AT_BOOKING: 'Reparto no habilitado al reservar',
  CLINIC_SESSION: 'Cita de clínica excluida', SERVICE_OUTSIDE_SCOPE: 'Servicio fuera del alcance', SERVICE_OUTSIDE_VALIDITY: 'Prestación fuera de vigencia',
  SERVICE_AFTER_TERMINATION: 'Prestación posterior al corte', CANCELLED: 'Cita cancelada', PATIENT_NO_SHOW: 'Ausencia del paciente', FREE_SESSION: 'Sesión gratuita',
  ATTENDANCE_NOT_CONFIRMED: 'Pendiente de confirmar la atención realizada', SERVICE_BASE_NOT_CONFIRMED: 'Pendiente de confirmar la base del servicio',
} as Record<string, string>)[reason] ?? 'Sesión excluida; revisa sus condiciones' : 'Asistencia elegible';

const clockOptions = (count:number) => Array.from({length:count}, (_,i) => {
  const value = String(i).padStart(2,'0');
  return {value,label:value};
});
const hours = clockOptions(24);
const minutes = clockOptions(60);

function SessionActions({ session, collaborationId, origin, busy, run, refresh }: { origin: boolean; session: service.CollaborationSession; collaborationId: string; busy: boolean; run: CollaborationRun; refresh: () => Promise<void> }) {
  const [invoiceBlocked, setInvoiceBlocked] = useState(true);
  const needsInvoiceCheck = !origin && !session.attendanceOutcome && (session.currentPriceCents ?? session.bookedPriceCents) > 40000;
  const [mode, setMode] = useState<'COLLECT' | 'REFUND' | 'CORRECT_BASE' | 'ATTENDANCE' | null>(null);
  const [gross, setGross] = useState(''); const [base, setBase] = useState(''); const [serviceBase, setServiceBase] = useState(String((session.baseCents ?? session.currentPriceCents ?? session.bookedPriceCents) / 100)); const [reference, setReference] = useState('');
  const [original, setOriginal] = useState(''); const [outcome, setOutcome] = useState<'ATTENDED' | 'PATIENT_NO_SHOW'>('ATTENDED');
  const [day, setDay] = useState(getMadridDateKey()); const [time, setTime] = useState(formatMadridInstant(new Date(), { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }));
  const correcting = session.accrualPolicy === 'ATTENDANCE_V2' &&
    (mode === 'CORRECT_BASE' || (mode === 'ATTENDANCE' && !!session.attendanceOutcome));
  const save = async () => {
    if (mode === 'ATTENDANCE' && outcome === 'ATTENDED' && needsInvoiceCheck && invoiceBlocked) return;
    const values = { mode, snapshotId: session.id, gross, base, serviceBase, reference, original, outcome, day, time };
    if (await run(values, key => {
      if (!mode || !reference.trim()) throw new Error('Añade una referencia o un motivo.');
      let action: service.FinanceAction;
      if (mode === 'ATTENDANCE') action = { action: mode, snapshotId: session.id, outcome, reason: reference };
      else if (mode === 'CORRECT_BASE') action = { action: mode, snapshotId: session.id, serviceBaseCents: toCents(serviceBase), reason: reference };
      else {
        const instant = parseMadridDateTime(day, time); if (!instant) throw new Error('Revisa la fecha y hora de Madrid.');
        action = mode === 'COLLECT' ? { action: mode, snapshotId: session.id, grossCents: toCents(gross), eligibleBaseCents: toCents(base), serviceBaseCents: toCents(serviceBase), reference, occurredAt: instant.iso }
          : { action: mode, snapshotId: session.id, originalId: original, grossCents: toCents(gross), reference, occurredAt: instant.iso };
      }
      return service.decideFinance(collaborationId, action, key);
    })) { setMode(null); setGross(''); setBase(''); setReference(''); await refresh(); }
  };
  return <><View style={styles.row}>{([['COLLECT', 'Registrar cobro'], ['REFUND', 'Registrar devolución'], ['CORRECT_BASE', 'Corregir base'], ['ATTENDANCE', 'Confirmar asistencia']] as const).filter(([value]) => !origin || value === 'CORRECT_BASE' || (value === 'ATTENDANCE' && !!session.attendanceOutcome)).map(([value, label]) => <Button key={value} size="small" variant={mode === value ? 'secondary' : 'outline'} disabled={busy} onPress={() => {
      if (mode === value) return;
      setReference('');
      setServiceBase(String((session.baseCents ?? session.currentPriceCents ?? session.bookedPriceCents) / 100));
      setOutcome(session.attendanceOutcome === 'PATIENT_NO_SHOW' ? 'PATIENT_NO_SHOW' : 'ATTENDED');
      setMode(value);
    }}>{value === 'ATTENDANCE' && session.attendanceOutcome ? 'Revisar asistencia' : label}</Button>)}</View>
    {correcting ? <Text>El otro profesional debe validar el cambio para aplicar el ajuste.</Text> : null}
    {mode ? <Card><Text title>{mode === 'COLLECT' ? 'Cobro externo del paciente' : mode === 'REFUND' ? 'Devolución vinculada al cobro original' : mode === 'CORRECT_BASE' ? 'Corrección de la base del servicio' : 'Resultado de la atención'}</Text>
      {mode === 'ATTENDANCE' && outcome === 'ATTENDED' && needsInvoiceCheck ? <SessionInvoiceCompletionNotice sessionId={session.sessionId} onBlockedChange={setInvoiceBlocked} /> : null}
      {mode === 'COLLECT' || mode === 'REFUND' ? <><View style={workflow.fieldRow}><View style={workflow.field}><Field label="Importe recibido o devuelto, incluidos impuestos (€)" keyboardType="decimal-pad" value={gross} onChangeText={setGross} /></View><View style={workflow.field}><WorkflowDate label="Fecha del movimiento" value={day} onChangeText={setDay} disabled={busy} /></View></View><View style={workflow.filterbar}><View style={workflow.filterItem}><WorkflowSelect disabled={busy} label="Hora de Madrid" value={time.slice(0,2)} options={hours} onSelect={hour => setTime(hour + time.slice(2))} /></View><View style={workflow.filterItem}><WorkflowSelect disabled={busy} label="Minutos" value={time.slice(3)} options={minutes} onSelect={minute => setTime(time.slice(0,3) + minute)} /></View></View></> : null}
      {mode === 'COLLECT' ? <><Field label="Parte del cobro que corresponde a base, sin impuestos (€)" keyboardType="decimal-pad" value={base} onChangeText={setBase} /><Text>El anticipo queda registrado. Solo libera reparto cuando se confirme la atención realizada.</Text></> : null}
      {mode === 'COLLECT' || mode === 'CORRECT_BASE' ? <Field label="Base total del servicio tras descuentos, excluidos impuestos (€)" keyboardType="decimal-pad" value={serviceBase} onChangeText={setServiceBase} /> : null}
      {mode === 'REFUND' ? <WorkflowSelect label="Cobro original *" value={original} options={[{ value: '', label: 'Selecciona el cobro que devuelves' }, ...session.movements.filter(m => m.kind === 'COLLECTION').map(m => ({ value: m.id, label: `${dateTime(m.occurredAt)} · ${money(m.grossCents)} · ${m.reference}` }))]} onSelect={value => { if (!busy) setOriginal(value); }} /> : null}
      {mode === 'ATTENDANCE' ? <WorkflowSelect label="Resultado de la atención *" value={outcome} options={[{ value: 'ATTENDED', label: 'Atención realizada' }, { value: 'PATIENT_NO_SHOW', label: 'Paciente ausente' }]} onSelect={value => { if (!busy) setOutcome(value); }} /> : null}
      <Field label={correcting ? 'Motivo de la corrección' : mode === 'ATTENDANCE' ? 'Motivo del registro' : 'Referencia del movimiento'} value={reference} onChangeText={setReference} maxLength={2000} multiline /><View style={workflow.actionEnd}><Button variant="ghost" disabled={busy} onPress={() => setMode(null)}>Cancelar</Button><Button loading={busy} disabled={!reference.trim() || (mode === 'REFUND' && !original) || (mode === 'ATTENDANCE' && outcome === 'ATTENDED' && needsInvoiceCheck && invoiceBlocked)} onPress={() => void save()}>{correcting ? 'Solicitar corrección' : 'Guardar registro'}</Button></View>
    </Card> : null}</>;
}

function CorrectionReview({ correction, session, collaboration, run, refresh, busy }: { correction: service.SessionCorrection; session: service.CollaborationSession; collaboration: service.Collaboration; run: CollaborationRun; refresh: () => Promise<void>; busy: boolean }) {
  const [reason, setReason] = useState('');
  const requester = correction.requestedBy === collaboration.origin.id ? collaboration.origin : collaboration.recipient;
  const mine = collaboration.role === 'ORIGIN' ? collaboration.origin : collaboration.recipient;
  const outcome = (value: string | null) => value === 'ATTENDED' ? 'Atendida' : value === 'PATIENT_NO_SHOW' ? 'Ausencia' : 'Pendiente';
  async function decide(accept: boolean) {
    const action: service.FinanceAction = { action: 'REVIEW_CORRECTION', snapshotId: session.id, correctionId: correction.id, accept, reason };
    if (await run(action, key => service.decideFinance(collaboration.id, action, key))) await refresh();
  }
  return <Card><Text title>Corrección {correction.status === 'PENDING' ? 'pendiente' : correction.status === 'ACCEPTED' ? 'aprobada' : 'rechazada'}</Text>
    <Text>{requester.name} · {dateTime(correction.createdAt)} · {correction.reason}</Text>
    <Text>{correction.kind === 'BASE' ? (correction.previousBaseCents === null ? 'Sin base' : money(correction.previousBaseCents)) + ' → ' + money(correction.proposedBaseCents ?? 0) : outcome(correction.previousOutcome) + ' → ' + outcome(correction.proposedOutcome)}</Text>
    {correction.decidedAt ? <Text>{dateTime(correction.decidedAt)} · {correction.decisionReason}</Text> : mine.id !== correction.requestedBy ? <>
      <Field label="Motivo de tu decisión" value={reason} onChangeText={setReason} maxLength={2000} />
      <View style={styles.row}><Button disabled={busy || !reason.trim()} onPress={() => void decide(true)}>Aprobar corrección</Button><Button variant="outline" disabled={busy || !reason.trim()} onPress={() => void decide(false)}>Rechazar corrección</Button></View>
    </> : null}</Card>;
}

export function CollaborationSessions({ collaboration, busy, run }: { collaboration: service.Collaboration; busy: boolean; run: CollaborationRun }) {
  const navigation = useNavigation<AppNavigationProp>();
  const [page, setPage] = useState(0); const [data, setData] = useState<service.Page<service.CollaborationSession>>({ items: [], hasMore: false }); const [error, setError] = useState(''); const [loading, setLoading] = useState(true); const generation = useRef(0);
  const load = useCallback(async () => { const current = ++generation.current; setLoading(true); setError(''); try { const next = await service.listSessions(collaboration.id, page); if (current === generation.current) setData(next); } catch (err) { if (current === generation.current) setError(getErrorMessage(err, 'No se pudieron consultar las sesiones.')); } finally { if (current === generation.current) setLoading(false); } }, [collaboration.id, page]);
  useEffect(() => { void load(); return () => { generation.current++; }; }, [load]);
  return <><WorkflowHeader title="Sesiones y cobros" subtitle="Nuevas reservas de pacientes incorporados al acuerdo." /><WorkflowNotice>Los importes reflejan registros manuales de cobros externos y no una conciliación bancaria.</WorkflowNotice>
    {loading ? <ActivityIndicator accessibilityLabel="Cargando sesiones" /> : null}{error ? <><Text error>{error}</Text><Button onPress={() => void load()}>Reintentar</Button></> : null}
    {!loading && !error && !data.items.length ? <WorkflowEmpty icon="calendar-outline" title="Aún no hay sesiones" description="Las nuevas reservas de pacientes incorporados aparecerán aquí. Podrás consultar su elegibilidad y los importes declarados." /> : null}
    {data.items.map(session => <Card key={session.id}><WorkflowColumns><View style={{ gap: 16 }}><Text title>{dateTime(session.date)} · {session.type === 'VIDEO_CALL' ? 'Online' : session.type === 'PHONE_CALL' ? 'Llamada' : 'Presencial'}</Text><Text>Versión {session.versionNumber} · {session.fixedFeeCents == null ? session.originShareBps / 100 + '% para ' + collaboration.origin.name : 'Fijo por atención hasta ' + fixedAmount(session.fixedFeeCents)} · Precio al reservar: {money(session.bookedPriceCents)}{session.currentPriceCents !== undefined && session.currentPriceCents !== session.bookedPriceCents ? ' · Precio actualizado: ' + money(session.currentPriceCents) : ''}</Text><WorkflowBadge label={exclusionLabel(session.exclusionReason)} tone={session.exclusionReason ? 'neutral' : 'success'} /><Text>Base del servicio: {session.baseCents === null ? 'pendiente de confirmar' : money(session.baseCents)} · Cobro neto registrado: {money(session.netCollectedCents)}</Text>
      {session.heraCommissionCents != null && session.distributableCents != null && <Text>Comisión de HERA · {money(session.heraCommissionCents)} · Base de reparto · {money(session.distributableCents)}</Text>}
      </View><View style={{gap:16}}><View style={styles.row}><WorkflowMetric label={'Comisión · ' + collaboration.origin.name} value={money(session.originAmountCents)} icon="swap-horizontal-outline" />{session.recipientAmountCents !== undefined && <WorkflowMetric label={'Por atención · ' + collaboration.recipient.name} value={money(session.recipientAmountCents)} icon="person-outline" />}</View><Text>Sesión {session.sessionNumber ?? session.sessionId.slice(-8)} · {session.patientName || "Referencia · "+session.referralId.slice(-8)} · Liquidado {money(session.settledCents ?? 0)} · Pendiente {money(session.originAmountCents - (session.settledCents ?? 0))}</Text><Button variant="ghost" onPress={() => navigation.navigate('Referrals', { id: session.referralId })}>Ver caso</Button>
      {session.movements.map(m => <Text key={m.id}>{dateTime(m.occurredAt)} · {m.kind === 'COLLECTION' ? 'Cobro' : m.kind === 'REFUND' ? 'Devolución' : 'Corrección de base'} · {money(m.grossCents)} · Base {money(m.baseCents)} · {m.reference}</Text>)}
      </View></WorkflowColumns><WorkflowHeading icon="receipt-outline" title="Registros de la sesión" subtitle={collaboration.role === 'RECIPIENT' ? 'Declara solo operaciones ya realizadas. Todos los campos del registro son obligatorios.' : 'El receptor registra los cobros y confirma la atención.'} />{session.corrections?.map(c => <CorrectionReview key={c.id} correction={c} session={session} collaboration={collaboration} run={run} refresh={load} busy={busy} />)}{collaboration.role === 'RECIPIENT' || session.accrualPolicy === 'ATTENDANCE_V2' ? <SessionActions origin={collaboration.role === 'ORIGIN'} session={session} collaborationId={collaboration.id} busy={busy} run={run} refresh={load} /> : null}
    </Card>)}{!error && (data.items.length > 0 || page > 0) ? <ReferralPagination page={page} hasMore={data.hasMore} loading={loading || busy} onChange={setPage} /> : null}</>;
}
