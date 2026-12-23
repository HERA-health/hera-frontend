import { agreementShare } from './agreementShare';
import { useAgreementRefresh, useCollaborationClock } from './useCollaborationClock';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text as NativeText, useWindowDimensions, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { SimpleDropdown } from '../../components/common/SimpleDropdown';
import { ReferralLoadError, ReferralPagination, controlStyles } from '../referrals/ReferralControls';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import * as Crypto from 'expo-crypto';
import { WorkflowButton as Button, WorkflowHeader, WorkflowHeading, WorkflowColumns, WorkflowEmpty, WorkflowBadge, WorkflowHint, WorkflowTabs, workflow } from '../referrals/WorkflowUI';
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

function CollaborationPatients({ collaboration }: { collaboration: service.Collaboration }) {
  const navigation = useNavigation<AppNavigationProp>(); const [page, setPage] = useState(0); const [data, setData] = useState<service.Page<service.CollaborationPatient>>({ items: [], hasMore: false });
  const [loading, setLoading] = useState(true); const [error, setError] = useState(''); const generation = useRef(0);
  const [choosingPatient, setChoosingPatient] = useState(false);
  const version = collaboration.versions.find(v => v.status === 'ACCEPTED' && new Date(v.validFrom) <= new Date() && (!v.validUntil || new Date(v.validUntil) > new Date()));
  const load = useCallback(async () => { const current = ++generation.current; setLoading(true); setError(''); try { const rows = await service.listPatients(collaboration.id, page); if (current === generation.current) setData(rows); } catch (err) { if (current === generation.current) setError(getErrorMessage(err, 'No se pudieron cargar las incorporaciones.')); } finally { if (current === generation.current) setLoading(false); } }, [collaboration.id, page]);
  useEffect(() => { void load(); return () => { generation.current++; }; }, [load]);
  const canPropose = collaboration.role === 'ORIGIN' && version && !collaboration.terminatedAt && !collaboration.suspendedAt;
  return <><WorkflowHeader title="Pacientes incorporados" subtitle="El acuerdo se aplica a incorporaciones autorizadas y aceptadas. Los pacientes que B ya atendía quedan fuera del reparto."
    action={canPropose && <Button size="small" onPress={() => setChoosingPatient(true)}>Proponer una incorporación</Button>} />
    {canPropose && choosingPatient && <ReferralPatientSelector onClose={() => setChoosingPatient(false)}
      onSelect={clientId => navigation.navigate('Referrals', { clientId, agreementVersionId: version.id })} />}
    {loading ? <ActivityIndicator accessibilityLabel="Cargando incorporaciones" /> : null}{error ? <><Text error>{error}</Text><Button onPress={() => void load()}>Reintentar</Button></> : null}{!loading && !error && !data.items.length ? <WorkflowEmpty icon="people-outline" title="Aún no hay incorporaciones" description="Los pacientes aparecerán cuando hayan autorizado la propuesta y el receptor haya aceptado el caso." /> : null}
    {data.items.map(patient => <Card key={patient.id}><WorkflowHeading icon="person-outline" title={patient.patientName || "Incorporación aceptada"} /><Text>Referencia {patient.referralId.slice(-8)} · Incorporación aceptada el {dateTime(patient.activatedAt)}</Text><View style={workflow.actions}><Button variant="outline" onPress={() => navigation.navigate('Referrals', { id: patient.referralId })}>Abrir incorporación autorizada</Button>{collaboration.role === 'RECIPIENT' ? <Button variant="ghost" onPress={() => navigation.navigate('ClientProfile', { clientId: patient.clientId })}>Abrir mi ficha del paciente</Button> : null}</View></Card>)}
    {!error && (data.items.length > 0 || page > 0) ? <ReferralPagination page={page} hasMore={data.hasMore} loading={loading} onChange={setPage} /> : null}</>;
}

function CollaborationTitle({ name }: { name: string }) {
  const { theme } = useTheme();
  const compact = useWindowDimensions().width < 500;
  return <NativeText accessibilityRole="header" style={{ fontFamily:theme.fontHeading, color:theme.textPrimary, fontSize:compact ? 22 : 26, lineHeight:compact ? 27 : 32 }}>Colaboración con {name}</NativeText>;
}

function CollaborationDetail({ id, initialTab, periodId, onBack, onOpen, run, busy, onStepChange }: { onStepChange: () => void; id: string; initialTab?: 'sessions' | 'periods'; periodId?: string; onBack: () => void; onOpen: (id: string) => void; run: CollaborationRun; busy: boolean }) {
  const navigation = useNavigation<AppNavigationProp>();
  const [data, setData] = useState<service.Collaboration | null>(null); const [error, setError] = useState(''); const [loading, setLoading] = useState(true); const [tab, setTab] = useState<string>(initialTab ?? 'agreement'); const generation = useRef(0);
  const load = useCallback(async (silent = false) => { const current = ++generation.current; if (!silent) setLoading(true); setError(''); try { const detail = await service.getCollaboration(id); if (generation.current === current) setData(detail); } catch (err) { if (generation.current === current) setError(getErrorMessage(err, 'No se pudo cargar el acuerdo.')); } finally { if (generation.current === current) setLoading(false); } }, [id]);
  useFocusEffect(useCallback(() => { void load(); return () => { generation.current++; }; }, [load]));
  useAgreementRefresh(useCallback(() => { void load(true); }, [load]), !busy && !loading && tab === 'agreement');
  const runAndRefresh: CollaborationRun = async (values, action, onError) => { const success = await run(values, action, onError); await load(true); if (success && values && typeof values === 'object' && 'action' in values && (values.action === 'VERSION' || values.action === 'ACCEPT_VERSION')) onStepChange(); return success; };
  const failedDelivery = data?.deliveries.some(d => d.status === 'FAILED');
  return <><View style={workflow.footer}><Button size="small" variant="ghost" onPress={onBack}>Volver a colaboradores</Button><Button variant="ghost" onPress={() => void load()} disabled={busy}>Actualizar</Button></View>{loading && !data ? <ActivityIndicator accessibilityLabel="Cargando colaboración" /> : null}{error ? <Text error>{error}</Text> : null}
    {data ? <><CollaborationTitle name={data.role === 'ORIGIN' ? data.recipient.name : data.origin.name} /><WorkflowTabs value={tab} disabled={busy} onSelect={setTab} options={[{value:'summary',label:'Resumen'},{value:'agreement',label:'Condiciones'},{value:'patients',label:'Pacientes'},{value:'sessions',label:'Sesiones y cobros'},{value:'periods',label:'Liquidaciones'}]} />
      {!!data.deliveries.length && <View style={workflow.actions}>
        <View style={{flexGrow:1,flexBasis:240}}><WorkflowHint>{failedDelivery ? 'Hay avisos por correo fallidos. El acuerdo y sus registros están guardados.' : 'Hay avisos por correo pendientes.'}</WorkflowHint></View>
        {failedDelivery && <Button size="small" variant="outline" disabled={busy} onPress={() => void runAndRefresh({ action: 'RETRY_NOTIFICATIONS', id }, () => service.retryNotifications(id))}>Reintentar avisos</Button>}
      </View>}
      {tab === 'summary' ? <CollaborationOverview collaboration={data} onTab={setTab}/> : tab === 'agreement' ? <CollaborationAgreement onOpen={onOpen} collaboration={data} busy={busy || loading} run={runAndRefresh} /> : tab === 'patients' ? <CollaborationPatients collaboration={data} /> : tab === 'sessions' ? <CollaborationSessions collaboration={data} busy={busy} run={run} /> : <CollaborationPeriods onBilling={(month, periodId) => navigation.navigate('ProfessionalBilling', { agreementId: id, month, periodId })} initialPeriod={periodId} collaboration={data} busy={busy} run={run} />}
    </> : null}</>;
}

export function CollaborationsScreen({ route, navigation }: NativeStackScreenProps<RootStackParamList, 'Collaborations'>) {
  const { isAuthenticated, user } = useAuth(); const { theme } = useTheme(); const id = route.params?.id;
  const [page, setPage] = useState(0); const [status, setStatus] = useState<string>(); const [data, setData] = useState<Awaited<ReturnType<typeof service.listCollaborations>> | null>(null); const [loading, setLoading] = useState(false); const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const [creating, setCreating] = useState(false); const [email, setEmail] = useState('');
  const [listTab, setListTab] = useState<'network' | 'agreements'>('network');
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
  const listTabs = <WorkflowTabs value={listTab as 'network' | 'agreements' | 'referrals'} options={[{value:'network',label:'Mi red'},{value:'agreements',label:'Acuerdos'},{value:'referrals',label:'Derivaciones'}]} onSelect={value => { if (value === 'referrals') navigation.navigate('Referrals'); else { setPage(0); setStatus(undefined); setListTab(value); } }} />;
  const scrollToTop = () => scroll.current?.scrollTo({y:0,animated:false});
  if (!isAuthenticated) return <ScrollView contentContainerStyle={workflow.page}><Card><Text title>Tu colaboración privada</Text><Text>Accede con el correo al que se envió la propuesta. Si aún no tienes cuenta profesional, créala con ese mismo correo.</Text><Button onPress={async () => { if (id) await rememberCollaborationIntent(id); navigation.navigate('Login', { userType: 'PROFESSIONAL' }); }}>Entrar como profesional</Button><Button variant="outline" onPress={async () => { if (id) await rememberCollaborationIntent(id); navigation.navigate('Register', { userType: 'PROFESSIONAL' }); }}>Crear cuenta profesional</Button></Card></ScrollView>;
  if (user?.type !== 'professional') return <ScrollView contentContainerStyle={workflow.page}><Card><Text>Esta área está disponible para las cuentas de los profesionales que participan en el acuerdo.</Text></Card></ScrollView>;
  return <ScrollView ref={scroll} style={{ backgroundColor: theme.bg }} contentContainerStyle={[workflow.page, !!id && !id.startsWith('red-') && {maxWidth:1100,gap:12}]} keyboardShouldPersistTaps="handled">{!networkHome && !id && <WorkflowHeader eyebrow="TU RED PROFESIONAL" title={creating ? "Proponer condiciones" : "Colaboradores"} subtitle={creating ? "Prepara las modalidades, el reparto y la vigencia que revisaréis ambos." : "Acuerdos entre profesionales independientes para acompañar la continuidad de la atención."} />}{error && (id || creating) ? <ReferralLoadError message={error} /> : null}
    {!id && !creating && !networkHome ? listTabs : null}
    {id?.startsWith('red-') ? <ProfessionalNetwork onStepChange={scrollToTop} link={id.slice(4)} onOpen={link => navigation.setParams({ id: 'red-' + link })} onBack={() => navigation.setParams({ id: undefined })} onAgreement={(address, link, name) => { setPartnerName(name); setDraftLink(link); setEmail(address); setCreating(true); navigation.setParams({ id: undefined }); }} /> : id ? <CollaborationDetail onStepChange={scrollToTop} key={[id, route.params?.tab, route.params?.periodId].join('/')} id={id} initialTab={route.params?.tab} periodId={route.params?.periodId} onOpen={nextId => navigation.setParams({ id: nextId })} busy={busy} run={run} onBack={() => { setError(''); navigation.setParams({ id: undefined }); }} /> : creating ? <CollaborationTermsForm draftLink={draftLink} busy={busy} partnerName={partnerName} partnerEmail={email} onCancel={() => setCreating(false)} onSubmit={async version => { await run({ action: 'CREATE', email, version }, async key => { if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) throw new Error('Revisa el correo profesional del destinatario.'); const result = await service.createCollaboration(email.trim(), version, key); setCreating(false); setListTab('agreements'); navigation.setParams({ id: result.id }); }); }} /> : listTab === 'network' ? <ProfessionalNetwork onStepChange={scrollToTop} navigationTabs={listTabs} onOpen={link => navigation.setParams({ id: 'red-' + link })} onBack={() => navigation.setParams({ id: undefined })} onAgreement={(address, link, name) => { setPartnerName(name); setDraftLink(link); setEmail(address); setCreating(true); navigation.setParams({ id: undefined }); }} /> : <><View style={workflow.footer}><WorkflowHeading title="Acuerdos" /><Button variant="ghost" size="small" disabled={loading} onPress={() => void load()}>Actualizar</Button></View>
      <View style={listStyles.toolbar}><View style={listStyles.filters}><View style={controlStyles.filter}><NativeText style={[controlStyles.label, { color: theme.textSecondary, fontFamily: theme.fontSansMedium }]}>Estado</NativeText><SimpleDropdown compact presentation="portal" accessibilityLabel="Filtrar colaboraciones por estado" options={[{ value: 'ALL', label: 'Todos los estados' }, { value: 'PENDING', label: 'Pendientes' }, { value: 'ACTIVE', label: 'Vigentes' }, { value: 'REJECTED', label: 'Rechazados' }, { value: 'SUSPENDED', label: 'Suspendidos' }, { value: 'ENDING', label: 'Finalización programada' }, { value: 'TERMINATED', label: 'Finalizados' }]} value={status ?? 'ALL'} highlightSelection={!!status} onSelect={value => { setPage(0); setStatus(value === 'ALL' ? undefined : value); }} /></View>{status ? <Button size="small" variant="ghost" style={controlStyles.action} onPress={() => { setPage(0); setStatus(undefined); }}>Limpiar filtros</Button> : null}</View></View>
      <WorkflowHint>Para derivar pacientes, ambos profesionales debéis confirmar las condiciones.</WorkflowHint>
      {!data?.eligibility.length && data ? <Card><Text>{data.unavailableReason === 'PSYCHIATRY' ? 'En psiquiatría puedes orientar a tu paciente con los perfiles públicos del Directorio HERA. Consultarlos no comparte sus datos ni crea un acuerdo económico.' : data.unavailableReason === 'PROFESSION_REQUIRED' ? 'Indica tu tipo profesional en el perfil para consultar las opciones de colaboración disponibles.' : 'Las nuevas colaboraciones económicas no están disponibles en este momento. Tus acuerdos y liquidaciones anteriores siguen accesibles.'}</Text><Button size="small" style={controlStyles.action} variant="ghost" onPress={() => data.unavailableReason === 'PSYCHIATRY' ? navigation.navigate('PublicSpecialists') : navigation.navigate('Referrals')}>{data.unavailableReason === 'PSYCHIATRY' ? 'Explorar el Directorio' : 'Abrir derivaciones'}</Button></Card> : null}
      {error ? <ReferralLoadError message={error} loading={loading} onRetry={() => void load()} /> : null}
      {loading ? <ActivityIndicator accessibilityLabel="Cargando colaboradores" /> : null}{data && !loading && !error && !data.items.length ? <WorkflowColumns><WorkflowEmpty icon="people-outline" title="No hay acuerdos en esta vista" description={status ? "No hay colaboraciones con el estado seleccionado. Prueba con todos los estados." : data.eligibility.length ? "Propón condiciones desde «Mi red». Aquí puedes revisar las propuestas y las colaboraciones confirmadas." : "Aquí se muestran tus acuerdos anteriores. En este momento no puedes crear nuevas colaboraciones económicas."} action={status ? <Button variant="outline" onPress={() => { setStatus(undefined); setPage(0); }}>Ver todos los acuerdos</Button> : undefined} /><Card><WorkflowHeading icon="git-network-outline" title="Cómo funciona" /><WorkflowHeading number="01" title="Proponéis las condiciones" subtitle="Modalidades, reparto y vigencia claros para ambas partes." /><WorkflowHeading number="02" title="Enviáis los casos" subtitle="El receptor revisa el caso. En el Directorio, el paciente autoriza primero el envío." /><WorkflowHeading number="03" title="Seguís la colaboración" subtitle="Consultad sesiones, cobros declarados, facturas y liquidaciones." /></Card></WorkflowColumns> : null}
      {!loading && !error && data?.items.map(item => {
        const expired = !!item.version.validUntil && Date.parse(item.version.validUntil) <= now;
        const pending = item.version.status === 'PROPOSED' && !expired && !item.terminatedAt;
        const outgoing = item.role === 'ORIGIN';
        const terms = item.effectiveVersion ?? item.version;
        const both = pending && item.version.proposalDirection === 'BOTH';
        const referring = outgoing !== (pending && item.version.proposalDirection === 'RECEIVE');
        const state = item.terminatedAt ? Date.parse(item.terminatedAt) > now ? 'Finalización programada' : 'Finalizada'
          : item.suspendedAt ? 'Suspendida' : item.changesRequested ? 'Modificaciones solicitadas'
          : pending ? outgoing ? 'Pendiente del receptor' : 'Pendiente de tu respuesta'
          : item.effectiveVersion ? 'Activa · Versión ' + item.effectiveVersion.number
          : item.version.status === 'REJECTED' ? 'Rechazada'
          : expired ? 'Caducada' : 'Confirmada · Vigencia futura';
        return <Card key={item.id}>
          <View style={workflow.footer}><WorkflowHeading icon="people-outline" title={outgoing ? item.recipientName : item.originName} /><WorkflowBadge label={state} /></View>
          <WorkflowHint>{both ? 'Bidireccional' : referring ? 'Tú derivas' : 'Tú atiendes y facturas al paciente'}</WorkflowHint>
          <Text>{item.effectiveVersion ? 'Versión vigente ' + item.effectiveVersion.number : 'Última propuesta'} · {agreementShare(terms)}</Text>
          {item.terminatedAt && <Text>Fecha de cierre · {dateTime(item.terminatedAt)}</Text>}
          {item.effectiveVersion && item.version.status === 'REJECTED' && <WorkflowHint>Última propuesta rechazada</WorkflowHint>}
          <Button variant="outline" onPress={() => navigation.setParams({ id: item.proposalLink ? 'red-' + item.proposalLink : item.id })}>{item.changesRequested && outgoing ? 'Revisar solicitud' : pending && !outgoing && !item.changesRequested ? 'Revisar propuesta' : 'Revisar colaboración'}</Button>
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
