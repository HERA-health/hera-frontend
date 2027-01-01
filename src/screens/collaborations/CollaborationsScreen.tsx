import { useOptionalProfessionalClinicWorkspace } from '../../contexts/ProfessionalClinicWorkspaceContext';
import { agreementShare } from './agreementShare';
import { useAgreementRefresh, useCollaborationClock } from './useCollaborationClock';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text as NativeText, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { SimpleDropdown } from '../../components/common/SimpleDropdown';
import { ReferralLoadError, ReferralPagination, controlStyles } from '../referrals/ReferralControls';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import * as Crypto from 'expo-crypto';
import { WorkflowButton as Button, WorkflowCaseButton, WorkflowHeader, WorkflowDetailHeader, WorkflowRefreshButton, WorkflowHeading, WorkflowColumns, WorkflowEmpty, WorkflowBadge, WorkflowHint, WorkflowTabs, workflow } from '../referrals/WorkflowUI';
import { useAuth } from '../../contexts/AuthContext';
import { useTheme } from '../../contexts/ThemeContext';
import { getErrorMessage } from '../../constants/errors';
import type { AppNavigationProp, RootStackParamList } from '../../constants/types';
import * as service from '../../services/collaborationService';
import { ReferralPatientSelector } from '../referrals/ReferralPatientSelector';
import { rememberCollaborationIntent, clearPendingCollaborationIntent } from '../../services/pendingReferralIntent';
import { ReferralCard as Card, ReferralText as Text, ReferralField as Field, dateTime, styles } from '../referrals/ReferralElements';
import { CollaborationAgreement, CollaborationTermsForm, type CollaborationRun } from './CollaborationAgreement';
import { ProfessionalNetwork } from './ProfessionalNetwork';
import { CollaborationSessions } from './CollaborationSessions';
import { CollaborationOverview } from './CollaborationOverview';
import { CollaborationPeriods } from './CollaborationPeriods';

function SharedAgenda() {
  const navigation=useNavigation<AppNavigationProp>();
  const [recipient,setRecipient]=useState<string>();
  const [page,setPage]=useState(0);
  const [retry,setRetry]=useState(0);
  const [rows,setRows]=useState<service.SharedAgenda>();
  const [error,setError]=useState(false);
  useFocusEffect(useCallback(()=>{
    let live=true,loading=false;
    setRows(undefined);setError(false);
    const refresh=async()=>{
      if(!live||loading)return;
      loading=true;
      try{
        const data=await service.sharedAgenda(page,recipient);
        if(live){setRows(data);setError(false);}
      }catch{if(live){setRows(undefined);setError(true);}}
      finally{loading=false;}
    };
    void refresh();
    const timer=setInterval(()=>void refresh(),60000);
    return ()=>{live=false;clearInterval(timer);};
  },[page,recipient,retry]));
  return <>
    <WorkflowHeading title="Agenda de derivaciones" subtitle="Próximas citas de pacientes que han autorizado el seguimiento. Solo lectura."/>
    {error ? <Button onPress={()=>setRetry(r=>r+1)}>Volver a consultar la agenda</Button> : !rows ? <ActivityIndicator/> : <>
      <View style={workflow.actions}>{[{id:'',name:'Todos'},...rows.professionals].map(person=>
        <Button key={person.id} size="small" variant={(recipient??'')===person.id?'primary':'outline'} onPress={()=>{setRecipient(person.id||undefined);setPage(0);}}>{person.name}</Button>)}</View>
      {!rows.items.length && <WorkflowHint>No hay próximas citas autorizadas en esta vista.</WorkflowHint>}
      {rows.items.map(r=><Card key={r.id}>
      <View style={workflow.footer}>
        <View style={{ flexGrow: 1, flexBasis: 185, gap: 5 }}>
          <WorkflowHeading icon="calendar-outline" title={r.patientName || 'Caso '+r.referralId.slice(-8)}
            subtitle={rows.professionals.find(p=>p.id===r.recipientId)?.name}/>
          <Text>{dateTime(r.date)} · {r.duration} min</Text>
        </View>
        <WorkflowBadge label={r.status==='CONFIRMED'?'Confirmada':'Pendiente'} tone={r.status==='CONFIRMED'?'success':'pending'}/>
        <WorkflowCaseButton onPress={()=>navigation.navigate('Referrals',{id:r.referralId})}>Ver derivación</WorkflowCaseButton>
      </View>
      </Card>)}
      <View style={workflow.actions}>{page>0 && <Button onPress={()=>setPage(page-1)}>Anterior</Button>}{rows.hasMore && <Button onPress={()=>setPage(page+1)}>Siguiente</Button>}</View>
    </>}
  </>;
}

function CollaborationPatients({ collaboration,versionId }: { collaboration: service.Collaboration;versionId?:string }) {
  const navigation = useNavigation<AppNavigationProp>(); const [page, setPage] = useState(0); const [data, setData] = useState<service.Page<service.CollaborationPatient>>({ items: [], hasMore: false });
  const [loading, setLoading] = useState(true); const [error, setError] = useState(''); const generation = useRef(0);
  const { theme } = useTheme();
  const [choosingPatient, setChoosingPatient] = useState(false);
  const [resolving,setResolving]=useState(false);
  const [resolution,setResolution]=useState<service.PauseResolution>();
  const version = collaboration.versions.find(v => v.status === 'ACCEPTED' && new Date(v.validFrom) <= new Date() && (!v.validUntil || new Date(v.validUntil) > new Date()));
  const load = useCallback(async () => { const current = ++generation.current; setLoading(true); setError(''); try { const rows = await service.listPatients(collaboration.id, page,versionId); if (current === generation.current) setData(rows); } catch (err) { if (current === generation.current) setError(getErrorMessage(err, 'No se pudieron cargar las incorporaciones.')); } finally { if (current === generation.current) setLoading(false); } }, [collaboration.id, page,versionId]);
  useFocusEffect(useCallback(() => { void load(); return () => { generation.current++; }; }, [load]));
  const canPropose = collaboration.role === 'ORIGIN' && version && (!collaboration.terminatedAt || Date.parse(collaboration.terminatedAt)>Date.now()) && !collaboration.suspendedAt;
  const change=collaboration.versions.find(v=>v.id===versionId && v.publishedByOrigin);
  const previous=change && collaboration.versions.find(v=>v.number<change.number && v.status==='ACCEPTED' &&
    Date.parse(v.validFrom)<=Date.parse(change.validFrom) && (!v.validUntil || Date.parse(v.validUntil)>=Date.parse(change.validFrom)));
  const formatMoney=(cents:number)=>(cents/100).toLocaleString('es-ES',{style:'currency',currency:'EUR'});
  return <>
    {change && <Card>
      <WorkflowHeading icon="swap-horizontal-outline" title={'Cambio de reparto · Versión\u00a0'+change.number}
        subtitle={collaboration.origin.name+' · Desde '+dateTime(change.validFrom)+(change.validUntil?' hasta '+ dateTime(change.validUntil):'')}/>
      <View style={workflow.fieldRow}>
        {previous && <View style={[workflow.field, { backgroundColor: theme.bg, padding: 16, borderRadius: 12, gap: 5 }]}>
          <WorkflowHint>Antes · Versión {previous.number}</WorkflowHint>
          <Text>{agreementShare(previous)}</Text>
        </View>}
        <View style={[workflow.field, { backgroundColor: theme.secondaryMuted, padding: 16, borderRadius: 12, gap: 5 }]}>
          <WorkflowHint>Nuevo reparto</WorkflowHint>
          <NativeText style={{ color: theme.textPrimary, fontFamily: theme.fontSansBold, fontSize: 18, lineHeight: 24 }}>
            {agreementShare(change)}
          </NativeText>
        </View>
      </View>
      <WorkflowHint>Se aplica según la fecha de cada sesión. No necesitas aceptarlo. Si tienes dudas, contacta con {collaboration.origin.name}.</WorkflowHint>
    </Card>}
    <WorkflowHeader title={change?'Pacientes activos afectados':'Pacientes incorporados'} subtitle="El reparto se aplica a las derivaciones autorizadas y aceptadas. Se excluyen los pacientes que ya recibían atención de este profesional."
    action={canPropose && <Button size="small" glyph="person-add-outline" onPress={() => setChoosingPatient(true)}>Proponer una incorporación</Button>} />
    {canPropose && choosingPatient && <ReferralPatientSelector onClose={() => setChoosingPatient(false)}
      onSelect={clientId => navigation.navigate('Referrals', { clientId, agreementVersionId: version.id })} />}
    {loading ? <ActivityIndicator accessibilityLabel="Cargando incorporaciones" /> : null}{error ? <><Text error>{error}</Text><Button onPress={() => void load()}>Reintentar</Button></> : null}{!loading && !error && !data.items.length ? <WorkflowEmpty icon="people-outline" title="Aún no hay incorporaciones" description="Los pacientes aparecerán cuando hayan autorizado la propuesta y el receptor haya aceptado el caso." /> : null}
    {collaboration.suspendedAt && collaboration.role==='ORIGIN' && <Button variant="outline" loading={resolving} onPress={async()=>{
      if(resolving) return;
      setResolving(true);
      try{setResolution(await service.continuePause(collaboration.id));await load();}
      catch(err){setError(getErrorMessage(err,'Revisa las devoluciones pendientes.'));}
      finally{setResolving(false);}
    }}>Comprobar cancelaciones y devoluciones</Button>}
    {data.items.map(patient => <Card key={patient.id}>
      <WorkflowHeading icon="person-outline" title={patient.patientName || "Incorporación aceptada"}
        subtitle={'Referencia ' + patient.referralId.slice(-8) + ' · Incorporación aceptada el ' + dateTime(patient.activatedAt)} />
      {patient.remuneration && (patient.remuneration.amounts?.length ?
        patient.remuneration.amounts.map((amount,index)=>
          <View key={index} style={[workflow.footer, { borderTopWidth: 1, borderColor: theme.borderLight, paddingTop: 12, gap: 8 }]}>
            <View style={{ flexBasis: 180, flexGrow: 1, gap: 3 }}>
              <Text>{{VIDEO_CALL:'Videollamada',IN_PERSON:'Presencial',PHONE_CALL:'Teléfono'}[amount.type] ?? amount.type} · {amount.duration} min</Text>
              {amount.beforeCents != null && <WorkflowHint>Antes {formatMoney(amount.beforeCents)}</WorkflowHint>}
            </View>
            <View style={{ gap: 3 }}>
              <WorkflowHint>Previsto por atención</WorkflowHint>
              <NativeText style={{ color: theme.textPrimary, fontFamily: theme.fontSansBold, fontSize: 21 }}>{formatMoney(amount.recipientCents)}</NativeText>
            </View>
          </View>) :
        <WorkflowHint>Desde {dateTime(patient.remuneration.validFrom)} · {patient.remuneration.recipientCents==null
          ? 'Sin reservas con tarifa en este tramo. El importe se calculará al reservar.'
          : 'Hasta '+formatMoney(patient.remuneration.recipientCents)+' por sesión.'}
          {patient.remuneration.recipientBps!=null?' · '+patient.remuneration.recipientBps/100+' %':''}</WorkflowHint> )}
      {patient.status==='ACCEPTED' && resolution?.outcomes.some(item=>item.referralId===patient.referralId && item.state==='RETRY') &&
        <Text error>No se pudo completar el cambio. La decisión está guardada. Comprueba las citas y vuelve a intentarlo.</Text>}
      {patient.pauseDecision && <WorkflowHint>{patient.status==='FINISHED'
        ? patient.pauseDecision==='RETURN' ? 'Paciente recuperado. Consulta las reservas pendientes en el caso.' : 'Cambio completado'
        : patient.replacementStatus==='ACCEPTED' ? 'Aceptada. Esperando cancelación o devolución.'
        : patient.replacementStatus==='PENDING_RECIPIENT' ? 'Esperando respuesta del nuevo profesional'
        : {KEEP:'Se mantienen las citas',RETURN:'Esperando cancelación o devolución',REASSIGN:collaboration.role==='ORIGIN'?'Elige a quién enviar el caso':'Pendiente de reasignación',FINISH:'Finalización pendiente de cancelación o devolución'}[patient.pauseDecision]}</WorkflowHint>}
      <View style={workflow.actions}>
        <Button variant="secondary" glyph="folder-open-outline" onPress={() => navigation.navigate('Referrals', { id: patient.replacementId ?? patient.referralId })}>{patient.replacementId ? 'Ver nueva derivación' : patient.pauseDecision==='REASSIGN' && patient.status==='ACCEPTED' && collaboration.role==='ORIGIN' ? 'Elegir profesional' : patient.pauseDecision==='RETURN' && patient.status==='FINISHED' && collaboration.role==='ORIGIN' ? 'Revisar nuevas reservas' : 'Ver caso y citas'}</Button>
        {patient.pauseDecision && patient.status==='ACCEPTED' && patient.pauseDecision!=='KEEP' && <Button variant="outline" glyph="wallet-outline" onPress={()=>navigation.navigate('Collaborations',{id:collaboration.id,tab:'sessions'})}>Revisar cobros y devoluciones</Button>}
        {collaboration.role === 'RECIPIENT' ? <Button variant="outline" glyph="person-outline" onPress={() => navigation.navigate('ClientProfile', { clientId: patient.clientId })}>Abrir ficha del paciente</Button> : null}
      </View></Card>)}
    {!error && (data.hasMore || page > 0) ? <ReferralPagination page={page} hasMore={data.hasMore} loading={loading} onChange={setPage} /> : null}</>;
}

function CollaborationDetail({ id, initialTab, versionId, periodId, onBack, onOpen, run, busy, onStepChange }: { onStepChange: () => void; id: string; initialTab?: 'sessions' | 'periods' | 'patients' | 'summary'; versionId?:string; periodId?: string; onBack: () => void; onOpen: (id: string) => void; run: CollaborationRun; busy: boolean }) {
  const navigation = useNavigation<AppNavigationProp>();
  const [data, setData] = useState<service.Collaboration | null>(null); const [error, setError] = useState(''); const [loading, setLoading] = useState(true); const [tab, setTab] = useState<string>(initialTab ?? 'agreement'); const generation = useRef(0);
  const load = useCallback(async (silent = false) => { const current = ++generation.current; if (!silent) setLoading(true); setError(''); try { const detail = await service.getCollaboration(id); if (generation.current === current) setData(detail); } catch (err) { if (generation.current === current) setError(getErrorMessage(err, 'No se pudo cargar el reparto.')); } finally { if (generation.current === current) setLoading(false); } }, [id]);
  useFocusEffect(useCallback(() => { void load(); return () => { generation.current++; }; }, [load]));
  useAgreementRefresh(useCallback(() => { void load(true); }, [load]), !busy && !loading && tab === 'agreement');
  const runAndRefresh: CollaborationRun = async (values, action, onError) => { const success = await run(values, action, onError); await load(true); if(success && values && typeof values==='object' && 'action' in values && values.action==='SUSPEND'){setTab('patients');onStepChange();} if (success && values && typeof values === 'object' && 'action' in values && (values.action === 'VERSION' || values.action === 'ACCEPT_VERSION')) onStepChange(); return success; };
  const { theme } = useTheme();
  const failedDelivery = data?.deliveries.some(d => d.status === 'FAILED');
  const partner = data?.role === 'ORIGIN' ? data.recipient.name : data?.origin.name;
  return <>
    <WorkflowDetailHeader title={partner ? 'Colaboración con ' + partner : 'Colaboración'}
      backLabel="Volver a colaboradores" onBack={onBack}
      refresh={{ onPress: () => void load(), loading, disabled: busy }} />
    {error ? <Text error>{error}</Text> : null}
    {data ? <>
      <View style={[workflow.footer, { gap: 8 }]}>
        <View style={{ flexGrow: 1, flexBasis: 575, minWidth: 0, maxWidth: '100%' }}>
          <WorkflowTabs value={tab} disabled={busy} onSelect={setTab} options={[{value:'summary',label:'Resumen'},{value:'agreement',label:'Condiciones'},{value:'patients',label:'Pacientes'},{value:'sessions',label:'Sesiones y cobros'},{value:'periods',label:'Liquidaciones'}]} />
        </View>
        {!!data.deliveries.length && !failedDelivery && <View style={[workflow.inline, { gap: 6 }]}>
          <Ionicons name="mail-outline" size={16} color={theme.textSecondary}/>
          <NativeText style={{ color: theme.textSecondary, fontSize: 14, fontFamily: theme.fontSans, flexShrink: 1 }}>Hay avisos por correo pendientes.</NativeText>
        </View>}
      </View>
      {failedDelivery && <View style={[workflow.actions, { backgroundColor: theme.warningBg, borderRadius: 12, padding: 14 }]}>
        <View style={{ flexGrow: 1, flexBasis: 240 }}><WorkflowHint>Hay avisos por correo fallidos. El reparto y sus registros están guardados.</WorkflowHint></View>
        <Button size="small" variant="outline" glyph="refresh-outline" disabled={busy}
          onPress={() => void runAndRefresh({ action: 'RETRY_NOTIFICATIONS', id }, () => service.retryNotifications(id))}>
          Reintentar avisos
        </Button>
      </View>}
      {tab==='summary' && data.role==='RECIPIENT' && data.versions[0]?.publishedByOrigin && <Card>
        <Text title>{data.origin.name} ha actualizado el reparto de vuestra colaboración.</Text>
        <WorkflowHint>Este aviso es solo informativo y no tienes que aceptarlo. Hera no fija ni interviene en estas condiciones: son un pacto entre vosotras. Si no estás de acuerdo, ponte en contacto con {data.origin.name}.</WorkflowHint>
        <Button variant="secondary" glyph="people-outline" onPress={()=>setTab('patients')}>Ver pacientes e importes por sesión</Button>
      </Card>}
      {tab==='summary' && !!data.peers?.length && <Card><Text title>Otros profesionales de la red</Text>{data.peers.map(p=><Text key={p.id}>{p.name} · {p.specialization}</Text>)}</Card>}
      {tab === 'summary' ? <CollaborationOverview collaboration={data} onTab={setTab}/> : tab === 'agreement' ? <CollaborationAgreement onOpen={onOpen} collaboration={data} busy={busy || loading} run={runAndRefresh} /> : tab === 'patients' ? <CollaborationPatients versionId={versionId} collaboration={data} /> : tab === 'sessions' ? <CollaborationSessions collaboration={data} busy={busy} run={run} /> : <CollaborationPeriods onBilling={(month, periodId) => navigation.navigate('ProfessionalBilling', { agreementId: id, month, periodId })} initialPeriod={periodId} collaboration={data} busy={busy} run={run} />}
    </> : null}</>;
}

export function CollaborationsScreen({ route, navigation }: NativeStackScreenProps<RootStackParamList, 'Collaborations'>) {
  const { isAuthenticated, user } = useAuth(); const { theme } = useTheme(); const id = route.params?.id;
  const [page, setPage] = useState(0); const [status, setStatus] = useState<string>(); const [data, setData] = useState<Awaited<ReturnType<typeof service.listCollaborations>> | null>(null); const [loading, setLoading] = useState(false); const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const [creating, setCreating] = useState(false); const [email, setEmail] = useState('');
  const [listTab, setListTab] = useState<'network' | 'agreements' | 'agenda'>('network');
  const [partnerName,setPartnerName] = useState('');
  const [draftLink, setDraftLink] = useState<string>();
  const now = useCollaborationClock(data?.items.flatMap(item => [item.terminatedAt, item.version.validUntil]) ?? []);
  const generation = useRef(0); const submitting = useRef(false); const commands = useRef(new Map<string, string>()); const scroll = useRef<ScrollView>(null);
  const showAgreements = isAuthenticated && user?.type === 'professional' && !id && !creating && listTab === 'agreements';
  const load = useCallback(async (silent = false) => {
    if (!showAgreements) return;
    const current = ++generation.current;
    if (!silent) setLoading(true);
    try {
      const rows = await service.listCollaborations(page, status);
      if (generation.current === current) { setData(rows); setError(''); }
    } catch (err) {
      if (generation.current === current) setError(getErrorMessage(err, 'No se pudo cargar la bandeja.'));
    } finally { if (generation.current === current) setLoading(false); }
  }, [showAgreements, page, status]);
  useFocusEffect(useCallback(() => { void load(); return () => { generation.current++; }; }, [load]));
  useAgreementRefresh(useCallback(() => { void load(true); }, [load]), showAgreements && !loading);
  const scheduledFilterExpired = !!data?.items.some(item => status === 'ENDING' ? item.terminatedAt && Date.parse(item.terminatedAt) <= now
    : status === 'PENDING' && item.version.validUntil && Date.parse(item.version.validUntil) <= now);
  useEffect(() => { if (scheduledFilterExpired) void load(); }, [scheduledFilterExpired, load]);
  useEffect(() => { if (isAuthenticated && id) clearPendingCollaborationIntent(); }, [isAuthenticated, id]);
  const run: CollaborationRun = async (values, operation, onError) => {
    if (submitting.current) return false; submitting.current = true; setBusy(true); setError('');
    const fingerprint = JSON.stringify(values); const key = commands.current.get(fingerprint) ?? Crypto.randomUUID(); commands.current.set(fingerprint, key);
    try { await operation(key); commands.current.delete(fingerprint); return true; }
    catch (err) {
      (onError ?? setError)(getErrorMessage(err, 'No se pudo completar la operación. Puedes reintentar con los mismos datos.'));
      if (!onError) scroll.current?.scrollTo({ y: 0, animated: false });
      return false;
    } finally { setBusy(false); submitting.current = false; }
  };
  const networkHome = !id && !creating && listTab === 'network';
  const clinic = useOptionalProfessionalClinicWorkspace();
  const listTabs = <WorkflowTabs value={listTab as 'network' | 'agreements' | 'referrals' | 'clinic' | 'agenda'} options={[...(clinic?.contexts.length ? [{value:'clinic' as const,label:'Mi clínica'}] : []),{value:'network',label:'Mi red'},{value:'agreements',label:'Repartos'},{value:'referrals',label:'Derivaciones'},{value:'agenda',label:'Agenda'}]} onSelect={value => { if (value === 'clinic') navigation.navigate('ProfessionalClinicWorkspace'); else if (value === 'referrals') navigation.navigate('Referrals'); else { setPage(0); setStatus(undefined); setListTab(value); } }} />;
  const scrollToTop = () => scroll.current?.scrollTo({y:0,animated:false});
  if (!isAuthenticated) return <ScrollView contentContainerStyle={workflow.page}><Card><Text title>Tu colaboración privada</Text><Text>Accede con el correo al que se envió la propuesta. Si aún no tienes cuenta profesional, créala con ese mismo correo.</Text><Button onPress={async () => { if (id) await rememberCollaborationIntent(id, route.params); navigation.navigate('Login', { userType: 'PROFESSIONAL' }); }}>Entrar como profesional</Button><Button variant="outline" onPress={async () => { if (id) await rememberCollaborationIntent(id, route.params); navigation.navigate('Register', { userType: 'PROFESSIONAL' }); }}>Crear cuenta profesional</Button></Card></ScrollView>;
  if (user?.type !== 'professional') return <ScrollView contentContainerStyle={workflow.page}><Card><Text>Esta área está disponible para las cuentas de los profesionales que participan en el reparto.</Text></Card></ScrollView>;
  return <ScrollView ref={scroll} style={{ backgroundColor: theme.bg }} contentContainerStyle={[workflow.page, !!id && !id.startsWith('red-') && { gap: 12 }]} keyboardShouldPersistTaps="handled">{!networkHome && !id && <WorkflowHeader eyebrow="TU RED PROFESIONAL" title={creating ? "Proponer condiciones" : "Colaboradores"} subtitle={creating ? "Prepara las modalidades, el reparto y la vigencia que revisaréis ambos." : "Colaboraciones entre profesionales independientes para acompañar la continuidad de la atención."} />}{error && (id || creating) ? <ReferralLoadError message={error} /> : null}
    {!id && !creating && !networkHome ? listTabs : null}
    {id?.startsWith('red-') ? <ProfessionalNetwork onStepChange={scrollToTop} link={id.slice(4)} onOpen={link => navigation.setParams({ id: 'red-' + link })} onBack={() => navigation.setParams({ id: undefined,versionId:undefined,tab:undefined })} onAgreement={(address, link, name) => { setPartnerName(name); setDraftLink(link); setEmail(address); setCreating(true); navigation.setParams({ id: undefined,versionId:undefined,tab:undefined }); }} /> : id ? <CollaborationDetail onStepChange={scrollToTop} key={[id, route.params?.tab, route.params?.periodId,route.params?.versionId].join('/')} id={id} initialTab={route.params?.tab} versionId={route.params?.versionId} periodId={route.params?.periodId} onOpen={nextId => navigation.setParams({ id: nextId,versionId:undefined,tab:undefined })} busy={busy} run={run} onBack={() => { setError(''); navigation.setParams({ id: undefined,versionId:undefined,tab:undefined }); }} /> : creating ? <CollaborationTermsForm draftLink={draftLink} busy={busy} partnerName={partnerName} partnerEmail={email} onCancel={() => setCreating(false)} onSubmit={async version => { await run({ action: 'CREATE', email, version }, async key => { if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) throw new Error('Revisa el correo profesional del destinatario.'); const result = await service.createCollaboration(email.trim(), version, key); setCreating(false); setListTab('agreements'); navigation.setParams({ id: result.id }); }); }} /> : listTab==='agenda' ? <SharedAgenda/> : listTab === 'network' ? <ProfessionalNetwork onStepChange={scrollToTop} navigationTabs={listTabs} onOpen={link => navigation.setParams({ id: 'red-' + link })} onBack={() => navigation.setParams({ id: undefined,versionId:undefined,tab:undefined })} onAgreement={(address, link, name) => { setPartnerName(name); setDraftLink(link); setEmail(address); setCreating(true); navigation.setParams({ id: undefined,versionId:undefined,tab:undefined }); }} /> : <><View style={workflow.footer}><WorkflowHeading title="Repartos" /><WorkflowRefreshButton loading={loading} onPress={() => void load()} /></View>
      <View style={listStyles.toolbar}><View style={listStyles.filters}><View style={controlStyles.filter}><NativeText style={[controlStyles.label, { color: theme.textSecondary, fontFamily: theme.fontSansMedium }]}>Estado</NativeText><SimpleDropdown compact presentation="portal" accessibilityLabel="Filtrar colaboraciones por estado" options={[{ value: 'ALL', label: 'Todos los estados' }, { value: 'PENDING', label: 'Pendientes' }, { value: 'ACTIVE', label: 'Vigentes' }, { value: 'REJECTED', label: 'Rechazados' }, { value: 'SUSPENDED', label: 'Suspendidos' }, { value: 'ENDING', label: 'Finalización programada' }, { value: 'TERMINATED', label: 'Finalizados' }]} value={status ?? 'ALL'} highlightSelection={!!status} onSelect={value => { setPage(0); setStatus(value === 'ALL' ? undefined : value); }} /></View>{status ? <Button size="small" variant="ghost" style={controlStyles.action} onPress={() => { setPage(0); setStatus(undefined); }}>Limpiar filtros</Button> : null}</View></View>
        <WorkflowHint>Cuando se acepte la invitación podrás derivar pacientes con el reparto configurado.</WorkflowHint>
      {!data?.eligibility.length && data ? <Card><Text>{data.unavailableReason === 'PSYCHIATRY' ? 'En psiquiatría puedes orientar a tu paciente con los perfiles públicos del Directorio HERA. Consultarlos no comparte sus datos ni crea un reparto económico.' : data.unavailableReason === 'PROFESSION_REQUIRED' ? 'Indica tu tipo profesional en el perfil para consultar las opciones de colaboración disponibles.' : 'Las nuevas colaboraciones económicas no están disponibles en este momento. Tus repartos y liquidaciones anteriores siguen accesibles.'}</Text><Button size="small" style={controlStyles.action} variant="ghost" onPress={() => data.unavailableReason === 'PSYCHIATRY' ? navigation.navigate('PublicSpecialists') : navigation.navigate('Referrals')}>{data.unavailableReason === 'PSYCHIATRY' ? 'Explorar el Directorio' : 'Abrir derivaciones'}</Button></Card> : null}
      {error ? <ReferralLoadError message={error} loading={loading} onRetry={() => void load()} /> : null}
      {loading ? <ActivityIndicator accessibilityLabel="Cargando colaboradores" /> : null}{data && !loading && !error && !data.items.length ? <WorkflowColumns><WorkflowEmpty icon="people-outline" title="No hay repartos en esta vista" description={status ? "No hay colaboraciones con el estado seleccionado. Prueba con todos los estados." : data.eligibility.length ? "Propón condiciones desde «Mi red». Aquí puedes revisar las propuestas y las colaboraciones confirmadas." : "Aquí se muestran tus repartos anteriores. En este momento no puedes crear nuevas colaboraciones económicas."} action={status ? <Button variant="outline" onPress={() => { setStatus(undefined); setPage(0); }}>Ver todos los repartos</Button> : undefined} /><Card><WorkflowHeading icon="git-network-outline" title="Cómo funciona" /><WorkflowHeading number="01" title="Proponéis las condiciones" subtitle="Modalidades, reparto y vigencia claros para ambas partes." /><WorkflowHeading number="02" title="Enviáis los casos" subtitle="El receptor revisa el caso. En el Directorio, el paciente autoriza primero el envío." /><WorkflowHeading number="03" title="Seguís la colaboración" subtitle="Consultad sesiones, cobros declarados, facturas y liquidaciones." /></Card></WorkflowColumns> : null}
      {!loading && !error && data?.items.map(item => {
        const expired = !!item.version.validUntil && Date.parse(item.version.validUntil) <= now;
        const pending = item.version.status === 'PROPOSED' && !expired && !item.terminatedAt;
        const outgoing = item.role === 'ORIGIN';
        const terms = item.effectiveVersion ?? item.version;
        const both = pending && item.version.proposalDirection === 'BOTH';
        const referring = outgoing !== (pending && item.version.proposalDirection === 'RECEIVE');
        const state = item.terminatedAt ? Date.parse(item.terminatedAt) > now ? 'Finalización programada' : 'Finalizada'
          : item.suspendedAt ? 'En pausa' : item.changesRequested ? 'Modificaciones solicitadas'
          : pending ? outgoing ? 'Pendiente del receptor' : 'Pendiente de tu respuesta'
          : item.effectiveVersion ? 'Activa · Versión ' + item.effectiveVersion.number
          : item.version.status === 'REJECTED' ? 'Rechazada'
          : expired ? 'Caducada' : 'Confirmada · Vigencia futura';
        return <Card key={item.id}>
          <View style={workflow.footer}><WorkflowHeading icon="people-outline" title={outgoing ? item.recipientName : item.originName} /><WorkflowBadge label={state} tone={pending || item.changesRequested ? 'pending' : item.effectiveVersion && !item.suspendedAt && !item.terminatedAt ? 'success' : 'neutral'} /></View>
          <WorkflowHint>{both ? 'Bidireccional' : referring ? 'Tú derivas' : 'Tú atiendes al paciente'}</WorkflowHint>
          <Text>{item.effectiveVersion ? 'Versión vigente ' + item.effectiveVersion.number : 'Última propuesta'} · {agreementShare(terms)}</Text>
          {item.terminatedAt && <Text>Fecha de cierre · {dateTime(item.terminatedAt)}</Text>}
          {item.effectiveVersion && item.version.status === 'REJECTED' && <WorkflowHint>Última propuesta rechazada</WorkflowHint>}
          <Button variant={pending && !outgoing ? "primary" : "secondary"} glyph="document-text-outline" onPress={() => navigation.setParams({ id: item.proposalLink ? 'red-' + item.proposalLink : item.id })}>{item.changesRequested && outgoing ? 'Revisar solicitud' : pending && !outgoing && !item.changesRequested ? 'Revisar propuesta' : 'Revisar colaboración'}</Button>
        </Card>;
      })}
      {!error && data && (data.items.length > 0 || page > 0) ? <ReferralPagination page={page} hasMore={data.hasMore} loading={loading} onChange={setPage} /> : null}
    </>}
  </ScrollView>;
}

const listStyles = StyleSheet.create({
  toolbar: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12 },
  filters: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', gap: 8, flexGrow: 1, flexBasis: 260 },
  invite: { minHeight: 44, borderRadius: 10, alignSelf: 'flex-end' },
});
