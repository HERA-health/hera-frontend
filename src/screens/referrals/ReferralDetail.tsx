import { fixedAmount, fixedLimit } from '../collaborations/agreementShare';
import { ActionsMenu } from '../../components/common/ActionsMenu';
import { DetailDialog } from '../../components/professional/patient-detail/PatientDetailPrimitives';
import { NetworkStatistics } from '../collaborations/NetworkStatistics';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatedPressable } from '../../components/common';
import Ionicons from '@expo/vector-icons/Ionicons';
import { ActivityIndicator, View, Text } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import * as Crypto from 'expo-crypto';
import * as DocumentPicker from 'expo-document-picker';
import { WorkflowButton as Button, WorkflowHeading, WorkflowColumns, WorkflowNotice, WorkflowBadge, WorkflowSelect, WorkflowHint, WorkflowDetailHeader, WorkflowFigures, workflow } from './WorkflowUI';
import { getErrorMessage } from '../../constants/errors';
import type { AppNavigationProp } from '../../constants/types';
import * as service from '../../services/referralService';
import { patientInformationLabel, ReferralCard, ReferralCheck, ReferralField, ReferralText, dateTime, money, referralStatusLabels, styles } from './ReferralElements';
import { useTheme } from '../../contexts/ThemeContext';
import { ReferralComposer } from './ReferralComposer';
import { BookingScreen } from '../booking/BookingScreen';
import { openPrivateDocument } from '../../utils/openPrivateDocument';
import { SessionInvoiceCompletionNotice } from '../../components/sessions/SessionInvoiceCompletionNotice';

const eventLabels:Record<string,string> = {CREATED:'Borrador creado',EDITED:'Borrador actualizado',SEND_WITH_AUTHORIZATION:'Enviada con autorización',FINISH_REQUESTED:'Finalización solicitada',FIRST_VIEW:'Primera lectura',FIRST_BOOKING:'Primera cita reservada',CREATE:'Borrador creado',DRAFT:'Borrador creado',EDIT:'Borrador actualizado',SEND:'Enviada',AUTHORIZE:'Autorizada',ACCEPT:'Aceptada',REJECT:'Rechazada',REQUEST_INFORMATION:'Devuelta para completar',EXPIRED:'Caducada',CANCEL:'Cancelada',FINISH:'Finalizada',WITHDRAW:'Autorización retirada',CONFIRM_ATTENDANCE:'Asistencia confirmada',UPLOAD:'Documento añadido',REMOVE:'Documento retirado'};

function patientSubtitle(detail: service.ReferralDetail) {
  const origin = detail.origin.name;
  const destination = detail.candidates.length === 1
    ? detail.candidates[0].user.name : detail.candidates.find(c => c.id === detail.recipientId)?.user.name;
  if (!destination) return 'Propuesta de ' + origin;
  const transfer = detail.purpose === 'TRANSFER';
  if (detail.status === 'PENDING_PATIENT') {
    return transfer ? `${origin} te propone continuar tu atención con ${destination}.`
      : `${origin} te propone que ${destination} también participe en tu atención.`;
  }
  if (detail.status === 'PENDING_RECIPIENT') {
    return `${origin} ha enviado la propuesta a ${destination}. Falta que confirme si puede atenderte.`;
  }
  if (detail.status === 'ACCEPTED') {
    return transfer ? `${origin} te ha derivado a ${destination}.` : `${origin} y ${destination} colaboran en tu atención.`;
  }
  return `Propuesta de ${origin} para que te atienda ${destination}.`;
}

export function ReferralDetailView({ id, access, onBack }: { id: string; access: service.ReferralAccess; onBack: () => void }) {
  const {theme} = useTheme();
  const sectionLabel = { color: theme.textPrimary, fontFamily: theme.fontSansBold, fontSize: 16, lineHeight: 22 };
  const [rejecting,setRejecting]=useState(false);
  const [closing, setClosing] = useState<'referral' | 'care' | null>(null);
  const [reasonNote,setReasonNote]=useState('');
  const [invoiceBlocked, setInvoiceBlocked] = useState(true);
  const navigation = useNavigation<AppNavigationProp>();
  const [detail, setDetail] = useState<service.ReferralDetail | null>(null); const [loading, setLoading] = useState(true); const [busy, setBusy] = useState(false);
  const [error, setError] = useState(''); const [message, setMessage] = useState(''); const [selected, setSelected] = useState('');
  const [informed, setInformed] = useState(false);
  const [adult, setAdult] = useState(false); const [coordination, setCoordination] = useState(false); const [sharing, setSharing] = useState(false);
  const [reasonCode, setReasonCode] = useState<service.ReferralDecision['reasonCode']>(); const [editing, setEditing] = useState(false); const [reproposing, setReproposing] = useState(false);
  const [booking, setBooking] = useState(false);
  const referralBooking = useMemo(() => ({ id, access: { guestSession: access.guestSession } }), [id, access.guestSession]);
  const generation = useRef(0); const mutating = useRef(false);
  const pending = useRef<{ fingerprint: string; input: service.ReferralDecision } | null>(null);
  const load = useCallback(async () => {
    const current = ++generation.current; setLoading(true); setError('');
    try { const data = await service.getReferral(id, access); if (generation.current === current) { setClosing(null); setInformed(false); setRejecting(false);setReasonNote('');setReasonCode(undefined); setDetail(data); setSelected(data.recipientId || (data.candidates.length === 1 ? data.candidates[0].id : '')); setAdult(false); setSharing(false); setCoordination(false); } }
    catch (err) { if (generation.current === current) { setDetail(null); setError(getErrorMessage(err, 'No se pudo cargar la propuesta.')); } }
    finally { if (generation.current === current) setLoading(false); }
  }, [id, access.clinicalToken, access.guestSession]);
  useEffect(() => { setClosing(null); void load(); return () => { generation.current++; }; }, [load]);
  const run = async (operation: () => Promise<unknown>, success: string) => {
    if (mutating.current) return; mutating.current = true; setBusy(true); setError(''); setMessage('');
    try { await operation(); await load(); setMessage(success); }
    catch (err) { setError(getErrorMessage(err, 'No se pudo completar. Puedes reintentar o actualizar la propuesta.')); }
    finally { setBusy(false); mutating.current = false; }
  };
  const directory = detail?.channel === 'DIRECTORY';
  const singleRecipient = detail?.candidates.length === 1;
  const decide = (action: service.ReferralDecision['action']) => {
    if (!detail) return;
    if (action === 'CONFIRM_ATTENDANCE' && invoiceBlocked) return;
    const values = { revision: detail.revision, action,
      ...(action==='FINISH' && detail.role==='ORIGIN' && detail.pauseDecision==='KEEP' ? {cancelKeptAppointments:true as const} : {}), ...(action === 'SEND' && informed ? { coordinationAuthorized:coordination, patientInformed: true as const, ...(!directory ? {authorizationOnFile:true as const} : {}) } : {}), ...(action === 'CONFIRM_ATTENDANCE' ? { sessionId: detail.milestones.confirmableSession?.id } : {}), ...(action === 'AUTHORIZE' ? { recipientId: selected, adultAndSelfDeciding: true as const, coordinationAuthorized: coordination } : {}), ...(action === 'ACCEPT' ? { competentAndAvailable: true as const } : {}), ...((action==='REJECT' || action==='REQUEST_INFORMATION') && detail.role==='RECIPIENT' && reasonNote.trim() ? {reasonNote:reasonNote.trim()} : {}), ...(action === 'REJECT' || action === 'FINISH' ? { reasonCode: detail.role === 'PATIENT' ? 'PATIENT_CHOICE' as const : reasonCode } : {}) };
    const fingerprint = JSON.stringify(values);
    if (pending.current?.fingerprint !== fingerprint) pending.current = { fingerprint, input: { ...values, commandKey: Crypto.randomUUID() } };
    const input = pending.current.input;
    void run(() => service.decideReferral(id, input, access), action === 'POSTPONE' ? 'Puedes volver a decidir antes del vencimiento.' : 'Tu decisión se ha guardado.');
  };
  const upload = async () => {
    if (!detail) return;
    try {
      const chosen = await DocumentPicker.getDocumentAsync({ type: ['application/pdf', 'image/jpeg', 'image/png'], copyToCacheDirectory: true });
      if (chosen.canceled) return;
      await run(() => service.uploadReferralDocument(id, detail.revision, chosen.assets[0], access), 'Documento incorporado al borrador.');
    } catch (err) { setError(getErrorMessage(err, 'No se pudo abrir el documento. Vuelve a seleccionarlo.')); }
  };
  const download = async (doc: service.ReferralDetail['documents'][number]) => {
    await run(async () => {
      const bytes = await service.downloadReferralDocument(id, doc.id, access);
      await openPrivateDocument(bytes, doc.id, doc.fileName, doc.mimeType);
    }, 'Documento descargado.');
  };
  if (loading && !detail) return <ActivityIndicator accessibilityLabel="Cargando propuesta" />;
  if (!detail) return <ReferralCard><ReferralText error>{error}</ReferralText><Button onPress={() => void load()}>Reintentar</Button><Button variant="ghost" onPress={onBack}>Volver</Button></ReferralCard>;
  if (directory && (detail.status === 'DRAFT' || detail.status.startsWith('PENDING'))) return <ReferralCard>
    <WorkflowHeading title="Derivación del Directorio" />
    <ReferralText>Esta derivación ya no puede continuar. Los pacientes del Directorio disponen de su propio circuito de continuidad.</ReferralText>
    {detail.role === 'ORIGIN' && <Button disabled={busy} onPress={() => decide('CANCEL')}>Cancelar propuesta</Button>}
    {detail.role === 'PATIENT' && detail.status === 'PENDING_RECIPIENT' && <Button disabled={busy} onPress={() => decide('WITHDRAW')}>Retirar autorización</Button>}
    {error && <ReferralText error>{error}</ReferralText>}
    <Button variant="outline" onPress={onBack}>Volver</Button>
  </ReferralCard>;
  if (booking && detail.recipientId) return <BookingScreen route={{ params: { specialistId: detail.recipientId } }} referralBooking={referralBooking} navigation={{ goBack: () => { setBooking(false); void load(); }, navigate: screen => { setBooking(false); if (screen === 'PublicSpecialists') navigation.navigate('PublicSpecialists'); else void load(); } }} />;
  const returned = detail.status === 'RETURNED' || (detail.status === 'REJECTED' && detail.events.some(event => event.action === 'REQUEST_INFORMATION'));
  const asking = reasonCode === 'INFORMATION_REQUIRED';
  if ((editing || reproposing) && detail.client) return <ReferralComposer clientId={detail.client.id} initial={editing ? detail : undefined} previousId={reproposing && detail.pauseDecision!=='REASSIGN' ? id : undefined} replacementForId={reproposing && detail.pauseDecision==='REASSIGN' ? id : undefined} returned={reproposing && (returned || detail.status === 'EXPIRED') ? detail : undefined} access={access} onCancel={() => { setEditing(false); setReproposing(false); }} onSaved={nextId => { setEditing(false); setReproposing(false); if (nextId === id) void load(); else navigation.navigate('Referrals', { id: nextId }); }} />;
  const reasonLabels: Record<string,string> = {CAPACITY:'Disponibilidad', COMPETENCE:'Ámbito de competencia',MODALITY:'Modalidad de atención',SPECIALIST_PROFILE:'Se necesita otro perfil profesional', OTHER:'Otro motivo', PATIENT_CHOICE:'Decisión del paciente', INFORMATION_REQUIRED:'Se necesita más información'};
  const patient = detail.role === 'PATIENT';
  const decision = patient ? undefined : detail.events.find(event => ['REJECT','REQUEST_INFORMATION','FINISH'].includes(event.action));
  const deliveries = detail.deliveries.filter(d => d.status !== 'CANCELLED');
  const transfer = detail.purpose === 'TRANSFER';
  const recipientSubtitle = directory
    ? detail.status === 'DRAFT' || detail.status === 'PENDING_PATIENT'
      ? 'Directorio HERA · El paciente debe aceptar la propuesta por correo.'
      : detail.authorizedAt && !detail.withdrawnAt
        ? 'Directorio HERA · El paciente autorizó el envío.'
        : 'Directorio HERA'
    : detail.channel === 'OWN' || detail.status === 'DRAFT'
      ? 'Cartera propia · Envío directo al colaborador.'
      : 'Destinatario de la propuesta.';
  const rejectLabel = transfer ? 'Rechazar derivación' : 'Rechazar propuesta';
  const finishLabel = transfer ? 'Finalizar derivación' : 'Finalizar caso';
  const canDecide = patient && detail.status === 'PENDING_PATIENT';
  const showInformation = !patient || !!(detail.content?.explanation || detail.content?.summary ||
    detail.content?.needs || detail.content?.transition || detail.documents.length ||
    (detail.expiresAt && detail.status.startsWith('PENDING')));
  const candidate = detail.candidates.find(c => c.id === detail.recipientId);
  const canFinish = detail.id === id && detail.status === 'ACCEPTED' && detail.role !== 'PATIENT'
    && !detail.replacementPending && (!detail.pauseDecision || detail.pauseDecision === 'KEEP');
  const careClient = canFinish && detail.role === 'ORIGIN' && detail.purpose === 'TRANSFER' ? detail.client : null;
  const openClosing = (kind: typeof closing) => {
    setError('');
    setReasonCode(undefined);
    setClosing(kind);
  };
  return <>
    <WorkflowDetailHeader title={transfer ? 'Derivación' : 'Colaboración'}
      backLabel="Volver a derivaciones" onBack={onBack}
      refresh={{ onPress: () => void load(), loading, disabled: busy }}
      subtitle={patient ? patientSubtitle(detail) : detail.role === 'RECIPIENT'
        ? [`Paciente · ${detail.client?.name || 'Acceso limitado'}`, (transfer ? 'Deriva ' : 'Propone ') + detail.origin.name,
            detail.createdAt && new Date(detail.createdAt).toLocaleDateString('es-ES', {timeZone:'Europe/Madrid'})].filter(Boolean).join(' · ')
        : 'Propuesta de ' + detail.origin.name + (detail.client ? ' · ' + detail.client.name : '')}
      action={<View style={workflow.actions}><WorkflowBadge tone={detail.pauseDecision || detail.status.startsWith('PENDING') || returned ? 'pending' : detail.status === 'ACCEPTED' ? 'success' : 'neutral'}
          label={patient && detail.status === 'PENDING_PATIENT' ? 'Pendiente de tu decisión'
            : !patient && detail.status === 'ACCEPTED' ? detail.pauseDecision ? 'En pausa' : 'Activa'
            : referralStatusLabels[returned ? 'RETURNED' : detail.status]} />
        {canFinish && <ActionsMenu context={transfer ? 'de la derivación' : 'del caso'} items={[
          {label:finishLabel, icon:'flag-outline', disabled:busy || loading, onPress:() => openClosing('referral')},
          ...(careClient ? [{label:'Cerrar mi relación asistencial', icon:'lock-closed-outline' as const,
            disabled:busy || loading, destructive:true, onPress:() => openClosing('care')}] : []),
        ]} />}
      </View>}/>
    <WorkflowColumns primaryWeight={1.22}>
    {showInformation && <View style={{ gap: 16 }}><ReferralCard><WorkflowHeading icon="document-text-outline" title="Información de la propuesta" />
      {detail.expiresAt && detail.status.startsWith('PENDING') ? <WorkflowHint>Vence el {dateTime(detail.expiresAt)}</WorkflowHint> : null}
      {detail.content ? <>
        {!patient && detail.content.reason && <View style={{ gap: 5 }}>
          <Text accessibilityRole="header" style={sectionLabel}>Motivo de la propuesta</Text>
          <WorkflowHint>{({COMPETENCE:'Ámbito de competencia',AVAILABILITY:'Disponibilidad',PREFERENCE:'Preferencia del paciente',COMPLEMENTARY:'Atención complementaria',OTHER:'Otro motivo'})[detail.content.reason]}</WorkflowHint>
        </View>}
        {!!detail.content.explanation && <ReferralText>{detail.content.explanation}</ReferralText>}
        {detail.content.needs ? <View style={{ gap: 5 }}><Text accessibilityRole="header" style={sectionLabel}>Necesidades y preferencias</Text><ReferralText>{detail.content.needs}</ReferralText></View> : null}
        {detail.content.summary ? <View style={{ gap: 5 }}><Text accessibilityRole="header" style={sectionLabel}>Resumen que se comparte</Text><ReferralText>{detail.content.summary}</ReferralText></View>
          : !patient && <ReferralText>No se incluye un resumen clínico.</ReferralText>}
        {detail.content.transition ? <View style={{ gap: 5 }}><Text accessibilityRole="header" style={sectionLabel}>Continuidad y citas pendientes</Text><ReferralText>{detail.content.transition}</ReferralText></View> : null}
      </> : <ReferralText>El acceso temporal a la información compartida ha terminado.</ReferralText>}
      {detail.documents.map(doc => <View key={doc.id} style={styles.row}><Button disabled={busy} variant="outline" onPress={() => void download(doc)}>{doc.fileName} · {Math.ceil(doc.sizeBytes / 1024)} KB</Button>{detail.role === 'ORIGIN' && detail.status === 'DRAFT' ? <Button variant="ghost" disabled={busy} onPress={() => void run(() => service.removeReferralDocument(id, doc.id, detail.revision, access), 'Documento retirado del borrador.')}>Quitar</Button> : null}</View>)}
      {detail.role === 'ORIGIN' && detail.status === 'DRAFT' && detail.agreementVersionId && <ReferralCheck label="El paciente ha autorizado el seguimiento de sus citas." checked={coordination} onChange={setCoordination} disabled={busy}/>}
      {detail.role === 'ORIGIN' && detail.status === 'DRAFT' && detail.agreementVersionId ? <ReferralCheck label={patientInformationLabel(directory, detail.economicInterest?.requiresShareDisclosure)} checked={informed} onChange={setInformed} disabled={busy} /> : null}
      {!patient && detail.patientInformedAt ? <WorkflowNotice icon="shield-checkmark-outline">Información al paciente registrada el {dateTime(detail.patientInformedAt)}.</WorkflowNotice> : null}
      {detail.role === 'ORIGIN' && detail.status === 'DRAFT' ? <View style={styles.row}><Button variant="outline" disabled={busy} onPress={() => setEditing(true)}>Editar borrador</Button><Button variant="outline" disabled={busy} onPress={() => void upload()}>Adjuntar documento</Button>{detail.agreementVersionId && <Button loading={busy} disabled={!informed} onPress={() => decide('SEND')}>{directory ? 'Enviar al paciente' : 'Enviar al colaborador'}</Button>}</View> : null}
    {detail.role === 'ORIGIN' && ['DRAFT', 'PENDING_PATIENT', 'PENDING_RECIPIENT'].includes(detail.status) ? <Button variant="ghost" disabled={busy} onPress={() => decide('CANCEL')}>Cancelar propuesta</Button> : null}
    </ReferralCard>
      {detail.role !== 'PATIENT' && detail.collaborationId ? <ReferralCard><WorkflowHeading icon="wallet-outline" title="Reparto de la colaboración" />
        {directory && <WorkflowHint>Primero se descuenta la comisión de HERA y después se reparte el resto.</WorkflowHint>}
        {detail.economicInterest && <WorkflowFigures items={[
          { label: 'Para el origen', value: detail.economicInterest.fixedFeeCents == null ? detail.economicInterest.originShareBps/100+' %' : 'Resto disponible' },
          { label: 'Por atención', value: detail.economicInterest.fixedFeeCents == null ? (10000-detail.economicInterest.originShareBps)/100+' %' : 'Hasta ' + fixedAmount(detail.economicInterest.fixedFeeCents) },
        ]} />}
        {detail.economicInterest?.fixedFeeCents != null && <WorkflowHint>{fixedLimit}</WorkflowHint>}
        {detail.agreement && <>
          <ReferralText>{detail.agreement.reciprocal ? 'Reparto de esta derivación' : 'Reparto en un sentido'} {detail.economicInterest?.number!=null ? ' · Versión '+detail.economicInterest.number : ' · Privado'}</ReferralText>
          <WorkflowHint>Liquidación {detail.agreement.settlementMode==='SESSION'?'por sesión':'mensual'} · {detail.agreement.validUntil?'Vigente hasta '+new Date(Date.parse(detail.agreement.validUntil)-1).toLocaleDateString('es-ES',{timeZone:'Europe/Madrid'}):detail.agreement.renewalMonths?'Renovación cada '+detail.agreement.renewalMonths+' meses':'Vigencia indefinida'}</WorkflowHint>
          <WorkflowHint>Base de cálculo · {(detail.agreement.accrualPolicy ?? detail.economicInterest?.accrualPolicy)==='ATTENDANCE_V2' ? 'Sesión atendida tras descuentos y antes de impuestos' : 'Base elegible cobrada'}</WorkflowHint>
        </>}
        <NetworkStatistics referralId={detail.id} onBillingMonth={month => navigation.navigate('ProfessionalBilling', { agreementId: detail.collaborationId ?? undefined, referralId: detail.id, month })} /><Button variant="secondary" glyph="wallet-outline" onPress={() => navigation.navigate('ProfessionalBilling', { agreementId: detail.collaborationId ?? undefined, referralId: detail.id })}>Ver reparto en Facturación</Button></ReferralCard> : null}
    </View>}
    <View style={{ gap: 16 }}>
    {detail.role === 'ORIGIN' ? <ReferralCard><WorkflowHeading icon="people-outline" title={singleRecipient ? "Profesional destinatario" : "Profesionales propuestos"} subtitle={singleRecipient ? recipientSubtitle : "El paciente elige entre los perfiles propuestos."} />{detail.candidates.map(profile => <View key={profile.id} style={{ gap: 6 }}><WorkflowHeading title={profile.user.name} /><WorkflowHint>{profile.specialization} · {money(profile.priceCents ?? Math.round(profile.pricePerSession * 100))} por sesión</WorkflowHint></View>)}<WorkflowNotice icon="shield-checkmark-outline">{detail.channel === 'OWN' ? 'El paciente no tiene que responder en HERA.' : 'La información solo se comparte tras la autorización del paciente.'} Esta bandeja no es un canal de urgencias.</WorkflowNotice></ReferralCard> : null}
    {patient ? <ReferralCard><ReferralText title>{singleRecipient ? (detail.status === 'ACCEPTED' ? 'Profesional que te atiende' : 'Profesional propuesto') : canDecide ? 'Elige quién recibe tu propuesta' : 'Profesionales propuestos'}</ReferralText>
      {canDecide && <ReferralText>{singleRecipient ? 'Este profesional solo recibirá la información que autorices si aceptas.' : 'Elige un profesional para autorizar el envío o rechaza la propuesta.'}</ReferralText>}
      {detail.candidates.map(c => <ReferralCard key={c.id}><ReferralText title>{c.user.name}</ReferralText><ReferralText>{c.specialization} · {money(c.priceCents ?? Math.round(c.pricePerSession * 100))} por sesión</ReferralText><Button variant="ghost" onPress={() => navigation.navigate('PublicSpecialistProfile', { profileRef: c.publicSlug || c.id })}>Ver perfil</Button>{canDecide && !singleRecipient ? <ReferralCheck checked={selected === c.id} onChange={() => setSelected(c.id)} label={`Elegir a ${c.user.name}`} disabled={busy} /> : null}</ReferralCard>)}
      {canDecide && <>
        <WorkflowHint>Para aceptar, confirma que eres mayor de edad y autoriza el envío.</WorkflowHint>
        <ReferralCheck label="Soy mayor de edad y decido por mí mismo, sin representación" checked={adult} onChange={setAdult} disabled={busy} />
        <ReferralCheck label={singleRecipient ? 'Autorizo compartir con este profesional la información de esta propuesta' : 'Autorizo enviar al profesional elegido la explicación, el resumen y los documentos que acabo de revisar'} checked={sharing} onChange={setSharing} disabled={busy} />
        <WorkflowHint>Seguimiento opcional</WorkflowHint>
        <ReferralCheck label="Autorizo comunicar al origen si he reservado y si ha ocurrido la primera atención" checked={coordination} onChange={setCoordination} disabled={busy} />
        <View style={styles.row}><Button disabled={!adult || !sharing || !selected} loading={busy} onPress={() => decide('AUTHORIZE')}>{singleRecipient ? 'Aceptar propuesta' : 'Autorizar y enviar al elegido'}</Button>{!directory && <Button variant="outline" disabled={busy} onPress={() => decide('POSTPONE')}>Decidir más tarde</Button>}<Button variant="ghost" disabled={busy} onPress={() => decide('REJECT')}>Rechazar la propuesta</Button></View>
      </>}
      {['PENDING_RECIPIENT', 'ACCEPTED'].includes(detail.status) && !detail.withdrawnAt ? <><ReferralText>Puedes retirar futuros intercambios. Una descarga previa no puede deshacerse y la documentación incorporada legítimamente a la atención puede tener que conservarse. Retirar el intercambio no cancela tus citas ni tu atención.</ReferralText><Button variant="outline" disabled={busy} onPress={() => decide('WITHDRAW')}>Retirar futuros intercambios</Button></> : null}
    </ReferralCard> : null}
    {detail.role === 'RECIPIENT' && detail.status === 'PENDING_RECIPIENT' ? <ReferralCard>
      <WorkflowHeading title="Valora el caso" icon="clipboard-outline" />
      <WorkflowHint>Al aceptar, confirmas que tienes la competencia y disponibilidad necesarias para atender este caso.</WorkflowHint>
      <Button fullWidth glyph="checkmark-circle-outline" loading={busy} onPress={() => decide('ACCEPT')}>Confirmar disponibilidad y aceptar</Button>
      <View style={workflow.actions}>
        <Button variant="outline" size="small" glyph="chatbubble-ellipses-outline" disabled={busy} onPress={() => {setError(''); setReasonNote(''); setReasonCode('INFORMATION_REQUIRED'); setRejecting(true);}}>Pedir información</Button>
        <Button variant="outline" size="small" glyph="close-circle-outline" disabled={busy} onPress={() => {setError(''); setReasonNote(''); setReasonCode(undefined); setRejecting(true);}}>{rejectLabel}</Button>
      </View>
    </ReferralCard> : null}
    {detail.status === 'ACCEPTED' ? <ReferralCard><WorkflowHeading icon="checkmark-circle-outline" title="Relación asistencial aceptada" /><ReferralText>{detail.milestones.visible ? ((detail.milestones.booked ? 'Cita reservada' : 'Sin cita registrada') + ' · ' + (detail.milestones.attended ? 'Primera atención realizada' : 'Primera atención pendiente')) : 'El paciente no ha autorizado el seguimiento de citas y atención.'}</ReferralText>{detail.role==='RECIPIENT' && detail.client && <WorkflowNotice icon="checkmark-circle-outline">{detail.client.name} ya está en Mis pacientes. Las sesiones realizadas aplicarán el reparto vigente ese día.</WorkflowNotice>}<ReferralText>El consentimiento para la atención se gestiona por separado.</ReferralText>
      {detail.bookingBlocked && <WorkflowNotice>{detail.replacementPending
        ? 'El cambio de profesional está pendiente. Podrás reservar cuando se complete la cancelación y, si procede, la devolución.'
        : 'Esta colaboración está en pausa y no admite nuevas reservas.'}</WorkflowNotice>}
      {detail.role === 'RECIPIENT' && detail.client && !detail.milestones.booked && !detail.bookingBlocked && !detail.replacementSlots?.length &&
        <Button glyph="calendar-outline" onPress={()=>navigation.navigate('ProfessionalSessions',{openCreateSession:true,referralClientId:detail.client?.id})}>Programar primera cita</Button>}
      {detail.role === 'RECIPIENT' && detail.milestones.confirmableSession ? <><ReferralText>La cita del {dateTime(detail.milestones.confirmableSession.date)} ha terminado por horario. Confirma únicamente si la atención ocurrió realmente.</ReferralText><SessionInvoiceCompletionNotice sessionId={detail.milestones.confirmableSession.id} onBlockedChange={setInvoiceBlocked} /><Button disabled={busy || invoiceBlocked} onPress={() => decide('CONFIRM_ATTENDANCE')}>Confirmar primera atención realizada</Button></> : null}
      {detail.role==='ORIGIN' && detail.pauseDecision==='REASSIGN' && detail.client && <Button onPress={()=>setReproposing(true)}>Reasignar a otro colaborador</Button>}
      {detail.role === 'PATIENT' && detail.recipientId && !detail.bookingBlocked ? <Button onPress={() => access.guestSession ? setBooking(true) : navigation.navigate('Booking', { specialistId: detail.recipientId! })}>Reservar con {candidate?.user.name || 'el profesional'}</Button> : null}
      {detail.role === 'RECIPIENT' && detail.client ? <Button variant="outline" glyph="person-outline" onPress={() => navigation.navigate('ClientProfile', { clientId: detail.client!.id, initialTab: 'clinical' })}>Abrir ficha del paciente y gestionar el consentimiento</Button> : null}
    </ReferralCard> : null}
    {canFinish && closing === 'referral' && <DetailDialog visible title={finishLabel} busy={busy} maxWidth={540}
      onClose={() => openClosing(null)}
      footer={<Button loading={busy} disabled={!reasonCode} onPress={() => decide('FINISH')}>Finalizar el caso</Button>}>
      {detail.client && <ReferralText title>{detail.client.name}</ReferralText>}
      <WorkflowHint>{detail.pauseDecision==='KEEP'
        ? detail.role==='ORIGIN' ? 'Al finalizar se cancelarán las próximas citas mantenidas, se avisará al paciente y se tramitarán las devoluciones. Para conservarlas, vuelve al caso.' : 'Si hay citas mantenidas, quien te derivó el paciente debe resolverlas antes del cierre.'
        : 'Las citas ya reservadas conservan sus condiciones. La relación asistencial continúa.'}</WorkflowHint>
      <WorkflowSelect label="Motivo de finalización" disabled={busy} value={reasonCode ?? ''}
        options={[{value:'',label:'Selecciona el motivo'}, {value:'CAPACITY',label:'Disponibilidad'},
          {value:'COMPETENCE',label:'Alcance de la atención'}, {value:'OTHER',label:'Otro motivo'}]}
        onSelect={value => setReasonCode(value || undefined)} />
      {error ? <ReferralText error>{error}</ReferralText> : null}
    </DetailDialog>}
    {careClient && closing === 'care' && <DetailDialog visible title="Cerrar mi relación asistencial" busy={busy} maxWidth={540}
      onClose={() => openClosing(null)}
      footer={<Button loading={busy} onPress={() => void run(() => service.closePrivateCare(careClient.id),
        'Tu relación asistencial se ha cerrado. La identidad del paciente y su atención con el receptor se conservan.')}>Confirmar cierre</Button>}>
      <ReferralText title>{careClient.name}</ReferralText>
      <WorkflowHint>Cierra tu relación solo cuando hayas acordado la transición. Las citas existentes se gestionan por separado.</WorkflowHint>
      {error ? <ReferralText error>{error}</ReferralText> : null}
    </DetailDialog>}
    {rejecting && detail.role==='RECIPIENT' && detail.status==='PENDING_RECIPIENT' &&
      <DetailDialog visible title={asking ? 'Pedir información' : rejectLabel} busy={busy} maxWidth={510}
        onClose={() => setRejecting(false)}
        footer={<Button disabled={asking && !reasonNote.trim()} loading={busy}
          onPress={() => decide(asking ? 'REQUEST_INFORMATION' : 'REJECT')}>
          {asking ? 'Devolver para completar' : 'Rechazar el caso'}
        </Button>}>
        {asking ? <WorkflowHint>El envío actual se cerrará. El profesional de origen podrá completar la propuesta y volver a enviarla. No incluyas datos clínicos en tu mensaje.</WorkflowHint> :
          <><WorkflowHint>El profesional de origen podrá consultar el motivo.</WorkflowHint>
          <ReferralText title>Motivo del rechazo</ReferralText>
          {([{value:'CAPACITY',label:'Sin disponibilidad'},{value:'COMPETENCE',label:'Fuera de mi competencia'},{value:'MODALITY',label:'Modalidad de atención'},{value:'SPECIALIST_PROFILE',label:'Se necesita otro perfil profesional'},{value:'OTHER',label:'Otro motivo'}] as const).map(option=><AnimatedPressable key={option.value} accessibilityRole="radio" accessibilityLabel={option.label} accessibilityState={{checked:reasonCode===option.value}} disabled={busy} onPress={()=>setReasonCode(option.value)} style={{flexDirection:'row',alignItems:'center',gap:10,padding:10,borderRadius:8,borderWidth:1,borderColor:reasonCode===option.value?theme.primary:theme.border,backgroundColor:reasonCode===option.value?theme.primaryMuted:theme.bgCard}}><Ionicons name={reasonCode===option.value?'radio-button-on':'radio-button-off'} size={18} color={theme.primary}/><ReferralText>{option.label}</ReferralText></AnimatedPressable>)}</>}
        <ReferralField label={asking ? '¿Qué información necesitas?' : 'Observaciones para el profesional (opcional)'}
          multiline value={reasonNote} onChangeText={setReasonNote} editable={!busy} maxLength={300}/>
        {!!error && <ReferralText error>{error}</ReferralText>}
      </DetailDialog>}
    {returned ? <ReferralCard>
      <WorkflowHeading title="Falta información para valorar el caso"/>
      {decision?.reasonNote && <ReferralText>{decision.reasonNote}</ReferralText>}
      <WorkflowHint>{detail.role === 'PATIENT'
        ? 'Tu especialista puede completar la propuesta. No tienes que hacer nada ahora.'
        : 'El envío se ha cerrado sin iniciar una nueva atención.'}</WorkflowHint>
      {!directory && detail.role === 'ORIGIN' && detail.client && <Button onPress={() => setReproposing(true)}>Completar propuesta</Button>}
    </ReferralCard> : null}
    {!returned && decision?.reasonNote && <ReferralCard><WorkflowHeading title="Observaciones del profesional"/><ReferralText>{decision.reasonNote}</ReferralText></ReferralCard>}
    {!returned && decision?.reasonCode && reasonLabels[decision.reasonCode] ? <ReferralText>Motivo registrado · {reasonLabels[decision.reasonCode]} · {dateTime(decision.createdAt)}</ReferralText> : null}
    {detail.client && detail.replacementSlots?.map((slot,index)=><ReferralCard key={slot.id}>
      <WorkflowHeading title={'Nueva reserva · '+(index+1)} subtitle={slot.date?'Hora anterior · '+dateTime(slot.date):'Confirma con el paciente la nueva hora y el precio.'}/>
      <Button onPress={()=>navigation.navigate('ProfessionalSessions',{openCreateSession:true,referralClientId:detail.client?.id,replacementSlot:slot})}>Confirmar nueva hora y precio</Button>
    </ReferralCard>)}
    {detail.finishedAt ? <ReferralText>Propuesta finalizada el {dateTime(detail.finishedAt)}</ReferralText> : null}
    {directory && detail.role === 'PATIENT' && !returned && detail.status === 'REJECTED' ? <ReferralCard>
      <ReferralText>La propuesta se ha cerrado. Si quieres, puedes consultar otros profesionales del Directorio.</ReferralText>
      <Button variant="outline" onPress={() => navigation.navigate('PublicSpecialists')}>Explorar el Directorio</Button>
    </ReferralCard> : !returned && ['REJECTED', 'CANCELLED', 'EXPIRED'].includes(detail.status) ? <ReferralCard><ReferralText>Esta propuesta no ha iniciado una nueva atención. El profesional de origen puede preparar otra propuesta.</ReferralText>{!directory && detail.role === 'ORIGIN' && detail.client ? <Button onPress={() => setReproposing(true)}>{detail.status === 'EXPIRED' ? 'Volver a enviar' : 'Preparar nueva propuesta'}</Button> : null}</ReferralCard> : null}
    {!patient && <ReferralCard>
      <WorkflowHeading icon="time-outline" title="Historial de la derivación"/>
      {detail.milestones.firstAppointmentAt && <WorkflowHint>Primera cita · {dateTime(detail.milestones.firstAppointmentAt)}</WorkflowHint>}
      {detail.firstViewedAt && !detail.events.some(e=>e.action==='FIRST_VIEW') && <WorkflowHint>Vista por el profesional receptor · {dateTime(detail.firstViewedAt)}</WorkflowHint>}
      <View>
        {detail.events.map((event,index) => (
          <View key={event.revision+'-'+index} style={{ flexDirection:'row', gap:12 }}>
            <View style={{ alignItems:'center' }}>
              <View style={{ width:10, height:10, borderRadius:5, marginTop:6, backgroundColor:theme.actionPrimary }} />
              {index < detail.events.length - 1 && <View style={{ width:2, flex:1, backgroundColor:theme.borderStrong, marginTop:4 }} />}
            </View>
            <View style={{ flex:1, gap:3, paddingBottom:index < detail.events.length - 1 ? 15 : 0 }}>
              <Text style={sectionLabel}>{eventLabels[event.action] ?? (event.action==='REBOOK_REQUIRED'?'Cambio de profesional solicitado':event.action==='REBOOKED'?'Nueva reserva confirmada':'Actualización')} · {event.actorName || 'HERA'}</Text>
              <WorkflowHint>{dateTime(event.createdAt)}</WorkflowHint>
            </View>
          </View>
        ))}
      </View>
    </ReferralCard>}
    {deliveries.length ? <ReferralCard><ReferralText>{deliveries.some(d => d.status === 'FAILED') ? 'No se ha podido enviar algún aviso por correo.' : deliveries.some(d => d.status !== 'SENT') ? 'Quedan avisos por correo pendientes de envío.' : 'Avisos por correo enviados.'}</ReferralText>{deliveries.some(d => d.status === 'FAILED') ? <Button variant="outline" disabled={busy} onPress={() => void run(() => service.retryReferralNotifications(id), 'Reintento de correo programado.')}>Reintentar avisos</Button> : null}</ReferralCard> : null}
    </View></WorkflowColumns>
    {message ? <ReferralText>{message}</ReferralText> : null}{!closing && error ? <ReferralText error>{error}</ReferralText> : null}
  </>;
}
