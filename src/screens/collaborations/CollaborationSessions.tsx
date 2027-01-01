import { billingService } from '../../services/billingService';
import { SessionBreakdown } from './SessionBreakdown';
import { ReferralPagination } from '../referrals/ReferralControls';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { SESSION_PAYMENTS_VISIBLE } from '../../config/sessionPayments';
import { WorkflowButton as Button, WorkflowHeader, WorkflowHeading, WorkflowEmpty, WorkflowDate, WorkflowSelect, workflow } from '../referrals/WorkflowUI';
import type { AppNavigationProp } from '../../constants/types';
import { getErrorMessage } from '../../constants/errors';
import * as service from '../../services/collaborationService';
import { getMadridDateKey, formatMadridInstant, parseMadridDateTime } from '../../utils/madridTime';
import { ReferralCard as Card, ReferralText as Text, ReferralField as Field, dateTime, money, styles } from '../referrals/ReferralElements';
import { type CollaborationRun, toCents } from './CollaborationAgreement';
import { SessionInvoiceCompletionNotice } from '../../components/sessions/SessionInvoiceCompletionNotice';

const clockOptions = (count:number) => Array.from({length:count}, (_,i) => {
  const value = String(i).padStart(2,'0');
  return {value,label:value};
});
const hours = clockOptions(24);
const minutes = clockOptions(60);

function SessionActions({ session, collaborationId, origin, busy, run, refresh }: { origin: boolean; session: service.CollaborationSession; collaborationId: string; busy: boolean; run: CollaborationRun; refresh: () => Promise<void> }) {
  const [stackActions, setStackActions] = useState(false);
  const [invoiceBlocked, setInvoiceBlocked] = useState(true);
  const needsInvoiceCheck = !origin && session.issuer !== 'ORIGIN' && !session.attendanceOutcome && (session.currentPriceCents ?? session.bookedPriceCents ?? 0) > 40000;
  const [mode, setMode] = useState<'COLLECT' | 'REFUND' | 'CORRECT_BASE' | 'ATTENDANCE' | null>(null);
  const [gross, setGross] = useState(''); const [base, setBase] = useState(''); const [serviceBase, setServiceBase] = useState(String((session.baseCents ?? session.currentPriceCents ?? session.bookedPriceCents ?? 0) / 100)); const [reference, setReference] = useState('');
  const [original, setOriginal] = useState(''); const [outcome, setOutcome] = useState<'ATTENDED' | 'PATIENT_NO_SHOW'>('ATTENDED');
  const [day, setDay] = useState(getMadridDateKey()); const [time, setTime] = useState(formatMadridInstant(new Date(), { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }));
  const price = session.currentPriceCents ?? session.bookedPriceCents;
  const outstanding = price == null ? null : Math.max(0, price - (session.netCollectedCents ?? 0));
  const sameBase = session.accrualPolicy === 'ATTENDANCE_V2' && price != null && price === session.baseCents;
  const refundable = session.movements.filter(m => m.kind === 'COLLECTION').map(m => ({
    ...m, remaining: m.grossCents + session.movements.reduce((total, entry) =>
      entry.kind === 'REFUND' && entry.originalId === m.id ? total + entry.grossCents : total, 0),
  })).filter(m => m.remaining > 0);
  const canRecord = (value: 'COLLECT' | 'REFUND' | 'CORRECT_BASE' | 'ATTENDANCE') => {
    if (value === 'ATTENDANCE') return session.canRecordAttendance !== false && session.status !== 'CANCELLED' && (!origin || !!session.attendanceOutcome);
    if (value === 'CORRECT_BASE') return !session.totalHidden;
    if (session.manualCollection === false || origin !== (session.collector === 'ORIGIN')) return false;
    return value === 'REFUND' ? refundable.length > 0
      : !session.collectionClosed && (session.accrualPolicy !== 'ATTENDANCE_V2' || outstanding !== 0);
  };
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
        action = mode === 'COLLECT' ? { action: mode, snapshotId: session.id, grossCents: toCents(gross), eligibleBaseCents: toCents(sameBase ? gross : base), serviceBaseCents: toCents(serviceBase), reference, occurredAt: instant.iso }
          : { action: mode, snapshotId: session.id, originalId: original, grossCents: toCents(gross), reference, occurredAt: instant.iso };
      }
      return service.decideFinance(collaborationId, action, key);
    })) { setMode(null); setGross(''); setBase(''); setReference(''); await refresh(); }
  };
  const actions = ([
    ['COLLECT', 'Registrar cobro', 'add-circle-outline'],
    ['REFUND', 'Registrar devolución', 'return-up-back-outline'],
    ['CORRECT_BASE', 'Corregir base', 'create-outline'],
    ['ATTENDANCE', session.attendanceOutcome ? 'Revisar asistencia' : 'Confirmar asistencia', 'checkmark-circle-outline'],
  ] as const).filter(([value]) => canRecord(value));
  if (!actions.length && !session.canIssueInvoice) return null;
  const primary = mode ?? (canRecord('ATTENDANCE') && !session.attendanceOutcome ? 'ATTENDANCE' : 'COLLECT');
  return <><View style={styles.row} onLayout={e => setStackActions(e.nativeEvent.layout.width < 430)}>
    {session.canIssueInvoice && <Button fullWidth={stackActions} size="small" glyph="document-text-outline" variant="outline" disabled={busy} onPress={()=>void run({action:'GENERATE_SESSION_INVOICE',id:session.sessionId},async()=>{
      await billingService.generateInvoiceFromSession(session.sessionId);
      await refresh();
    })}>Generar factura del paciente</Button>}
    {actions.map(([value, label, icon]) => <Button key={value} fullWidth={stackActions} size="small" glyph={icon}
      variant={primary === value ? 'primary' : 'outline'} accessibilityState={{ expanded: mode === value }} disabled={busy} onPress={() => {
      if (mode === value) return;
      setGross(value === 'COLLECT' && outstanding ? (outstanding / 100).toFixed(2).replace('.', ',') : '');
      setBase('');
      setOriginal('');
      setReference('');
      setServiceBase(String((session.baseCents ?? session.currentPriceCents ?? session.bookedPriceCents ?? 0) / 100));
      setOutcome(session.attendanceOutcome === 'PATIENT_NO_SHOW' ? 'PATIENT_NO_SHOW' : 'ATTENDED');
      setMode(value);
    }}>{label}</Button>)}</View>
    {correcting ? <Text>El otro profesional debe validar el cambio para aplicar el ajuste.</Text> : null}
    {mode ? <Card style={{ padding: 0, borderWidth: 0, paddingTop: 6 }}><WorkflowHeading icon="receipt-outline" title={mode === 'COLLECT' ? 'Cobro externo del paciente' : mode === 'REFUND' ? 'Devolución vinculada al cobro original' : mode === 'CORRECT_BASE' ? 'Corrección de la base del servicio' : 'Resultado de la atención'} />
      {mode === 'ATTENDANCE' && outcome === 'ATTENDED' && needsInvoiceCheck ? <SessionInvoiceCompletionNotice sessionId={session.sessionId} onBlockedChange={setInvoiceBlocked} /> : null}
      {mode === 'COLLECT' || mode === 'REFUND' ? <><View style={workflow.fieldRow}><View style={workflow.field}><Field label="Importe recibido o devuelto, incluidos impuestos (€)" keyboardType="decimal-pad" value={gross} onChangeText={setGross} /></View><View style={workflow.field}><WorkflowDate label="Fecha del movimiento" value={day} onChangeText={setDay} disabled={busy} /></View></View><View style={workflow.filterbar}><View style={{ flex: 1, minWidth: 106 }}><WorkflowSelect disabled={busy} label="Hora de Madrid" value={time.slice(0,2)} options={hours} onSelect={hour => setTime(hour + time.slice(2))} /></View><View style={{ flex: 1, minWidth: 106 }}><WorkflowSelect disabled={busy} label="Minutos" value={time.slice(3)} options={minutes} onSelect={minute => setTime(time.slice(0,3) + minute)} /></View></View></> : null}
      {mode === 'COLLECT' && <>
        {!sameBase && <Field label="Parte del cobro que corresponde a base, sin impuestos (€)" keyboardType="decimal-pad" value={base} onChangeText={setBase} />}
        {outstanding != null && <Text>Quedan {money(outstanding)} por cobrar. Si has recibido solo una parte, indica ese importe.</Text>}
      </>}
      {(mode === 'COLLECT' && !sameBase) || mode === 'CORRECT_BASE' ? <Field label="Base total del servicio tras descuentos, excluidos impuestos (€)" keyboardType="decimal-pad" value={serviceBase} onChangeText={setServiceBase} /> : null}
      {mode === 'REFUND' ? <WorkflowSelect label="Cobro original *" value={original} options={[{ value: '', label: 'Selecciona el cobro que devuelves' }, ...refundable.map(m => ({ value: m.id, label: `${dateTime(m.occurredAt)} · ${money(m.remaining)} disponibles · ${m.reference}` }))]} onSelect={value => { if (!busy) setOriginal(value); }} /> : null}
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
    <Text>{correction.kind === 'ATTENDANCE'
      ? outcome(correction.previousOutcome) + ' → ' + outcome(correction.proposedOutcome)
      : session.totalHidden
        ? 'Tu importe por atención · ' + (correction.previousRecipientCents == null ? 'Pendiente' : money(correction.previousRecipientCents)) + ' → ' + money(correction.proposedRecipientCents ?? 0)
        : (correction.previousBaseCents === null ? 'Sin base' : money(correction.previousBaseCents)) + ' → ' + money(correction.proposedBaseCents ?? 0)}</Text>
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
  return <><WorkflowHeader title="Sesiones y cobros"
    subtitle={SESSION_PAYMENTS_VISIBLE
      ? 'Los pagos online se registran automáticamente. Registra aquí solo los cobros y devoluciones realizados fuera de HERA.'
      : 'Registra aquí los cobros y devoluciones realizados fuera de HERA.'} />
    {loading ? <ActivityIndicator accessibilityLabel="Cargando sesiones" /> : null}{error ? <><Text error>{error}</Text><Button onPress={() => void load()}>Reintentar</Button></> : null}
    {!loading && !error && !data.items.length ? <WorkflowEmpty icon="calendar-outline" title="Aún no hay sesiones" description="Las nuevas reservas de pacientes incorporados aparecerán aquí. Podrás consultar su elegibilidad y los importes declarados." /> : null}
    {data.items.map(session => (
      <Card key={session.id}>
        <SessionBreakdown session={session} collaboration={collaboration}
          onOpenCase={() => navigation.navigate('Referrals', { id: session.referralId })} />
        {session.corrections?.map(c => <CorrectionReview key={c.id} correction={c} session={session}
          collaboration={collaboration} run={run} refresh={load} busy={busy} />)}
        {(collaboration.role === 'RECIPIENT' || session.accrualPolicy === 'ATTENDANCE_V2') &&
          <SessionActions origin={collaboration.role === 'ORIGIN'} session={session} collaborationId={collaboration.id}
            busy={busy} run={run} refresh={load} />}
      </Card>
    ))}
    {!error && (data.hasMore || page > 0) && <ReferralPagination page={page} hasMore={data.hasMore}
      loading={loading || busy} onChange={setPage} />}
  </>;
}
