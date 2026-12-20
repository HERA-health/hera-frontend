import { ResumeAgreement, SuspendAgreementDialog } from './AgreementPause';
import { ActionsMenu } from '../../components/common/ActionsMenu';
import { DetailDialog } from '../../components/professional/patient-detail/PatientDetailPrimitives';
import {fixedAmount, fixedLimit} from './agreementShare';
import {TermsDirection,TermsModel,TermsSplit,TermsValidity,TermsModalities,TermsExtra,TermsSummary,emptyTerms,draftIssue,s as termStyles} from './NetworkTermsEditor';
import type {AgreementDraft} from '../../services/professionalNetworkService';
import { useCollaborationClock } from './useCollaborationClock';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { WorkflowSelect, WorkflowButton as Button, WorkflowHeading, WorkflowColumns, WorkflowNotice, WorkflowBadge, WorkflowDate, WorkflowHint, WorkflowMetric, WorkflowDisclosure, workflow } from '../referrals/WorkflowUI';
import { readDraft, saveDraft } from '../../services/professionalNetworkService';
import * as service from '../../services/collaborationService';
import { ReferralCard as Card, ReferralText as Text, ReferralField as Field, ReferralCheck as Check, dateTime, styles } from '../referrals/ReferralElements';
import { getMadridDateKey, parseMadridDateTime } from '../../utils/madridTime';
import { useAuth } from '../../contexts/AuthContext';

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
function termsFromVersion(initial: Omit<service.CollaborationTerms, 'autonomousAndAuthorized'>): AgreementDraft {
    return {...emptyTerms(), object:initial.object,scope:initial.scope,termination:initial.terminationClause,share:initial.fixedFeeCents == null ? String(initial.originShareBps/100) : '',
      model:initial.fixedFeeCents == null ? 'PERCENT' : 'FIXED',
      fixedFee:initial.fixedFeeCents == null ? '' : String(initial.fixedFeeCents / 100).replace('.', ','),
      from:getMadridDateKey(new Date(initial.validFrom)),until:initial.validUntil ? getMadridDateKey(new Date(Date.parse(initial.validUntil)-1)) : '',
      online:initial.sessionTypes.includes('VIDEO_CALL'),inPerson:initial.sessionTypes.includes('IN_PERSON'),phone:initial.sessionTypes.includes('PHONE_CALL'),
      settlement:initial.settlementMode,duration:initial.validUntil ? 'FIXED' : initial.renewalMonths ? 'RENEW':'OPEN',
      renewalMonths:initial.renewalMonths ?? 12, additional:initial.additionalConditions ?? ''};
}

function AgreementParties({ first, second }: { first?: string; second?: string }) {
  return <WorkflowHeading icon="document-text-outline"
    title={first && second ? `Acuerdo privado entre ${first} y ${second}` : 'Acuerdo entre profesionales'}
    subtitle="Solo los dos profesionales son parte del acuerdo. HERA facilita el modelo y registra las aceptaciones, sin negociar ni aprobar las condiciones." />;
}

export function CollaborationTermsForm({ allowDirection, reviewing, onReview, initial, savedTerms, busy, onSubmit, onCancel, introduction, draftLink, partnerName, partnerEmail }: { allowDirection?: boolean; reviewing?: boolean; onReview?: (review:boolean) => void; partnerName?:string; partnerEmail?:string; draftLink?: string; savedTerms?: AgreementDraft; introduction?: React.ReactNode; initial?: service.CollaborationVersion; busy: boolean; onSubmit: (terms: service.CollaborationTerms) => Promise<void>; onCancel: (draft: AgreementDraft) => void }) {
  const { user } = useAuth();
  const [d,setDraft] = useState<AgreementDraft>(() => {
    return initial ? {...termsFromVersion(initial), direction: allowDirection ? initial.proposalDirection : undefined} : savedTerms ?? emptyTerms();
  });
  const {object,scope,termination,share,from,until,online,inPerson,phone,settlement} = d;
  const territory = 'ES';
  const [attested, setAttested] = useState(false); const [error, setError] = useState('');
  const [showContract, setShowContract] = useState(false);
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
  useEffect(() => { let active = true; setConfigurationLoading(true); void service.getConfiguration().then(data => { if (active) { setConfiguration(data); setError(''); } }).catch(() => { if (active) setError('No se pudo cargar el texto contractual vigente. Reintenta la consulta.'); }).finally(() => { if (active) setConfigurationLoading(false); }); return () => { active = false; }; }, [configAttempt]);
  const template = configuration.find(entry => entry.territory === territory.trim().toUpperCase());
  useEffect(() => { setAttested(false); }, [template?.templateId, template?.contractText, d]);
  const change = (patch:Partial<AgreementDraft>) => {
    if (template) setError('');
    setDraft(old=>({...old,...patch}));
  };
  const editingTerms = !!onReview && !reviewing;
  const save = async () => {
    setError('');
    try {
      if (!template || (!editingTerms && !attested)) throw new Error('Revisa y acepta el texto del acuerdo.');
      const issue = draftIssue(d); if (issue) throw new Error(issue);
      if (!object.trim()) throw new Error('Indica el objeto de la colaboración en «Servicios y condiciones».');
      if (!scope.trim()) throw new Error('Indica el alcance de los servicios.');
      if (!termination.trim()) throw new Error('Indica cómo se puede finalizar el acuerdo.');
      const fixedFeeCents = d.model === 'FIXED' ? toCents(d.fixedFee ?? '') : undefined;
      const originShareBps = fixedFeeCents == null ? toCents(share) : 0;
      if (!template.flexibleTerms && (fixedFeeCents || (d.direction && d.direction !== 'SEND')))
        throw new Error('Estas condiciones no están disponibles en la plantilla actual.');
      const validFrom = dateValue(from); const validUntil = d.duration === 'FIXED' ? dateValue(until, true) : null; if (validUntil && validUntil <= validFrom) throw new Error('El fin debe ser posterior al inicio.');
      if (editingTerms) { onReview(true); return; }
      await onSubmit({ ...(allowDirection && d.direction && {proposalDirection:d.direction}),
        ...(fixedFeeCents != null && {fixedFeeCents}), templateId: template.templateId, contractText: template.contractText, ...(template.accrualPolicy === 'ATTENDANCE_V2' ? { settlementMode: settlement } : {}), territory: territory.trim().toUpperCase(), object: object.trim(), scope: scope.trim(), terminationClause: termination.trim(), renewalMonths:d.duration === 'RENEW' ? d.renewalMonths ?? 12 : null, additionalConditions:d.additional?.trim(), originShareBps, validFrom, validUntil, sessionTypes: [...(online ? ['VIDEO_CALL' as const] : []), ...(inPerson ? ['IN_PERSON' as const] : []), ...(phone ? ['PHONE_CALL' as const] : [])], autonomousAndAuthorized: true });
    } catch (err) { setError(err instanceof Error ? err.message : 'Revisa los datos.'); }
  };
  if (draftState === 'loading') return <ActivityIndicator accessibilityLabel="Cargando borrador" />;
  if (draftState === 'error') return <Card><Text error>No se pudo abrir el borrador.</Text><Button onPress={() => setDraftAttempt(n => n + 1)}>Reintentar</Button><Button onPress={() => onCancel(d)}>Volver</Button></Card>;
  const controls = {d,change,disabled:busy};
  const content = <View style={{gap:14}}>
    {introduction}
    {reviewing ? (
      <Card style={termStyles.card}>
        <WorkflowHeading icon="layers-outline" title="Servicios y condiciones"/>
        <Text title>Objeto de la colaboración</Text><Text>{object.trim()}</Text>
        <Text title>Alcance de los servicios</Text><Text>{scope.trim()}</Text>
        <Text title>Finalización del acuerdo</Text><Text>{termination.trim()}</Text>
        {d.direction === 'BOTH' && <WorkflowHint>Una aceptación activa ambos sentidos. Cada sentido tiene sus propias liquidaciones y se puede modificar o suspender por separado.</WorkflowHint>}
        {d.model === 'FIXED' && <WorkflowHint>{fixedLimit}</WorkflowHint>}
      </Card>
    ) : <>
    {allowDirection && template?.flexibleTerms && <Card style={termStyles.card}>
      <WorkflowHeading icon="people-outline" title="Tipo de colaboración"/>
      <TermsDirection {...controls}/>
    </Card>}
    <Card style={termStyles.card}><WorkflowHeading icon="swap-horizontal-outline" title="Acuerdo económico"
      subtitle="Comprobad que las normas de ambas profesiones permiten el reparto que queréis pactar."/>
      {!allowDirection && <WorkflowHint>Tú derivas pacientes y {partnerName || 'el otro profesional'} los atiende.</WorkflowHint>}
      {template?.flexibleTerms && <TermsModel {...controls}/>}
      <TermsSplit {...controls}/>
      <View style={termStyles.row}><View style={termStyles.field}><WorkflowHeading title="Base de cálculo"/><WorkflowHint>Importe de la sesión tras descuentos y antes de impuestos. En el Directorio se descuenta primero la comisión de HERA.</WorkflowHint></View>
      <View style={termStyles.field}>{template?.accrualPolicy === 'ATTENDANCE_V2' ? <WorkflowSelect label="Liquidación del acuerdo" disabled={busy} value={settlement ?? 'MONTHLY'} options={[{value:'MONTHLY',label:'Mensual'},{value:'SESSION',label:'Por sesión'}]} onSelect={settlement=>change({settlement})}/> : <WorkflowHint>Liquidación mensual sobre base cobrada.</WorkflowHint>}</View></View>
    </Card>
    <Card style={termStyles.card}><WorkflowHeading icon="calendar-outline" title="Vigencia del acuerdo"/><TermsValidity {...controls}/></Card>
    <Card style={termStyles.card}><WorkflowHeading icon="layers-outline" title="Servicios y condiciones"/>
      <Field required label="Objeto real de la colaboración" placeholder="Ej. Derivación de pacientes por falta de disponibilidad." multiline value={object} onChangeText={object=>change({object})} editable={!busy} maxLength={2000}/>
      <Field required label="Alcance de los servicios" placeholder="Ej. Consultas individuales por videollamada." multiline value={scope} onChangeText={scope=>change({scope})} editable={!busy} maxLength={2000}/>
      <TermsModalities {...controls}/>
      <Field required label="Cómo se puede finalizar el acuerdo" multiline value={termination} onChangeText={termination=>change({termination})} editable={!busy} maxLength={2000}/>
      <TermsExtra {...controls}/>
    </Card>
    </>}
    {editingTerms ? <>
      {configurationLoading && <ActivityIndicator accessibilityLabel="Cargando contrato vigente" />}
      {!configurationLoading && !template && <><Text error>{error || 'No hay un acuerdo disponible para tu perfil en este momento.'}</Text>
        <Button variant="outline" onPress={() => setConfigAttempt(value => value + 1)}>Reintentar consulta del texto</Button></>}
      {template && !!error && <Text error>{error}</Text>}
      <View style={workflow.footer}>
        <Button variant="ghost" disabled={busy} onPress={() => onCancel(d)}>Volver</Button>
        <Button disabled={!template || busy} onPress={() => void save()}>Revisar acuerdo</Button>
      </View>
    </> : <Card style={termStyles.card}>
      <AgreementParties first={user?.name} second={partnerName} />
      {configurationLoading ? <ActivityIndicator accessibilityLabel="Cargando contrato vigente" /> : template ? <>
        <Button size="small" variant="outline" style={{ alignSelf: 'flex-start' }} onPress={() => setShowContract(value => !value)}>{showContract ? 'Ocultar contrato completo' : 'Leer contrato completo'}</Button>
        {showContract ? <Text selectable>{template.contractText}</Text> : null}
      </> : <><Text>No hay un acuerdo disponible para tu perfil en este momento.</Text><Button variant="outline" onPress={() => setConfigAttempt(value => value + 1)}>Reintentar consulta del texto</Button></>}
      <Check checked={attested} disabled={!template || busy} onChange={setAttested} label="Actúo como profesional autónomo habilitado en el territorio indicado y acepto el texto contractual y estas condiciones" />
      {error ? <Text error>{error}</Text> : null}
      {draftLink ? <><Button variant="outline" disabled={busy || savingDraft} onPress={async () => {
        setSavingDraft(true); setError(''); setDraftMessage('');
        try { await saveDraft(draftLink, d); setDraftMessage('Borrador guardado. Puedes retomarlo desde la ficha del colaborador.'); }
        catch { setError('No se pudo guardar el borrador. Reintenta.'); } finally { setSavingDraft(false); }
      }}>Guardar borrador</Button>{draftMessage ? <Text>{draftMessage}</Text> : null}</> : null}
      <View style={workflow.footer}>
        <View style={{flexGrow:1,flexBasis:210,minWidth:0,gap:4}}>
          {partnerEmail && !draftLink && <Text>Enviar a {partnerEmail}</Text>}
          <WorkflowHint>La otra persona podrá aceptar, pedir cambios o rechazar la propuesta.</WorkflowHint>
        </View>
        <View style={styles.row}>
          <Button variant="ghost" disabled={busy || savingDraft} onPress={() => { if (!onReview) return onCancel(d); setAttested(false); setShowContract(false); setError(''); onReview(false); }}>Volver</Button>
          <Button loading={busy} disabled={!template || !attested || savingDraft} onPress={() => void save()}>{partnerEmail && !draftLink ? 'Enviar propuesta' : 'Proponer estas condiciones'}</Button>
        </View>
      </View>
    </Card>}</View>;
  const summary = <View style={{gap:12}}><TermsSummary d={d} name={partnerName} email={partnerEmail}/>
      <WorkflowNotice icon="shield-checkmark-outline">Al enviar la propuesta aceptas sus condiciones. El acuerdo se formaliza cuando el otro profesional acepta la misma versión.</WorkflowNotice></View>;
  return reviewing ? <WorkflowColumns primaryWeight={0.75}>{summary}{content}</WorkflowColumns>
    : <WorkflowColumns primaryWeight={2.25}>{content}{summary}</WorkflowColumns>;
}

export function CollaborationAgreement({ collaboration, busy, run, onOpen }: { collaboration: service.Collaboration; busy: boolean; run: CollaborationRun; onOpen?: (id: string) => void }) {
  const [editing, setEditing] = useState<'version' | 'restart' | null>(null);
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
  if (editing) return <CollaborationTermsForm allowDirection={!!collaboration.proposalLink} partnerName={collaboration.recipient.name} initial={editing === 'restart' && collaboration.versions[0] ? { ...collaboration.versions[0], validFrom: new Date().toISOString(), validUntil: new Date(Date.now() + 365 * 86400000).toISOString() } : waiting && target ? target : collaboration.versions[0]} busy={busy} introduction={editing === 'restart' ? <WorkflowHint>Revisa las condiciones y la nueva vigencia. Tu colaborador deberá aceptarlas. El acuerdo anterior y sus liquidaciones se conservan; los pacientes no se trasladan automáticamente.</WorkflowHint> : undefined} onCancel={() => setEditing(null)} onSubmit={async version => {
    if (editing === 'restart' && collaboration.terminatedAt) {
      const action: service.AgreementAction = { action: 'RESTART', expectedCutOff: collaboration.terminatedAt, version };
      if (await run(action, async key => { const result = await service.decideCollaboration(collaboration.id, action, key); onOpen?.(result.id); })) setEditing(null);
    } else if (await mutate({ action: 'VERSION', version, revision: collaboration.revision })) setEditing(null);
  }} />;
  const changingEnd = management === 'reschedule' && canChangeEnd;
  const schedulingEnd = management === 'terminate' && !collaboration.terminatedAt;
  const suspending = management === 'suspend' && canSuspend;
  const partner = isOrigin ? collaboration.recipient.name : collaboration.origin.name;
  const actions = !collaboration.proposalLink && !collaboration.terminatedAt && <ActionsMenu context="del acuerdo" items={[
    ...(isOrigin ? [{label:'Proponer nueva versión', icon:'document-text-outline' as const, disabled:busy, onPress:() => setEditing('version')}] : []),
    ...(canSuspend ? [{label:'Suspender nuevas derivaciones', icon:'pause-circle-outline' as const, disabled:busy, onPress:() => openManagement('suspend')}] : []),
    {label:'Finalizar colaboración económica', icon:'flag-outline', disabled:busy, destructive:true, onPress:() => openManagement('terminate')},
  ]} />;
  return <>
    {collaboration.terminatedAt && <Card>
      <WorkflowBadge label={scheduled ? 'Finalización programada' : 'Colaboración finalizada'} />
      <Text>No se admiten nuevas incorporaciones. {scheduled ? 'El reparto terminará el' : 'El reparto terminó el'} {dateTime(collaboration.terminatedAt)}. {collaboration.terminationReason}</Text>
      <Text>Las sesiones anteriores al cierre conservan sus condiciones. Puedes seguir revisando facturas y registrando los cobros pendientes.</Text>
      {canChangeEnd && <Button variant="outline" disabled={busy} onPress={() => openManagement('reschedule')}>Cambiar o cancelar finalización</Button>}
      {ended && collaboration.successorId && onOpen ? <Button onPress={() => onOpen(collaboration.successorId!)}>Abrir nuevo acuerdo</Button> : ended && isOrigin && onOpen ? <Button onPress={() => setEditing('restart')}>Volver a colaborar</Button> : null}
      {scheduled && !canChangeEnd ? <WorkflowHint>La fecha de cierre fue comunicada por tu colaborador. Si necesitáis cambiarla, pídele que la actualice antes de que llegue.</WorkflowHint> : null}
    </Card>}
    {accepted && collaboration.suspendedAt && !collaboration.terminatedAt && <Card>
      <WorkflowBadge label="Acuerdo en pausa" tone="pending" />
      <WorkflowHint>Los casos actuales mantienen sus condiciones. La reactivación requiere la conformidad de ambos profesionales.</WorkflowHint>
      <ResumeAgreement id={collaboration.id} revision={collaboration.revision} partner={partner} busy={busy} run={run}
        request={!collaboration.resumeRequestedBy ? null : collaboration.resumeRequestedBy === (isOrigin ? collaboration.origin.id : collaboration.recipient.id) ? 'SELF' : 'PARTNER'} />
    </Card>}
    {target && !collaboration.terminatedAt && (waiting || !isOrigin || review?.kept) && <Card>
      {waiting ? <>
        <WorkflowHeading title="Modificaciones solicitadas" subtitle={'Versión ' + target.number} />
        <Text>{review?.reason}</Text>
        {isOrigin ? <View style={styles.row}>
          <Button disabled={busy} onPress={() => setEditing('version')}>Revisar condiciones</Button>
          <Button variant="outline" disabled={busy} onPress={() => void mutate({ action:'KEEP_TERMS', versionId:target.id, revision:collaboration.revision })}>Mantener condiciones</Button>
        </View> : <WorkflowHint>{partner} debe responder. {accepted ? 'Las condiciones vigentes se mantienen.' : 'Todavía no hay un acuerdo aceptado.'}</WorkflowHint>}
      </> : <>
        {review?.kept && <WorkflowHint>{collaboration.origin.name} ha decidido mantener las condiciones de la versión {target.number}.</WorkflowHint>}
        {!isOrigin && (requesting ? <>
          <Field label="¿Qué quieres que revise el otro profesional?" multiline maxLength={500} value={changeReason} onChangeText={setChangeReason} editable={!busy} />
          <WorkflowHint>Solo se comparte con {partner}. No incluyas datos de pacientes.</WorkflowHint>
          <View style={styles.row}>
            <Button disabled={busy || !changeReason.trim()} onPress={() => void mutate({action:'REQUEST_CHANGES', versionId:target.id, revision:collaboration.revision, reason:changeReason.trim()})}>Enviar solicitud</Button>
            <Button variant="ghost" disabled={busy} onPress={() => setRequesting(false)}>Cancelar</Button>
          </View>
        </> : <View style={workflow.footer}>
          <WorkflowHint>{target.status === 'PROPOSED' ? 'Revisa las condiciones que te propone ' + partner + ' antes de responder.' : 'Puedes pedir a ' + partner + ' que revise las condiciones vigentes.'}</WorkflowHint>
          <Button size="small" variant="outline" disabled={busy} onPress={() => setRequesting(true)}>Solicitar modificaciones</Button>
        </View>)}
      </>}
    </Card>}
    {isOrigin && !collaboration.terminatedAt && !waiting && collaboration.versions[0] && (collaboration.versions[0].status === 'REJECTED' || expired(collaboration.versions[0])) &&
      <Button disabled={busy} onPress={() => setEditing('version')}>Preparar nueva propuesta</Button>}
    {!collaboration.versions.length && actions}
    {collaboration.versions.map((version, index) => {
      const both = version.status === 'PROPOSED' && version.proposalDirection === 'BOTH';
      const reversed = version.status !== 'ACCEPTED' && version.proposalDirection === 'RECEIVE';
      const originName = reversed ? collaboration.recipient.name : collaboration.origin.name;
      const attendingName = reversed ? collaboration.origin.name : collaboration.recipient.name;
      return <Card key={version.id}><WorkflowColumns><View style={{ gap: 16 }}>
      <View style={[workflow.footer, {flexWrap:'nowrap'}]}>
        <View style={{flex:1}}>
          <WorkflowHeading title={collaboration.proposalLink && version.number === 1 ? 'Acuerdo de colaboración' : `Versión ${version.number}`} subtitle={{
            PROPOSED:expired(version) ? 'Propuesta caducada' : waiting ? 'Modificaciones solicitadas' : isOrigin ? 'Pendiente del receptor' : 'Pendiente de tu respuesta',
            ACCEPTED:'Aceptada por ambos',
            REJECTED:'Rechazada', SUPERSEDED:'Sustituida antes de aceptar',
          }[version.status]} />
        </View>
        {index === 0 && actions}
      </View>
      <View style={[styles.row, {alignItems:'stretch'}]}>
        <WorkflowMetric label={both ? 'Quien deriva' : 'Origen · ' + originName}
          value={version.fixedFeeCents == null ? version.originShareBps / 100 + '%' : 'Resto disponible'} />
        <WorkflowMetric label={both ? 'Quien atiende' : 'Atención · ' + attendingName}
          value={version.fixedFeeCents == null ? (10000 - version.originShareBps) / 100 + '%' : 'Hasta ' + fixedAmount(version.fixedFeeCents)} />
      </View>
      {version.fixedFeeCents != null && <WorkflowHint>{fixedLimit} En el Directorio se descuenta primero la comisión de HERA.</WorkflowHint>}
      <WorkflowHint>EUR · {version.territory}</WorkflowHint><Text>{version.accrualPolicy === 'ATTENDANCE_V2' ? 'Devengo por asistencia' : 'Devengo sobre base cobrada'} · Liquidación {version.settlementMode === 'SESSION' ? 'por sesión' : 'mensual'}</Text><Text>Desde {dateTime(version.validFrom)} · {version.validUntil ? 'Hasta '+getMadridDateKey(new Date(Date.parse(version.validUntil)-1)) : version.renewalMonths ? 'Renovación cada '+version.renewalMonths+' meses' : 'Indefinida'}</Text>
      <Text>{both ? 'Bidireccional · Ambos podéis derivar. Una aceptación activa los dos sentidos con el mismo reparto por función y liquidaciones independientes.' : originName + ' envía pacientes a ' + attendingName + '.'}</Text>{!!version.additionalConditions && <Text>Condiciones adicionales · {version.additionalConditions}</Text>}<WorkflowHeading title="Objeto y servicios" /><Text>{version.object}</Text><Text>Alcance: {version.scope} · {version.sessionTypes.map(type => type === 'VIDEO_CALL' ? 'Online' : type === 'PHONE_CALL' ? 'Telefónica' : 'Presencial').join(', ')}</Text><Text>Terminación: {version.terminationClause}</Text></View>
    <View style={{ gap: 16 }}>
      <AgreementParties first={version.originIdentity.name} second={version.recipientIdentity?.name ?? collaboration.recipient.name} />
      <WorkflowDisclosure key={version.id + version.status} title="contrato completo" initiallyOpen={!collaboration.proposalLink && version.status === 'PROPOSED' && !expired(version)}>
        <Text selectable>{version.contractText}</Text>
      </WorkflowDisclosure>
      <Text>{version.status === 'ACCEPTED' ? 'Origen' : 'Propuesta de'} · {version.originIdentity.name} · {version.originIdentity.taxId} · {version.originIdentity.address}. Aceptado el {dateTime(version.originAcceptedAt)}.</Text>
      {version.recipientIdentity ? <Text>Receptor · {version.recipientIdentity.name} · {version.recipientIdentity.taxId} · {version.recipientIdentity.address}. Aceptado el {dateTime(version.recipientAcceptedAt)}.</Text> : null}
      {version.responseReason ? <Text>{version.responseReason}</Text> : null}
    {!isOrigin && version.status === 'PROPOSED' && !expired(version) && !waiting && !requesting && !collaboration.terminatedAt ? <>
      {collaboration.proposalLink && <WorkflowHint>Al aceptar, firmas el acuerdo con {version.originIdentity.name} y ya podéis veros en «Mi red».</WorkflowHint>}
      <Check checked={attested} onChange={setAttested} label="Soy autónomo habilitado en este territorio y acepto el texto y las condiciones de esta versión" />
      <Button loading={busy} disabled={!attested} onPress={() => void mutate({
        action: 'ACCEPT_VERSION', versionId: version.id, autonomousAndAuthorized: true,
        ...(version.fixedFeeCents != null && { fixedFeeCents: version.fixedFeeCents }),
        ...(version.proposalDirection && version.proposalDirection !== 'SEND' && { proposalDirection: version.proposalDirection }),
      })}>
        {collaboration.proposalLink || version.number === 1 ? 'Aceptar acuerdo' : 'Aceptar versión ' + version.number}
      </Button>
      <Field label="Motivo si rechazas el acuerdo" value={reason} onChangeText={setReason} multiline maxLength={2000}
        hint="El otro profesional podrá leerlo. No incluyas datos de pacientes." />
      <Button variant="outline" disabled={busy || !reason.trim()} onPress={() => void mutate({ action: 'REJECT_VERSION', versionId: version.id, reason })}>
        {collaboration.proposalLink || version.number === 1 ? 'Rechazar acuerdo' : 'Rechazar esta versión'}
      </Button>
    </> : null}
  </View></WorkflowColumns></Card>; })}
    {suspending && <SuspendAgreementDialog partner={partner} busy={busy} run={run} onClose={() => openManagement(null)}
      agreements={[{ id: collaboration.id, revision: collaboration.revision, outgoing: isOrigin }]} />}
    {(schedulingEnd || changingEnd) && <DetailDialog visible busy={busy} maxWidth={610}
      title={changingEnd ? 'Cambiar o cancelar finalización' : 'Finalizar colaboración económica'}
      onClose={() => openManagement(null)}>
      <Text title>{partner}</Text>
      <WorkflowDate label={changingEnd ? 'Nueva fecha de finalización' : 'Fecha de corte futura'} value={cutOff} onChangeText={setCutOff} disabled={busy} />
      <Field required label={changingEnd ? 'Motivo del cambio' : 'Motivo y cumplimiento de la cláusula aceptada'} multiline value={reason} onChangeText={setReason} editable={!busy} />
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
