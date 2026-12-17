import { ActionsMenu } from '../../components/common/ActionsMenu';
import { DetailDialog } from '../../components/professional/patient-detail/PatientDetailPrimitives';
import {TermsStepBar,TermsRole,TermsSplit,TermsValidity,TermsModalities,TermsExtra,TermsSummary,emptyTerms,draftIssue,s as termStyles} from './NetworkTermsEditor';
import type {AgreementDraft} from '../../services/professionalNetworkService';
import { useCollaborationClock } from './useCollaborationClock';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { WorkflowSelect, WorkflowButton as Button, WorkflowHeading, WorkflowColumns, WorkflowNotice, WorkflowBadge, WorkflowDate, WorkflowHint, WorkflowMetric, WorkflowDisclosure, workflow } from '../referrals/WorkflowUI';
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
export function CollaborationTermsForm({ initial, busy, onSubmit, onCancel, introduction, draftLink, partnerName, partnerEmail, onStepChange }: {onStepChange?:()=>void; partnerName?:string; partnerEmail?:string; draftLink?: string; introduction?: React.ReactNode; initial?: service.CollaborationVersion; busy: boolean; onSubmit: (terms: service.CollaborationTerms) => Promise<void>; onCancel: () => void }) {
  const [d,setDraft] = useState<AgreementDraft>(() => {
    const defaults = emptyTerms();
    if (!initial) return defaults;
    return {...defaults, object:initial.object,scope:initial.scope,termination:initial.terminationClause,share:String(initial.originShareBps/100),
      from:getMadridDateKey(new Date(initial.validFrom)),until:initial.validUntil ? getMadridDateKey(new Date(Date.parse(initial.validUntil)-1)) : '',
      online:initial.sessionTypes.includes('VIDEO_CALL'),inPerson:initial.sessionTypes.includes('IN_PERSON'),phone:initial.sessionTypes.includes('PHONE_CALL'),
      settlement:initial.settlementMode,reciprocal:initial.reciprocal,duration:initial.validUntil ? 'FIXED' : initial.renewalMonths ? 'RENEW':'OPEN',
      renewalMonths:initial.renewalMonths ?? 12, additional:initial.additionalConditions ?? ''};
  });
  const change = (patch:Partial<AgreementDraft>)=>setDraft(old=>({...old,...patch}));
  const {object,scope,termination,share,from,until,online,inPerson,phone,settlement} = d;
  const territory = 'ES';
  const [attested, setAttested] = useState(false); const [error, setError] = useState('');
  const [review, setReview] = useState(false);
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
  const save = async () => {
    setError('');
    try {
      if (!template || !attested || !object.trim() || !scope.trim() || !termination.trim() || (!online && !inPerson && !phone)) throw new Error('Revisa el texto contractual, completa las condiciones y confirma tu condición profesional.');
      const originShareBps = toCents(share); if (originShareBps <= 0 || originShareBps >= 10000) throw new Error('El porcentaje debe ser mayor que 0 y menor que 100.');
      const issue = draftIssue(d); if (issue) throw new Error(issue);
      const validFrom = dateValue(from); const validUntil = d.duration === 'FIXED' ? dateValue(until, true) : null; if (validUntil && validUntil <= validFrom) throw new Error('El fin debe ser posterior al inicio.');
      await onSubmit({ templateId: template.templateId, contractText: template.contractText, ...(template.accrualPolicy === 'ATTENDANCE_V2' ? { settlementMode: settlement } : {}), territory: territory.trim().toUpperCase(), object: object.trim(), scope: scope.trim(), terminationClause: termination.trim(), reciprocal:!!d.reciprocal, renewalMonths:d.duration === 'RENEW' ? d.renewalMonths ?? 12 : null, additionalConditions:d.additional?.trim(), originShareBps, validFrom, validUntil, sessionTypes: [...(online ? ['VIDEO_CALL' as const] : []), ...(inPerson ? ['IN_PERSON' as const] : []), ...(phone ? ['PHONE_CALL' as const] : [])], autonomousAndAuthorized: true });
    } catch (err) { setError(err instanceof Error ? err.message : 'Revisa los datos.'); }
  };
  if (draftState === 'loading') return <ActivityIndicator accessibilityLabel="Cargando borrador" />;
  if (draftState === 'error') return <Card><Text error>No se pudo abrir el borrador.</Text><Button onPress={() => setDraftAttempt(n => n + 1)}>Reintentar</Button><Button onPress={onCancel}>Volver</Button></Card>;
  const controls = {d,change,disabled:busy};
  const changeStep = (next:boolean) => {
    if (next) {
      const problem = draftIssue(d) || (!object.trim() || !scope.trim() || !termination.trim() ? 'Completa el objeto, el alcance y la cláusula de terminación.' : '');
      if (problem) { setError(problem); return; }
    }
    setError(''); setAttested(false); setReview(next); onStepChange?.();
  };
  return <><TermsStepBar step={review ? 2 : 1}/><WorkflowColumns primaryWeight={2.25}><View style={{gap:14}}>
    {!review ? <>
    <Card style={termStyles.card}><WorkflowHeading icon="people-outline" title="Tipo de colaboración" />
      {introduction}<TermsRole {...controls}/></Card>
    <Card style={termStyles.card}><WorkflowHeading icon="swap-horizontal-outline" title="Condiciones económicas"/>
      <TermsSplit {...controls}/>
      <View style={termStyles.row}><View style={termStyles.field}><WorkflowHeading title="Base de cálculo"/><WorkflowHint>Importe de la sesión tras descuentos y antes de impuestos.</WorkflowHint></View>
      <View style={termStyles.field}>{template?.accrualPolicy === 'ATTENDANCE_V2' ? <WorkflowSelect label="Liquidación del acuerdo" disabled={busy} value={settlement ?? 'MONTHLY'} options={[{value:'MONTHLY',label:'Mensual'},{value:'SESSION',label:'Por sesión'}]} onSelect={settlement=>change({settlement})}/> : <WorkflowHint>Liquidación mensual sobre base cobrada.</WorkflowHint>}</View></View>
    </Card>
    <Card style={termStyles.card}><WorkflowHeading icon="calendar-outline" title="Vigencia del acuerdo"/><TermsValidity {...controls}/></Card>
    <Card style={termStyles.card}><TermsExtra {...controls}/></Card>
    <Card style={termStyles.card}><WorkflowHeading icon="layers-outline" title="Personas y servicios"/>
      <Field required label="Objeto real de la colaboración" multiline value={object} onChangeText={object=>change({object})} editable={!busy} maxLength={2000}/>
      <Field required label="Alcance de los servicios" multiline value={scope} onChangeText={scope=>change({scope})} editable={!busy} maxLength={2000}/>
      <TermsModalities {...controls}/><Field required label="Cláusula de terminación prospectiva" multiline value={termination} onChangeText={termination=>change({termination})} editable={!busy} maxLength={2000}/>
    </Card></> : <Card style={termStyles.card}><WorkflowHeading icon="reader-outline" title="Revisa la propuesta"/>
      <WorkflowHeading title="Objeto de la colaboración"/><Text>{object}</Text>
      <WorkflowHeading title="Alcance de los servicios"/><Text>{scope}</Text>
      <WorkflowHeading title="Cláusula de terminación"/><Text>{termination}</Text></Card>}
    <Card style={termStyles.card}><WorkflowHeading icon="document-text-outline" title="Acuerdo entre profesionales"/>
      {configurationLoading ? <ActivityIndicator accessibilityLabel="Cargando contrato vigente" /> : template ? <><WorkflowHint>Incluye independencia asistencial, libertad del paciente, cálculo y liquidación del reparto, facturación, confidencialidad y terminación. Se conservará el texto exacto junto con las condiciones que aceptéis ambos.</WorkflowHint><Button size="small" variant="outline" style={{ alignSelf: 'flex-start' }} onPress={() => setShowContract(value => !value)}>{showContract ? 'Ocultar contrato completo' : 'Leer contrato completo'}</Button>{showContract ? <Text>{template.contractText}</Text> : null}</> : <><Text>No hay un acuerdo disponible para tu perfil en este momento.</Text><Button variant="outline" onPress={() => setConfigAttempt(value => value + 1)}>Reintentar consulta del texto</Button></>}
      {review && <Check checked={attested} disabled={!template || busy} onChange={setAttested} label="Actúo como profesional autónomo habilitado en el territorio indicado y acepto el texto contractual y estas condiciones como origen" />}
      {error ? <Text error>{error}</Text> : null}
      {draftLink ? <><Button variant="outline" disabled={busy || savingDraft} onPress={async () => {
        setSavingDraft(true); setError(''); setDraftMessage('');
        try { await saveDraft(draftLink, d); setDraftMessage('Borrador guardado. Puedes retomarlo desde la ficha del colaborador.'); }
        catch { setError('No se pudo guardar el borrador. Reintenta.'); } finally { setSavingDraft(false); }
      }}>Guardar borrador</Button>{draftMessage ? <Text>{draftMessage}</Text> : null}</> : null}
      <View style={workflow.footer}><WorkflowHint>Si cambias las condiciones, deberás volver a aceptarlas.</WorkflowHint><View style={styles.row}><Button variant="ghost" disabled={busy} onPress={review ? ()=>changeStep(false) : onCancel}>{review ? 'Editar condiciones' : 'Volver'}</Button>{review ? <Button loading={busy} disabled={!attested || savingDraft} onPress={() => void save()}>Proponer estas condiciones</Button> : <Button disabled={busy || savingDraft || !template} onPress={()=>changeStep(true)}>Continuar a revisión</Button>}</View></View>
    </Card></View><View style={{gap:12}}><TermsSummary d={d} name={partnerName} email={partnerEmail}/>
      <WorkflowNotice icon="shield-checkmark-outline">La propuesta quedará pendiente de aceptación. Cada versión conserva sus condiciones y el reparto de sus casos.</WorkflowNotice></View>
  </WorkflowColumns></>;
}

export function CollaborationAgreement({ collaboration, busy, run, onOpen }: { collaboration: service.Collaboration; busy: boolean; run: CollaborationRun; onOpen?: (id: string) => void }) {
  const [editing, setEditing] = useState<'version' | 'restart' | null>(null);
  const [attested, setAttested] = useState(false);
  const [reason, setReason] = useState('');
  const [cutOff, setCutOff] = useState('');
  const [management, setManagement] = useState<'suspend' | 'terminate' | 'reschedule' | null>(null);
  const [managementError, setManagementError] = useState('');
  useEffect(() => { setAttested(false); }, [collaboration.versions[0]?.id]);
  const mutate = async (action: service.AgreementAction) => run(action, key => service.decideCollaboration(collaboration.id, action, key));
  const isOrigin = collaboration.role === 'ORIGIN';
  const now = useCollaborationClock([collaboration.terminatedAt]);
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
  if (editing) return <CollaborationTermsForm initial={editing === 'restart' && collaboration.versions[0] ? { ...collaboration.versions[0], validFrom: new Date().toISOString(), validUntil: new Date(Date.now() + 365 * 86400000).toISOString() } : collaboration.versions[0]} busy={busy} introduction={editing === 'restart' ? <WorkflowHint>Revisa las condiciones y la nueva vigencia. Tu colaborador deberá aceptarlas. El acuerdo anterior y sus liquidaciones se conservan; los pacientes no se trasladan automáticamente.</WorkflowHint> : undefined} onCancel={() => setEditing(null)} onSubmit={async version => {
    if (editing === 'restart' && collaboration.terminatedAt) {
      const action: service.AgreementAction = { action: 'RESTART', expectedCutOff: collaboration.terminatedAt, version };
      if (await run(action, async key => { const result = await service.decideCollaboration(collaboration.id, action, key); onOpen?.(result.id); })) setEditing(null);
    } else if (await mutate({ action: 'VERSION', version })) setEditing(null);
  }} />;
  const changingEnd = management === 'reschedule' && canChangeEnd;
  const schedulingEnd = management === 'terminate' && !collaboration.terminatedAt;
  const suspending = management === 'suspend' && canSuspend;
  const partner = isOrigin ? collaboration.recipient.name : collaboration.origin.name;
  const actions = !collaboration.terminatedAt && <ActionsMenu context="del acuerdo" items={[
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
      <WorkflowBadge label="Acuerdo suspendido" />
      <WorkflowHint>La reactivación requiere la conformidad de ambos profesionales.</WorkflowHint>
      <Button variant="outline" disabled={busy || collaboration.resumeRequestedBy === (isOrigin ? collaboration.origin.id : collaboration.recipient.id)} onPress={() => void mutate({ action: 'RESUME', revision: collaboration.revision })}>{collaboration.resumeRequestedBy ? 'Confirmar reactivación' : 'Solicitar reactivación'}</Button>
    </Card>}
    {!collaboration.versions.length && actions}
    {collaboration.versions.map((version, index) => <Card key={version.id}><WorkflowColumns><View style={{ gap: 16 }}>
      <View style={[workflow.footer, {flexWrap:'nowrap'}]}>
        <View style={{flex:1}}>
          <WorkflowHeading title={`Versión ${version.number}`} subtitle={{
            PROPOSED:'Pendiente del receptor', ACCEPTED:'Aceptada por ambos',
            REJECTED:'Rechazada', SUPERSEDED:'Sustituida antes de aceptar',
          }[version.status]} />
        </View>
        {index === 0 && actions}
      </View>
      <View style={[styles.row, {alignItems:'stretch'}]}><WorkflowMetric label={'Origen · ' + collaboration.origin.name} value={version.originShareBps / 100 + '%'} /><WorkflowMetric label={'Atención · ' + collaboration.recipient.name} value={(10000 - version.originShareBps) / 100 + '%'} /></View><WorkflowHint>EUR · {version.territory}</WorkflowHint><Text>{version.accrualPolicy === 'ATTENDANCE_V2' ? 'Devengo por asistencia' : 'Devengo sobre base cobrada'} · Liquidación {version.settlementMode === 'SESSION' ? 'por sesión' : 'mensual'}</Text><Text>Desde {dateTime(version.validFrom)} · {version.validUntil ? 'Hasta '+getMadridDateKey(new Date(Date.parse(version.validUntil)-1)) : version.renewalMonths ? 'Renovación cada '+version.renewalMonths+' meses' : 'Indefinida'}</Text>
      <Text>{version.reciprocal ? `Derivación mutua · Este acuerdo cubre las derivaciones de ${collaboration.origin.name} a ${collaboration.recipient.name}. Para el sentido inverso debéis aceptar un segundo acuerdo.` : 'Derivación del origen al receptor'}</Text>{!!version.additionalConditions && <Text>Condiciones adicionales · {version.additionalConditions}</Text>}<WorkflowHeading title="Objeto y servicios" /><Text>{version.object}</Text><Text>Alcance: {version.scope} · {version.sessionTypes.map(type => type === 'VIDEO_CALL' ? 'Online' : type === 'PHONE_CALL' ? 'Telefónica' : 'Presencial').join(', ')}</Text><Text>Terminación: {version.terminationClause}</Text></View><View style={{ gap: 16 }}><WorkflowHeading icon="document-text-outline" title="Texto contractual de esta versión" /><WorkflowDisclosure key={version.id + version.status} title="contrato completo" initiallyOpen={version.status === "PROPOSED"}><Text>{version.contractText}</Text></WorkflowDisclosure><Text>Origen: {version.originIdentity.name} · {version.originIdentity.taxId} · {version.originIdentity.address}. Aceptado el {dateTime(version.originAcceptedAt)}.</Text>{version.recipientIdentity ? <Text>Receptor: {version.recipientIdentity.name} · {version.recipientIdentity.taxId} · {version.recipientIdentity.address}. Aceptado el {dateTime(version.recipientAcceptedAt!)}.</Text> : null}{version.responseReason ? <Text>{version.responseReason}</Text> : null}
    {!isOrigin && version.status === 'PROPOSED' && !collaboration.terminatedAt ? <><Check checked={attested} onChange={setAttested} label="Soy autónomo habilitado en este territorio y acepto el texto y las condiciones de esta versión" /><Button loading={busy} disabled={!attested} onPress={() => void mutate({ action: 'ACCEPT_VERSION', versionId: version.id, autonomousAndAuthorized: true })}>Aceptar versión {version.number}</Button><Field label="Motivo si rechazas el acuerdo" value={reason} onChangeText={setReason} multiline /><Button variant="outline" disabled={busy || !reason.trim()} onPress={() => void mutate({ action: 'REJECT_VERSION', versionId: version.id, reason })}>Rechazar esta versión</Button></> : null}
  </View></WorkflowColumns></Card>)}
    {(suspending || schedulingEnd || changingEnd) && <DetailDialog visible busy={busy} maxWidth={610}
      title={suspending ? 'Suspender nuevas derivaciones' : changingEnd ? 'Cambiar o cancelar finalización' : 'Finalizar colaboración económica'}
      onClose={() => openManagement(null)}>
      <Text title>{partner}</Text>
      {suspending ? <>
        <WorkflowHint>La reactivación requiere la conformidad de ambos profesionales.</WorkflowHint>
        <Field required label="Motivo de suspensión" value={reason} onChangeText={setReason} editable={!busy} />
      </> : <>
        <WorkflowDate label={changingEnd ? 'Nueva fecha de finalización' : 'Fecha de corte futura'} value={cutOff} onChangeText={setCutOff} disabled={busy} />
        <Field required label={changingEnd ? 'Motivo del cambio' : 'Motivo y cumplimiento de la cláusula aceptada'} multiline value={reason} onChangeText={setReason} editable={!busy} />
        <WorkflowHint>{changingEnd
          ? 'La fecha debe seguir siendo futura. Cancelar la finalización permite nuevas incorporaciones mientras el acuerdo esté vigente.'
          : 'Se conservan la atención del paciente y las obligaciones de sesiones elegibles anteriores al corte.'}</WorkflowHint>
        {schedulingEnd && <WorkflowHint>Las sesiones anteriores al cierre conservan sus condiciones. Puedes seguir revisando facturas y registrando los cobros pendientes.</WorkflowHint>}
      </>}
      {managementError ? <Text error>{managementError}</Text> : null}
      {suspending && <Button loading={busy} disabled={!reason.trim()}
        onPress={() => void submitManagement({ action:'SUSPEND', revision:collaboration.revision, reason })}>Suspender nuevas derivaciones</Button>}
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
