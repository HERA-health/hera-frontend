import { ParticipantName, ProposalRecipient } from './ProfessionalIdentity';
import { ResumeAgreement, SuspendAgreementDialog } from './AgreementPause';
import { ActionsMenu } from '../../components/common/ActionsMenu';
import { DetailDialog } from '../../components/professional/patient-detail/PatientDetailPrimitives';
import {fixedLimit} from './agreementShare';
import { HistoricalConditions, VersionDetails } from './VersionDetails';
import {TermsDirection,TermsModel,TermsSplit,TermsValidity,TermsModalities,TermsSummary,emptyTerms,draftIssue,s as termStyles} from './NetworkTermsEditor';
import type {AgreementDraft} from '../../services/professionalNetworkService';
import { useCollaborationClock } from './useCollaborationClock';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { WorkflowSelect, WorkflowButton as Button, WorkflowHeading, WorkflowColumns, WorkflowNotice, WorkflowBadge, WorkflowDate, WorkflowHint, WorkflowDisclosure, workflow } from '../referrals/WorkflowUI';
import { readDraft, saveDraft } from '../../services/professionalNetworkService';
import * as service from '../../services/collaborationService';
import { ReferralCard as Card, ReferralText as Text, ReferralField as Field, ReferralCheck as Check, dateTime, styles } from '../referrals/ReferralElements';
import { getMadridDateKey, parseMadridDateTime } from '../../utils/madridTime';


export type CollaborationRun = (values: unknown, operation: (commandKey: string) => Promise<unknown>, onError?: (message: string) => void) => Promise<boolean>;
export const toCents = (value: string) => {
  if (!/^\d+(?:[.,]\d{1,2})?$/.test(value.trim())) throw new Error('Escribe un importe positivo con un máximo de dos decimales.');
  const [whole, fraction = ''] = value.trim().replace(',', '.').split('.');
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  if (!Number.isSafeInteger(cents) || cents > 100_000_000) throw new Error('El importe supera el límite permitido.');
  return cents;
};
const dateValue = (value: string, end = false) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error('Selecciona una fecha del calendario.');
  const date = new Date(`${value}T12:00:00Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) throw new Error('Revisa la fecha.');
  if (end) date.setUTCDate(date.getUTCDate() + 1);
  const parsed = parseMadridDateTime(end ? date.toISOString().slice(0, 10) : value, '00:00');
  if (!parsed) throw new Error('Revisa la fecha en el calendario de Madrid.');
  return parsed.iso;
};
function termsFromVersion(initial: service.CollaborationVersion): AgreementDraft {
    return {...emptyTerms(), share:initial.fixedFeeCents == null ? String(initial.originShareBps/100) : '',
      model:initial.fixedFeeCents == null ? 'PERCENT' : 'FIXED',
      fixedFee:initial.fixedFeeCents == null ? '' : String(initial.fixedFeeCents / 100).replace('.', ','),
      from:getMadridDateKey(new Date(initial.validFrom)),until:initial.validUntil ? getMadridDateKey(new Date(Date.parse(initial.validUntil)-1)) : '',
      online:initial.sessionTypes.includes('VIDEO_CALL'),inPerson:initial.sessionTypes.includes('IN_PERSON'),phone:initial.sessionTypes.includes('PHONE_CALL'),
      settlement:initial.settlementMode,duration:initial.validUntil ? 'FIXED' : initial.renewalMonths ? 'RENEW':'OPEN',
      renewalMonths:initial.renewalMonths ?? 12};
}

const confirmationLabel = 'Actúo como profesional autónomo habilitado y confirmo que el reparto, la vigencia y las demás condiciones coinciden con lo acordado.';

export function CollaborationTermsForm({ allowDirection, reviewing, onReview, initial, savedTerms, busy, onSubmit, onCancel, introduction, draftLink, partnerName, partnerEmail }: { allowDirection?: boolean; reviewing?: boolean; onReview?: (review:boolean) => void; partnerName?:string; partnerEmail?:string; draftLink?: string; savedTerms?: AgreementDraft; introduction?: React.ReactNode; initial?: service.CollaborationVersion; busy: boolean; onSubmit: (terms: service.CollaborationTerms) => Promise<void>; onCancel: (draft: AgreementDraft) => void }) {
  const [d,setDraft] = useState<AgreementDraft>(() => {
    return initial ? {...termsFromVersion(initial), direction: allowDirection ? initial.proposalDirection : undefined} : savedTerms ?? emptyTerms();
  });
  const {share,from,until,online,inPerson,phone,settlement} = d;
  const territory = 'ES';
  const [attested, setAttested] = useState(false); const [error, setError] = useState('');
  const [configuration, setConfiguration] = useState<Awaited<ReturnType<typeof service.getConfiguration>>>([]);
  const [draftState, setDraftState] = useState<'loading' | 'ready' | 'error'>(draftLink ? 'loading' : 'ready');
  const [draftAttempt, setDraftAttempt] = useState(0);
  const [savingDraft, setSavingDraft] = useState(false);
  const [draftMessage, setDraftMessage] = useState('');
  useEffect(() => {
    if (!draftLink) return;
    let active = true;
    setDraftState('loading');
    void readDraft(draftLink).then(d => {
      if (!active) return;
      if (d) setDraft({...emptyTerms(),...d,duration:d.duration ?? 'FIXED'});
      setDraftState('ready');
    }).catch(() => { if (active) setDraftState('error'); });
    return () => { active = false; };
  }, [draftLink, draftAttempt]);
  const [configAttempt, setConfigAttempt] = useState(0);
  const [configurationLoading, setConfigurationLoading] = useState(true);
  useEffect(() => { let active = true; setConfigurationLoading(true); void service.getConfiguration().then(data => { if (active) { setConfiguration(data); setError(''); } }).catch(() => { if (active) setError('No se pudieron cargar las opciones de colaboración.'); }).finally(() => { if (active) setConfigurationLoading(false); }); return () => { active = false; }; }, [configAttempt]);
  const options = configuration.find(entry => entry.territory === territory && (entry.accrualPolicy === 'ATTENDANCE_V2' || entry.accrualPolicy === 'COLLECTION_V1'));

  const change = (patch:Partial<AgreementDraft>) => {
    setAttested(false);
    if (options) setError('');
    setDraft(old=>({...old,...patch}));
  };
  const editingTerms = !!onReview && !reviewing;
  const save = async () => {
    setError('');
    try {
      if (!options || (!editingTerms && !attested)) throw new Error('Revisa y confirma las condiciones.');
      const issue = draftIssue(d); if (issue) throw new Error(issue);
      const fixedFeeCents = d.model === 'FIXED' ? toCents(d.fixedFee ?? '') : undefined;
      const originShareBps = fixedFeeCents == null ? toCents(share) : 0;
      const validFrom = dateValue(from);
      const validUntil = d.duration === 'FIXED' ? dateValue(until, true) : null;
      if (validUntil && validUntil <= validFrom) throw new Error('El fin debe ser posterior al inicio.');
      if (editingTerms) { onReview(true); return; }
      const sessionTypes: service.CollaborationTerms['sessionTypes'] = [];
      if (online) sessionTypes.push('VIDEO_CALL');
      if (inPerson) sessionTypes.push('IN_PERSON');
      if (phone) sessionTypes.push('PHONE_CALL');
      await onSubmit({
        ...(allowDirection && d.direction && { proposalDirection: d.direction }),
        ...(fixedFeeCents != null && { fixedFeeCents }),
        ...(options.accrualPolicy === 'ATTENDANCE_V2' && { settlementMode: settlement }),
        accrualPolicy: options.accrualPolicy,
        renewalMonths: d.duration === 'RENEW' ? d.renewalMonths ?? 12 : null,
        territory, originShareBps, validFrom, validUntil, sessionTypes,
        autonomousAndAuthorized: true, technicalTermsConfirmed: true,
      });
    } catch (err) { setError(err instanceof Error ? err.message : 'Revisa los datos.'); }
  };
  if (draftState === 'loading') return <ActivityIndicator accessibilityLabel="Cargando borrador" />;
  if (draftState === 'error') return <Card><Text error>No se pudo abrir el borrador.</Text><Button onPress={() => setDraftAttempt(n => n + 1)}>Reintentar</Button><Button onPress={() => onCancel(d)}>Volver</Button></Card>;
  const controls = {d,change,disabled:busy};
  const content = <View style={{gap:14}}>
    {introduction}
    {!reviewing && <>
    {allowDirection && <Card style={termStyles.card}>
      <WorkflowHeading icon="people-outline" title="Tipo de colaboración"/>
      <TermsDirection {...controls}/>
    </Card>}
    <Card style={termStyles.card}><WorkflowHeading icon="swap-horizontal-outline" title="Reparto económico"
      subtitle="Comprobad que las normas de ambas profesiones permiten el reparto que queréis pactar."/>
      {!allowDirection && <WorkflowHint>Tú derivas pacientes y {partnerName ? <ParticipantName>{partnerName}</ParticipantName> : 'el otro profesional'} los atiende.</WorkflowHint>}
      <TermsModel {...controls}/>
      <TermsSplit {...controls}/>
      {options && <View style={termStyles.row}>
        <View style={termStyles.field}>
          <WorkflowHeading title="Base de cálculo"/>
          <WorkflowHint>{options.accrualPolicy === 'ATTENDANCE_V2'
            ? 'Importe de la sesión atendida tras descuentos y antes de impuestos. En el Directorio se descuenta primero la comisión de HERA.'
            : 'Solo se tiene en cuenta la base cobrada de las sesiones elegibles.'}</WorkflowHint>
        </View>
        <View style={termStyles.field}>
          {options.accrualPolicy === 'ATTENDANCE_V2'
            ? <WorkflowSelect label="Liquidación" disabled={busy} value={settlement ?? 'MONTHLY'}
                options={[{value:'MONTHLY',label:'Mensual'},{value:'SESSION',label:'Por sesión'}]}
                onSelect={settlement => change({settlement})}/>
            : <WorkflowHint>Liquidación mensual sobre base cobrada.</WorkflowHint>}
        </View>
      </View>}
    </Card>
    <Card style={termStyles.card}><WorkflowHeading icon="calendar-outline" title="Vigencia"/><TermsValidity {...controls}/></Card>
    <Card style={termStyles.card}><WorkflowHeading icon="videocam-outline" title="Modalidades de consulta"/>
      <TermsModalities {...controls}/>
    </Card>
    </>}
    {configurationLoading ? <ActivityIndicator accessibilityLabel="Cargando opciones de colaboración" /> :
      !options && <><Text error>{error || 'No hay opciones de colaboración disponibles para tu perfil.'}</Text>
        <Button variant="outline" onPress={() => setConfigAttempt(value => value + 1)}>Reintentar</Button></>}
    {editingTerms ? <>
      {options && !!error && <Text error>{error}</Text>}
      <View style={workflow.footer}>
        <Button variant="ghost" disabled={busy} onPress={() => onCancel(d)}>Volver</Button>
        <Button disabled={!options || busy} onPress={() => void save()}>Revisar condiciones</Button>
      </View>
    </> : <Card style={termStyles.card}>
      <WorkflowHeading icon="checkmark-circle-outline" title="Confirmar condiciones" />
      {d.direction === 'BOTH' && <WorkflowHint>Una confirmación activa los dos sentidos, con liquidaciones independientes.</WorkflowHint>}
      {reviewing && d.model === 'FIXED' && <WorkflowHint>{fixedLimit}</WorkflowHint>}
      <WorkflowHint>Cuando ambos confirméis esta versión, podréis adjuntar vuestro propio PDF privado. El archivo es opcional y no modifica los cálculos.</WorkflowHint>
      <Check checked={attested} disabled={!options || busy} onChange={setAttested} label={confirmationLabel} />
      {options && error ? <Text error>{error}</Text> : null}
      {draftLink ? <><Button variant="outline" disabled={busy || savingDraft} onPress={async () => {
        setSavingDraft(true); setError(''); setDraftMessage('');
        try { await saveDraft(draftLink, d); setDraftMessage('Borrador guardado. Puedes retomarlo desde la ficha del colaborador.'); }
        catch { setError('No se pudo guardar el borrador. Reintenta.'); } finally { setSavingDraft(false); }
      }}>Guardar borrador</Button>{draftMessage ? <Text>{draftMessage}</Text> : null}</> : null}
      {partnerEmail && !draftLink && <ProposalRecipient name={partnerName} email={partnerEmail} />}
      <WorkflowHint>La otra persona podrá confirmar, pedir cambios o rechazar la propuesta.</WorkflowHint>
      <View style={workflow.actionEnd}>
        <Button variant="ghost" disabled={busy || savingDraft} onPress={() => { if (!onReview) return onCancel(d); setAttested(false); setError(''); onReview(false); }}>Volver</Button>
        <Button loading={busy} disabled={!options || !attested || savingDraft} onPress={() => void save()}>{partnerEmail && !draftLink ? 'Enviar propuesta' : 'Proponer condiciones'}</Button>
      </View>
    </Card>}</View>;
  const summary = <View style={{gap:12}}>{options && <TermsSummary d={d} name={partnerName} email={reviewing ? undefined : partnerEmail} accrualPolicy={options.accrualPolicy}/>}
      <WorkflowNotice icon="shield-checkmark-outline">El reparto se aplicará cuando ambos confirméis las mismas condiciones y llegue la fecha de inicio.</WorkflowNotice></View>;
  return reviewing ? <WorkflowColumns primaryWeight={0.75}>{summary}{content}</WorkflowColumns>
    : <WorkflowColumns primaryWeight={2.25}>{content}{summary}</WorkflowColumns>;
}

export function CollaborationAgreement({ collaboration, busy, run, onOpen }: { collaboration: service.Collaboration; busy: boolean; run: CollaborationRun; onOpen?: (id: string) => void }) {
  const [editing, setEditing] = useState<{
    kind: 'version' | 'restart';
    source?: service.CollaborationVersion;
    revision: number;
  } | null>(null);
  const [attested, setAttested] = useState(false);
  const [reason, setReason] = useState('');
  const [changeReason, setChangeReason] = useState('');
  const [requesting, setRequesting] = useState(false);
  const [cutOff, setCutOff] = useState('');
  const [management, setManagement] = useState<'suspend' | 'terminate' | 'reschedule' | null>(null);
  const [managementError, setManagementError] = useState('');
  useEffect(() => {
    setAttested(false); setRequesting(false); setChangeReason(''); setReason('');
    setEditing(null);
  }, [collaboration.versions[0]?.id, collaboration.changeRequest?.kept, collaboration.terminatedAt]);
  const mutate = async (action: service.AgreementAction) => run(action, key => service.decideCollaboration(collaboration.id, action, key));
  const isOrigin = collaboration.role === 'ORIGIN';
  const now = useCollaborationClock([collaboration.terminatedAt, ...collaboration.versions.flatMap(v => [v.validFrom, v.validUntil])]);
  const expired = (v: service.CollaborationVersion) => !!v.validUntil && Date.parse(v.validUntil) <= now;
  const target = collaboration.versions.find(v => v.status === 'PROPOSED' && !expired(v))
    ?? collaboration.versions.find(v => v.status === 'ACCEPTED' && Date.parse(v.validFrom) <= now && !expired(v));
  const review = collaboration.changeRequest?.versionId === target?.id ? collaboration.changeRequest : null;
  const waiting = !!review && !review.kept;
  const scheduled = !!collaboration.terminatedAt && Date.parse(collaboration.terminatedAt) > now;
  const ended = !!collaboration.terminatedAt && !scheduled;
  const canChangeEnd = scheduled && collaboration.terminatedBy === (isOrigin ? collaboration.origin.id : collaboration.recipient.id);
  const accepted = collaboration.versions.some(v => v.status === 'ACCEPTED');
  const canSuspend = accepted && !collaboration.suspendedAt && !collaboration.terminatedAt;
  const openManagement = (action: typeof management) => {
    setReason('');
    setManagementError('');
    setCutOff(action === 'reschedule' && collaboration.terminatedAt ? getMadridDateKey(new Date(collaboration.terminatedAt)) : '');
    setManagement(action);
  };
  useEffect(() => { setManagement(null); }, [collaboration.id, collaboration.revision, collaboration.terminatedAt]);
  const submitManagement = async (values: service.AgreementAction) => {
    setManagementError('');
    const saved = await run(values, key => {
      const action = values.action === 'RESCHEDULE_TERMINATION' || values.action === 'TERMINATE'
        ? { ...values, cutOff: dateValue(values.cutOff) } : values;
      return service.decideCollaboration(collaboration.id, action, key);
    }, setManagementError);
    if (saved) setManagement(null);
  };
  const editVersion = (source: service.CollaborationVersion) =>
    setEditing({ kind: 'version', source, revision: collaboration.revision });
  if (editing && editing.revision !== collaboration.revision) {
    return <Card>
      <WorkflowNotice>La colaboración ha cambiado mientras editabas. Revisa las condiciones actualizadas antes de volver a proponer cambios.</WorkflowNotice>
      <Button onPress={() => setEditing(null)}>Ver condiciones actualizadas</Button>
    </Card>;
  }
  if (editing) {
    const restart = editing.kind === 'restart';
    return <CollaborationTermsForm
      allowDirection={!!collaboration.proposalLink}
      partnerName={collaboration.recipient.name}
      initial={editing.source}
      busy={busy}
      introduction={restart && <WorkflowHint>Revisa las condiciones y la nueva vigencia. Tu colaborador deberá confirmarlas. Se conservan las liquidaciones anteriores. Los pacientes no se trasladan automáticamente.</WorkflowHint>}
      onCancel={() => setEditing(null)}
      onSubmit={async version => {
        if (restart && collaboration.terminatedAt) {
          const action: service.AgreementAction = { action:'RESTART', expectedCutOff:collaboration.terminatedAt, version };
          if (await run(action, async key => {
            const result = await service.decideCollaboration(collaboration.id, action, key);
            onOpen?.(result.id);
          })) setEditing(null);
        } else if (await mutate({action:'VERSION', version, revision: editing.revision})) setEditing(null);
      }}
    />;
  }
  const changingEnd = management === 'reschedule' && canChangeEnd;
  const schedulingEnd = management === 'terminate' && !collaboration.terminatedAt;
  const suspending = management === 'suspend' && canSuspend;
  const partner = isOrigin ? collaboration.recipient.name : collaboration.origin.name;
  const actions = !collaboration.proposalLink && !collaboration.terminatedAt && <ActionsMenu context="de la colaboración" items={[
    ...(canSuspend ? [{label:'Suspender nuevas derivaciones', icon:'pause-circle-outline' as const, disabled:busy, onPress:() => openManagement('suspend')}] : []),
    {label:'Finalizar colaboración económica', icon:'flag-outline', disabled:busy, destructive:true, onPress:() => openManagement('terminate')},
  ]} />;
  const versions = collaboration.versions;
  const current = versions.find(v => v.status === 'ACCEPTED' && Date.parse(v.validFrom) <= now && !expired(v));
  const pending = target?.status === 'PROPOSED' && !collaboration.terminatedAt ? target : null;
  const future = versions.find(v => v.status === 'ACCEPTED' && Date.parse(v.validFrom) > now);
  const primary = pending ?? current ?? future ?? versions[0];
  const visible = versions.filter(v => v === primary || v === current || (v === future && !ended));
  const history = versions.filter(v => !visible.includes(v));
  const versionStatus = (v: service.CollaborationVersion) => {
    if (v.status === 'REJECTED') return 'Propuesta rechazada';
    if (v.status === 'SUPERSEDED') return 'Propuesta sustituida';
    if (v.status === 'PROPOSED') return expired(v) ? 'Propuesta caducada'
      : v.needsReissue ? 'Requiere actualización' : waiting ? 'Cambios solicitados'
      : isOrigin ? 'Pendiente de confirmación' : 'Pendiente de tu respuesta';
    if (ended) return 'Finalizada';
    if (expired(v)) return 'Fuera de vigencia';
    if (Date.parse(v.validFrom) > now) return 'Inicio programado';
    if (v !== current) return 'Versión anterior';
    return collaboration.suspendedAt ? 'En pausa' : 'Vigente';
  };
  const confirmationTimes = (v: service.CollaborationVersion) => <View style={{gap:4}}>
    <WorkflowHint><ParticipantName>{collaboration.origin.name}</ParticipantName> · {dateTime(v.originAcceptedAt)}</WorkflowHint>
    {v.recipientAcceptedAt && <WorkflowHint><ParticipantName>{collaboration.recipient.name}</ParticipantName> · {dateTime(v.recipientAcceptedAt)}</WorkflowHint>}
  </View>;
  return <>
    {collaboration.terminatedAt && <Card>
      <WorkflowBadge label={scheduled ? 'Finalización programada' : 'Colaboración finalizada'} />
      <Text>No se admiten nuevas incorporaciones. {scheduled ? 'El reparto terminará el' : 'El reparto terminó el'} {dateTime(collaboration.terminatedAt)}. {collaboration.terminationReason}</Text>
      <Text>Las sesiones anteriores al cierre conservan sus condiciones. Puedes seguir revisando facturas y registrando los cobros pendientes.</Text>
      {canChangeEnd && <Button variant="outline" disabled={busy} onPress={() => openManagement('reschedule')}>Cambiar o cancelar finalización</Button>}
      {ended && collaboration.successorId && onOpen ? <Button onPress={() => onOpen(collaboration.successorId!)}>Abrir nuevo acuerdo</Button> : ended && isOrigin && onOpen ? <Button onPress={() => {
        const previous = current ?? versions.find(v => v.status === 'ACCEPTED') ?? versions[0];
        setEditing({kind:'restart', revision:collaboration.revision, source:previous && {
          ...previous, validFrom:new Date().toISOString(), validUntil:new Date(Date.now()+365*86400000).toISOString(),
        }});
      }}>Volver a colaborar</Button> : null}
      {scheduled && !canChangeEnd ? <WorkflowHint>La fecha de cierre fue comunicada por tu colaborador. Si necesitáis cambiarla, pídele que la actualice antes de que llegue.</WorkflowHint> : null}
    </Card>}
    {accepted && collaboration.suspendedAt && !collaboration.terminatedAt && <Card>
      <WorkflowBadge label="Acuerdo en pausa" tone="pending" />
      <WorkflowHint>Los casos actuales mantienen sus condiciones. La reactivación requiere la conformidad de ambos profesionales.</WorkflowHint>
      <ResumeAgreement id={collaboration.id} revision={collaboration.revision} partner={partner} busy={busy} run={run}
        request={!collaboration.resumeRequestedBy ? null : collaboration.resumeRequestedBy === (isOrigin ? collaboration.origin.id : collaboration.recipient.id) ? 'SELF' : 'PARTNER'} />
    </Card>}
    {target && !collaboration.terminatedAt && (waiting || review?.kept) && <Card>
      {waiting ? <>
        <WorkflowHeading title="Modificaciones solicitadas" subtitle={'Versión ' + target.number} />
        <Text>{review?.reason}</Text>
        {isOrigin ? <View style={styles.row}>
          <Button disabled={busy} onPress={() => editVersion(target)}>Revisar condiciones</Button>
          {!target.needsReissue && <Button variant="outline" disabled={busy} onPress={() => void mutate({ action:'KEEP_TERMS', versionId:target.id, revision:collaboration.revision })}>Mantener condiciones</Button>}
        </View> : <WorkflowHint><ParticipantName>{partner}</ParticipantName> debe responder. {accepted ? 'Las condiciones vigentes se mantienen.' : 'Aún no se han confirmado las condiciones.'}</WorkflowHint>}
      </> : <>
        {review?.kept && <WorkflowHint><ParticipantName>{collaboration.origin.name}</ParticipantName> ha decidido mantener las condiciones de la versión {target.number}.</WorkflowHint>}
      </>}
    </Card>}
    {versions[0]?.status === 'REJECTED' && primary !== versions[0] && <WorkflowNotice>
      Última propuesta rechazada. {versions[0].responseReason} Las condiciones vigentes se mantienen.
    </WorkflowNotice>}
    {!versions.length && actions}
    {visible.map(version => {
      const first = primary === version;
      const isProposal = pending === version;
      const canPropose = first && isOrigin && !collaboration.terminatedAt && !waiting;
      return <Card key={version.id}>
        <View style={workflow.footer}>
          <View style={[styles.row, {maxWidth:'100%'}]}>
            <Text title>{isProposal ? 'Reparto propuesto' : 'Reparto por sesión'}</Text>
            {(!isProposal || !collaboration.proposalLink || version.needsReissue) &&
              <WorkflowBadge label={versionStatus(version)} tone={isProposal ? 'pending' : current === version && !ended && !collaboration.suspendedAt ? 'success' : 'neutral'} />}
          </View>
          {(canPropose || (first && actions)) && <View style={[styles.row, {maxWidth:'100%'}]}>
            {canPropose && <Button variant="outline" size="small" disabled={busy} onPress={() => editVersion(version)}>
              {version.needsReissue ? 'Actualizar propuesta' : version.status === 'REJECTED' || expired(version) ? 'Preparar nueva propuesta' : 'Proponer cambios'}
            </Button>}
            {first && actions}
          </View>}
        </View>
        {isProposal && version.needsReissue && <WorkflowNotice>Esta propuesta utilizaba el modelo anterior. {isOrigin ? 'Revisa y envía de nuevo las condiciones para que la otra persona pueda confirmarlas.' : 'Pide al otro profesional que envíe las condiciones actualizadas.'}</WorkflowNotice>}
        <VersionDetails collaboration={collaboration} version={version} busy={busy} run={run}
          allowUpload={version.status === 'ACCEPTED' && !ended} />
        {version.status === 'ACCEPTED' && <View style={workflow.footer}>
          <WorkflowHint>Condiciones confirmadas por ambos · Versión {version.number}</WorkflowHint>
          <WorkflowDisclosure title={version.historical ? 'historial de la versión' : 'confirmaciones'}>
            {confirmationTimes(version)}
            <HistoricalConditions version={version}/>
          </WorkflowDisclosure>
        </View>}
        {!isOrigin && target?.id === version.id && !waiting && !collaboration.terminatedAt && (requesting ? <>
          <Field label="¿Qué quieres que revise el otro profesional?" multiline maxLength={500} value={changeReason} onChangeText={setChangeReason} editable={!busy} />
          <WorkflowHint>Solo se comparte con <ParticipantName>{partner}</ParticipantName>. No incluyas datos de pacientes.</WorkflowHint>
          <View style={styles.row}>
            <Button disabled={busy || !changeReason.trim()} onPress={() => void mutate({action:'REQUEST_CHANGES', versionId:target.id, revision:collaboration.revision, reason:changeReason.trim()})}>Enviar solicitud</Button>
            <Button variant="ghost" disabled={busy} onPress={() => setRequesting(false)}>Cancelar</Button>
          </View>
        </> : <Button size="small" variant="outline" disabled={busy} onPress={() => {setAttested(false);setRequesting(true);}}>Solicitar modificaciones</Button>)}
        {!isOrigin && isProposal && !waiting && !requesting && <>
          {!version.needsReissue && <>
            {collaboration.proposalLink && <WorkflowHint>Al confirmar, os incorporaréis a «Mi red».</WorkflowHint>}
            <WorkflowHint>El PDF privado es opcional. Podréis adjuntarlo una vez confirmadas las condiciones.</WorkflowHint>
            <Check checked={attested} disabled={busy} onChange={setAttested} label={confirmationLabel} />
            <Button loading={busy} disabled={!attested} onPress={() => void mutate({
              action: 'ACCEPT_VERSION', versionId: version.id, autonomousAndAuthorized: true, technicalTermsConfirmed: true,
              ...(version.fixedFeeCents != null && { fixedFeeCents: version.fixedFeeCents }),
              ...(version.proposalDirection && version.proposalDirection !== 'SEND' && { proposalDirection: version.proposalDirection }),
            })}>Confirmar condiciones</Button>
          </>}
          <WorkflowDisclosure title="opciones de rechazo">
            <Field label="Motivo del rechazo" value={reason} onChangeText={setReason} multiline maxLength={2000}
              hint="El otro profesional podrá leerlo. No incluyas datos de pacientes." />
            <Button variant="outline" disabled={busy || !reason.trim()} onPress={() => void mutate({ action: 'REJECT_VERSION', versionId: version.id, reason })}>
              Rechazar propuesta
            </Button>
          </WorkflowDisclosure>
        </>}
      </Card>;
    })}
    {history.length > 0 && <Card>
      <WorkflowDisclosure title={`historial de cambios (${history.length})`}>
        {history.map(v => <WorkflowDisclosure key={v.id} title={`versión ${v.number} · ${versionStatus(v)}`}>
          {confirmationTimes(v)}
          <HistoricalConditions version={v}/>
          <VersionDetails collaboration={collaboration} version={v} busy={busy} run={run} allowUpload={false}/>
        </WorkflowDisclosure>)}
      </WorkflowDisclosure>
    </Card>}
    {suspending && <SuspendAgreementDialog partner={partner} busy={busy} run={run} onClose={() => openManagement(null)}
      agreements={[{ id: collaboration.id, revision: collaboration.revision, outgoing: isOrigin }]} />}
    {(schedulingEnd || changingEnd) && <DetailDialog visible busy={busy} maxWidth={610}
      title={changingEnd ? 'Cambiar o cancelar finalización' : 'Finalizar colaboración económica'}
      onClose={() => openManagement(null)}>
      <Text title>{partner}</Text>
      <WorkflowDate label={changingEnd ? 'Nueva fecha de finalización' : 'Fecha de corte futura'} value={cutOff} onChangeText={setCutOff} disabled={busy} />
      <Field required label={changingEnd ? 'Motivo del cambio' : 'Motivo de finalización'} multiline value={reason} onChangeText={setReason} editable={!busy} />
      <WorkflowHint>{changingEnd
        ? 'La fecha debe seguir siendo futura. Cancelar la finalización permite nuevas incorporaciones mientras el acuerdo esté vigente.'
        : 'Se conservan la atención del paciente y las obligaciones de sesiones elegibles anteriores al corte.'}</WorkflowHint>
      {schedulingEnd && <WorkflowHint>Las sesiones anteriores al cierre conservan sus condiciones. Puedes seguir revisando facturas y registrando los cobros pendientes.</WorkflowHint>}
      {managementError ? <Text error>{managementError}</Text> : null}
      {schedulingEnd && <Button loading={busy} disabled={!reason.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(cutOff)}
        onPress={() => void submitManagement({ action:'TERMINATE', cutOff, reason })}>Programar finalización</Button>}
      {changingEnd && collaboration.terminatedAt && <>
        <Button disabled={busy || !reason.trim()} onPress={() => void submitManagement({
          action:'RESCHEDULE_TERMINATION', expectedCutOff:collaboration.terminatedAt!, cutOff, reason,
        })}>Guardar nueva fecha</Button>
        <Button variant="outline" disabled={busy || !reason.trim()} onPress={() => void submitManagement({
          action:'CANCEL_TERMINATION', expectedCutOff:collaboration.terminatedAt!, reason,
        })}>Cancelar finalización programada</Button>
      </>}
    </DetailDialog>}
  </>;
}
