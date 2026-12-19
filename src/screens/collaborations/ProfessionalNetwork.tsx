import { ActionsMenu } from '../../components/common/ActionsMenu';
import * as Clipboard from 'expo-clipboard';
import { getProfessionalTypeLabel } from '../../constants/professionalTypes';
import { useAgreementRefresh } from './useCollaborationClock';
import { ResumeAgreement, SuspendAgreementDialog } from './AgreementPause';
import type { CollaborationRun } from './CollaborationAgreement';
import { NetworkPayments } from './NetworkPayments';
import {NetworkNotes, NetworkProfile} from './NetworkProfile';
import {NetworkInvitationForm} from './NetworkInvitationForm';
import {TermsSummary} from './NetworkTermsEditor';
import { NetworkStatistics } from './NetworkStatistics';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Linking, Text as NativeText, View, useWindowDimensions } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useTheme } from '../../contexts/ThemeContext';
import type { AppNavigationProp } from '../../constants/types';
import * as Crypto from 'expo-crypto';
import * as service from '../../services/professionalNetworkService';
import { getErrorMessage } from '../../constants/errors';
import {
  ReferralCard as Card,
  ReferralText as Text,
  referralStatusLabels,
  dateTime,
  money,
  styles,
} from '../referrals/ReferralElements';
import {
  WorkflowBadge,
  WorkflowHeader,
  WorkflowSearch,
  workflow,
  WorkflowButton as Button,
  WorkflowColumns,
  WorkflowSelect,
  WorkflowTabs,
  WorkflowHeading,
  WorkflowHint,
  WorkflowSummary,
} from '../referrals/WorkflowUI';
import { ReferralLoadError, ReferralPagination } from '../referrals/ReferralControls';

const labels: Record<service.NetworkStatus, string> = {
  PENDING: 'Invitación pendiente',
  STARTED: 'Registro iniciado',
  PROFILE_INCOMPLETE: 'Perfil incompleto',
  PROFILE_COMPLETE: 'Perfil completado',
  JOINED: 'Incorporado a la red',
  DECLINED: 'Invitación rechazada',
  EXPIRED: 'Invitación caducada',
  CANCELLED: 'Invitación cancelada',
};

const deliveryLabels: Record<NonNullable<service.NetworkEntry['delivery']>, string> = {
  QUEUED: 'Correo en cola de envío',
  RETRYING: 'Reintento automático de correo pendiente',
  SENT: 'Correo enviado',
  FAILED: 'No se pudo enviar el correo',
  CANCELLED: 'Envío de correo cancelado',
};

function NetworkAvatar({ entry, size = 44 }: { entry: service.NetworkEntry; size?: number }) {
  const { theme } = useTheme();
  const shape = { width: size, height: size, borderRadius: size / 2 };
  if (entry.profile?.avatar) return <Image source={{ uri: entry.profile.avatar }} style={shape} />;
  return <View style={[shape, { alignItems: 'center', justifyContent: 'center', backgroundColor: theme.successBg }]}>
    <NativeText style={{ color: theme.secondaryDark, fontFamily: theme.fontSansBold, fontSize: size / 3 }}>
      {entry.name.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join('').toLocaleUpperCase('es')}
    </NativeText>
  </View>;
}
function IncorporationProgress({ entry }: { entry: service.NetworkEntry }) {
  const { theme } = useTheme();
  // These are reached milestones, not an estimate of fields filled in on a private profile.
  const steps: Partial<Record<service.NetworkStatus, number>> = {
    PENDING: 1, STARTED: 2, PROFILE_INCOMPLETE: 2, PROFILE_COMPLETE: 3, JOINED: 4,
  };
  const reached = steps[entry.status];
  if (!reached) return null;
  return <View style={{ flexDirection:'row', gap:3, width:88 }} accessibilityRole="progressbar"
    accessibilityLabel={'Incorporación de ' + entry.name}
    accessibilityValue={{min:0, max:4, now:reached, text:labels[entry.status]}}>
    {[1,2,3,4].map(step => <View key={step} style={{flex:1, height:5, borderRadius:3,
      backgroundColor:step > reached ? theme.border : reached === 4 ? theme.success : theme.warningAmber }} />)}
  </View>;
}

function agreementLabel(entry: service.NetworkEntry) {
  if (entry.pausedAgreement) return entry.activeAgreement ? 'Acuerdo activo y otro en pausa' : 'Acuerdo en pausa';
  if (entry.activeAgreement) return entry.pendingAgreement ? 'Acuerdo activo · Propuesta pendiente' : 'Acuerdo activo';
  return entry.pendingAgreement ? 'Acuerdo pendiente' : 'Sin acuerdo vigente';
}

export function ProfessionalNetwork({
  link,
  navigationTabs,
  onStepChange,
  onOpen,
  onBack,
  onAgreement,
}: {
  link?: string;
  navigationTabs?: React.ReactNode;
  onStepChange?:()=>void;
  onOpen: (link: string) => void;
  onBack: () => void;
  onAgreement: (email: string, link: string, name:string) => void;
}) {
  const { theme } = useTheme();
  const navigation = useNavigation<AppNavigationProp>();
  const [page, setPage] = useState(0);
  const [direction, setDirection] = useState<'' | 'SENT' | 'RECEIVED'>('');
  const [status, setStatus] = useState<'' | service.NetworkStatus>('');
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [rows, setRows] = useState<service.NetworkEntry[]>([]);
  const [counts, setCounts] = useState<service.NetworkOverview>();
  const [more, setMore] = useState(false);
  const [selected, setSelected] = useState<service.NetworkEntry | null>(null);
  const [tab, setTab] = useState<'profile' | 'agreements' | 'cases' | 'activity' | 'notes'>('profile');
  const {width} = useWindowDimensions();
  const [group,setGroup]=useState<''|'MEMBERS'|'PENDING'|'INCOMPLETE'>('');
  const [specialty,setSpecialty]=useState('');
  const [specialties,setSpecialties]=useState<string[]>([]);
  const [caseDirection,setCaseDirection]=useState<'ALL'|'SENT'|'RECEIVED'>('ALL');
  const [rosterWidth, setRosterWidth] = useState(0);
  const compactList = (rosterWidth || width) < 950;
  const [showFilters, setShowFilters] = useState(false);
  const [suspending, setSuspending] = useState(false);
  const [form, setForm] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const sequence = useRef(0);
  const running = useRef(false);
  const resentLink = useRef<string | null>(null);
  const last = useRef({ key: '', fingerprint: '' });
  const load = useCallback(async (silent = false) => {
    const current = ++sequence.current;
    if (!silent) { setLoading(true); setError(''); }
    try {
      if (link) {
        const entry = await service.readInvitation(link);
        if (sequence.current === current) setSelected(entry);
      } else {
        const [data, summary] = await Promise.all([
          service.listNetwork(page, {
            group:group || undefined,specialty:specialty || undefined,
            direction: direction || undefined,
            status: status || undefined,
            q: query || undefined,
          }),
          service.overview(),
        ]);
        if (sequence.current === current) {
          setCounts(summary);
          setRows(data.items);setSpecialties(data.specialties ?? []);
          setMore(data.hasMore);
        }
      }
    } catch (err) {
      if (sequence.current === current) setError(getErrorMessage(err, 'No se pudo cargar tu red.'));
    } finally {
      if (sequence.current === current) setLoading(false);
    }
  }, [link, page, direction, status, query,group,specialty]);
  useAgreementRefresh(useCallback(() => { void load(true); }, [load]), !busy && !form && !loading && !error && (!link || tab === 'profile' || tab === 'agreements'));
  useFocusEffect(
    useCallback(() => {
      void load();
      return () => {
        sequence.current++;
      };
    }, [load]),
  );
  useEffect(() => {
    setMessage(link && link === resentLink.current ? 'Reenvío solicitado. El enlace anterior ha caducado.' : '');
    resentLink.current = null;
    setSelected(null);
    setSuspending(false);
    setTab('profile');setCaseDirection('ALL');
  }, [link]);
  const run = async (fingerprint: string, operation: (key: string) => Promise<unknown>, onError?: (message: string) => void) => {
    if (running.current) return false;
    if (last.current.fingerprint !== fingerprint) last.current = { key: Crypto.randomUUID(), fingerprint };
    running.current = true;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await operation(last.current.key);
      last.current.fingerprint = '';
      return true;
    } catch (err) {
      (onError ?? setError)(getErrorMessage(err, 'No se pudo guardar. Puedes reintentarlo.'));
      return false;
    } finally {
      running.current = false;
      setBusy(false);
    }
  };
  const act = (entry: service.NetworkEntry, action: service.NetworkAction) =>
    void run([entry.id, entry.revision, action].join('/'), async (key) => {
      const next = await service.decide(entry, action, key);
      setSelected(next);
      if (action === 'RESEND') resentLink.current = next.linkId;
      if (next.linkId !== link) onOpen(next.linkId);
      else await load();
    });
  const notice = (
    <>
      {message ? <Text>{message}</Text> : null}
      {error ? <ReferralLoadError message={error} onRetry={() => void load()} /> : null}
    </>
  );
  if (link) {
    const entry = selected;
    const outgoingVersionId = entry?.outgoingVersionId;
    const agreements = entry?.agreements ?? [];
    const runAgreement: CollaborationRun = async (values, operation, onError) => {
      const saved = await run(JSON.stringify(values), operation, onError);
      await load(true);
      return saved;
    };
    const compactHeader = width < 500;
    const headerButton = compactHeader ? { flexGrow: 1, paddingHorizontal: 12 } : undefined;
    const current = agreements.filter(a => a.currentVersionId && !a.terminatedAt && a.revision);
    const active = current.filter(a => !a.suspendedAt);
    const paused = current.filter(a => a.suspendedAt);
    const onlyPaused = current.length === 1 ? paused[0] : undefined;
    const canSuspend = active.length > 0 && !entry?.agreementConflict;
    const open = agreements.filter(a => !a.terminatedAt || Date.parse(a.terminatedAt) > Date.now());
    const outgoingAgreement = open.find(a => a.outgoing);
    const incoming = open.find(a => !a.outgoing);
    const actionNeeded = open.find(a => a.outgoing && a.changesRequested) ?? open.find(a => {
      const latest = a.versions[0];
      return !a.outgoing && !a.terminatedAt && !a.changesRequested && latest?.status === 'PROPOSED' &&
        (!latest.validUntil || Date.parse(latest.validUntil) > Date.now());
    });
    const needsReverseAgreement = incoming?.terms?.reciprocal && incoming.effectiveVersion && !incoming.suspendedAt && !incoming.terminatedAt && !outgoingAgreement;
    const proposeLabel = incoming ? 'Proponer acuerdo inverso' : 'Proponer acuerdo';
    const awaitingProposal = entry?.role === 'INVITEE' && !!entry.sentTerms && !agreements.length;
    const viewAgreement = (id: string) => navigation.navigate('Collaborations', { id });
    const reviewButton = actionNeeded && (
      <Button style={headerButton} size="small" variant={outgoingVersionId ? 'outline' : 'primary'} onPress={() => viewAgreement(actionNeeded.id)}>
        {actionNeeded.outgoing ? 'Revisar solicitud' : 'Revisar propuesta'}
      </Button>
    );
    const pending =
      entry && ['PENDING', 'STARTED', 'PROFILE_INCOMPLETE', 'PROFILE_COMPLETE'].includes(entry.status);
    return (
      <>
        <View style={styles.row}><Button size="small" variant="ghost" onPress={onBack} accessibilityLabel="Volver a mi red">Colaboradores</Button><Ionicons name="chevron-forward" size={14} color={theme.textMuted}/><WorkflowHint>Ficha del colaborador</WorkflowHint></View>
        {notice}
        {loading ? (
          <ActivityIndicator />
        ) : entry ? (
          <View style={{gap:16}}>
          <Card>
            <View style={[styles.row,{gap:16,alignItems:'center'}]}>
              <NetworkAvatar entry={entry} size={82} />
              <View style={{flex:1,minWidth:160,gap:5}}>
                <WorkflowHeading title={entry.name} subtitle={entry.profile ? [getProfessionalTypeLabel(entry.profile.profession) || entry.profile.specialty,'Profesional de tu red'].filter(Boolean).join(' · ') : entry.role === 'SENDER' ? 'Invitación a tu red' : 'Invitación recibida'} />
                <View style={styles.row}>
                  <WorkflowBadge label={labels[entry.status]} tone={entry.joinedAt ? 'success' : pending ? 'pending' : 'neutral'} />
                  {entry.profile && <WorkflowBadge label={entry.profileComplete?'Perfil completo':'Perfil pendiente'} tone={entry.profileComplete?'success':'pending'}/>}
                  {entry.profile && <WorkflowBadge label={agreementLabel(entry)} tone={entry.pausedAgreement ? 'pending' : entry.activeAgreement ? 'success' : 'neutral'} />}
                </View>
              </View>
              {entry.profile && <View style={[styles.row, { maxWidth: '100%' }, compactHeader && { width: '100%' }]}>
                {outgoingVersionId && <Button style={headerButton} size="small" onPress={() => navigation.navigate('Referrals', {
                  agreementVersionId: outgoingVersionId, choosePatient: true,
                })}>Derivar</Button>}
                {!outgoingVersionId && (actionNeeded ? reviewButton
                  : entry.agreementConflict || (paused.length > 0 && !onlyPaused) ? <Button style={headerButton} size="small" onPress={() => setTab('agreements')}>Revisar acuerdos</Button>
                  : onlyPaused && onlyPaused.resumeRequest !== 'SELF' ? <ResumeAgreement id={onlyPaused.id} revision={onlyPaused.revision}
                      fullWidth={compactHeader} request={onlyPaused.resumeRequest} partner={entry.name} busy={busy || !!error} run={runAgreement} />
                  : outgoingAgreement ? <Button style={headerButton} size="small" onPress={() => viewAgreement(outgoingAgreement.id)}>Ver mi acuerdo</Button>
                  : incoming && !needsReverseAgreement ? <Button style={headerButton} size="small" onPress={() => viewAgreement(incoming.id)}>Ver acuerdo recibido</Button>
                  : entry.canProposeAgreement === false ? <Button style={headerButton} size="small" variant="outline" onPress={() => navigation.navigate('PublicSpecialists')}>Explorar el Directorio</Button>
                  : !awaitingProposal && <Button style={headerButton} size="small" onPress={()=>onAgreement(entry.profile!.email,entry.linkId,entry.name)}>{proposeLabel}</Button>)}
                {canSuspend && <Button style={headerButton} size="small" variant="outline" accessibilityLabel="Suspender acuerdo" disabled={busy || !!error}
                  icon={<Ionicons name="pause-circle-outline" size={18} color={theme.textPrimary} />}
                  onPress={() => setSuspending(true)}>Suspender acuerdo</Button>}
                {outgoingVersionId && reviewButton}
                <View style={[styles.row, { maxWidth: '100%' }, compactHeader && { width: '100%' }]}>
                <Button style={headerButton} size="small" variant="outline" onPress={()=>void Linking.openURL('mailto:'+entry.profile!.email).catch(()=>setError('No se pudo abrir la aplicación de correo.'))}>Enviar mensaje</Button>
                <ActionsMenu compact context="del colaborador" items={[
                  {label:"Copiar correo profesional",icon:"copy-outline",onPress:()=>void Clipboard.setStringAsync(entry.profile!.email).then(ok=>ok ? setMessage("Correo profesional copiado.") : setError("No se pudo copiar el correo.")).catch(()=>setError("No se pudo copiar el correo."))},
                  {label:"Abrir notas privadas",icon:"clipboard-outline",onPress:()=>setTab("notes")},
                ]}/>
                </View>
              </View>}
            </View>
            {suspending && <SuspendAgreementDialog partner={entry.name} busy={busy} run={runAgreement}
              agreements={active.map(a => ({ id: a.id, revision: a.revision, outgoing: !!a.outgoing }))}
              onClose={() => setSuspending(false)} />}
            {active.length > 0 && paused.length === 1 && <WorkflowHint>
              {paused[0].outgoing ? 'Las derivaciones que envías están en pausa.' : 'Las derivaciones que recibes están en pausa.'}
              {paused[0].resumeRequest === 'PARTNER' ? ' Revisa la solicitud de reactivación en «Acuerdo y condiciones».' : ''}
            </WorkflowHint>}
            {onlyPaused && <WorkflowHint>{onlyPaused.resumeRequest === 'SELF'
              ? 'Reactivación solicitada. Pendiente de la respuesta de ' + entry.name + '.'
              : onlyPaused.resumeRequest === 'PARTNER' ? entry.name + ' ha solicitado reactivar el acuerdo. Falta tu confirmación.'
              : 'Los casos actuales mantienen sus condiciones. Para volver a derivar, ambos debéis reactivar el acuerdo.'}</WorkflowHint>}
            {entry.canProposeAgreement !== false && needsReverseAgreement && <WorkflowHint>{entry.name} ya puede derivarte pacientes. Solo necesitas otro acuerdo si quieres enviarle pacientes tú también.</WorkflowHint>}
            {entry.agreementConflict && <Text error>Hay varios acuerdos vigentes en un mismo sentido. Podéis suspender o cerrar el acuerdo que ya no corresponda antes de volver a derivar en ese sentido.</Text>}
            {entry.profile && !agreements.length && <WorkflowHint>{awaitingProposal
              ? 'Estáis en la misma red. ' + entry.name + ' debe enviar la propuesta formal para que puedas revisarla.'
              : 'Ya podéis colaborar. El profesional que deriva prepara la propuesta y quien atiende la revisa.'}</WorkflowHint>}
            </Card>
            {pending && <View style={{gap:8}}>
              <WorkflowHeading title="Progreso de incorporación" />
              <View style={styles.row}>
                <WorkflowBadge tone={entry.role === 'INVITEE' || entry.delivery === 'SENT' ? 'success' : 'pending'} label={entry.role === 'INVITEE' ? 'Invitación recibida' : entry.delivery ? deliveryLabels[entry.delivery] : 'Envío sin confirmar'} />
                {entry.role === 'SENDER' && <WorkflowBadge tone={entry.status === 'PENDING' ? 'neutral' : 'success'} label={entry.status === 'PENDING' ? 'Pendiente de respuesta' : 'Registro iniciado'} />}
                <WorkflowBadge tone={(entry.ownProfileComplete ?? (entry.status === 'PROFILE_COMPLETE')) ? 'success' : 'neutral'} label={(entry.ownProfileComplete ?? (entry.status === 'PROFILE_COMPLETE')) ? 'Perfil completo' : 'Perfil pendiente'} />
                {entry.role === 'SENDER' && <Button size="small" variant="ghost" disabled={busy} onPress={() => void load()}>Actualizar estado del correo</Button>}
              </View>
            </View>}
            {pending && entry.role === 'SENDER' && entry.delivery === 'FAILED' && <Text error>Se han agotado los intentos de envío. Puedes reenviar el enlace para volver a intentarlo.</Text>}
            {entry.sentTerms && (pending || tab === 'agreements') && <TermsSummary d={entry.sentTerms} name={entry.name} invitation={entry.role}/>}
            {pending && entry.expiresAt ? <Text>Caduca el {dateTime(entry.expiresAt)}</Text> : null}
            {entry.profile && <WorkflowTabs value={tab} onSelect={value => { setTab(value); if (value === 'agreements') void load(true); }} options={[
              {value:'profile',label:'Información general',icon:'person-outline'}, {value:'agreements',label:'Acuerdo y condiciones',icon:'document-text-outline'},
              {value:'cases',label:'Derivaciones',icon:'swap-horizontal-outline'}, {value:'activity',label:'Actividad',icon:'stats-chart-outline'},{value:'notes',label:'Notas',icon:'clipboard-outline'},
            ] as const} />}
            {entry.profile && tab === 'profile' && agreements.map(agreement => agreement.payments &&
              <NetworkPayments key={agreement.id} collaborationId={agreement.id} isOrigin={!!agreement.outgoing}
                agreementLabel={agreement.terminatedAt && Date.parse(agreement.terminatedAt) <= Date.now()
                  ? 'Acuerdo finalizado el ' + dateTime(agreement.terminatedAt) : undefined}
                payments={agreement.payments} busy={busy || !!error} onRefresh={() => load(true)}
                run={(values, operation, onError) => run(JSON.stringify(values), operation, onError)}
                onReview={periodId => navigation.navigate('Collaborations', { id: agreement.id, tab: 'periods', periodId })} />)}
            {entry.profile && tab === 'profile' && <NetworkProfile key={entry.id} entry={entry} onSaved={load}/>}
            {entry.profile && tab === 'notes' && <NetworkNotes key={entry.id} entry={entry} onSaved={(note,notes)=>setSelected({...entry,note,notes})}/>}
            {entry.profile && tab === 'activity' ? (
              <NetworkStatistics
                expanded
                collaboratorId={entry.profile.id}
                onBillingMonth={(month) =>
                  navigation.navigate('ProfessionalBilling', { collaboratorId: entry.profile?.id, month })
                }
              />
            ) : null}
            {tab === 'agreements' && <Card>
              {entry.profile && entry.canProposeAgreement !== false && !outgoingAgreement && !actionNeeded && !awaitingProposal && <Button size="small" variant="outline" onPress={()=>onAgreement(entry.profile!.email,entry.linkId,entry.name)}>{proposeLabel}</Button>}
              <WorkflowHeading icon="document-text-outline" title="Acuerdos y condiciones" />
              {!entry.agreements?.length && !entry.sentTerms && <WorkflowHint>Aún no hay acuerdos.</WorkflowHint>}
              {entry.agreements?.map(agreement => {
                const state = agreement.terminatedAt
                  ? Date.parse(agreement.terminatedAt) > Date.now() ? 'Finalización programada' : 'Finalizado'
                  : agreement.suspendedAt ? 'En pausa' : agreement.changesRequested ? 'Modificaciones solicitadas'
                  : agreement.effectiveVersion ? 'Activo · Versión ' + agreement.effectiveVersion
                  : agreement.versions[0]?.validUntil && Date.parse(agreement.versions[0].validUntil) <= Date.now() ? 'Caducado'
                  : agreement.versions[0]?.status === 'ACCEPTED' ? 'Aceptado fuera de vigencia'
                  : agreement.versions[0]?.status === 'REJECTED' ? 'Rechazado' : 'Pendiente de aceptación';
                return <View key={agreement.id} style={[workflow.footer, {borderTopWidth:1,borderColor:theme.borderLight,paddingTop:12}]}>
                  <View style={{gap:6}}>
                    <WorkflowBadge label={state} tone={state.startsWith('Activo') ? 'success' : state === 'Pendiente de aceptación' || state === 'En pausa' ? 'pending' : 'neutral'} />
                    {agreement.terms && <><Text>{agreement.outgoing ? 'Derivas a ' + entry.name : entry.name + ' te deriva pacientes'} · {agreement.terms.originShareBps/100} % por derivación / {(10000-agreement.terms.originShareBps)/100} % por atención</Text><WorkflowHint>{agreement.terms.scope}</WorkflowHint><WorkflowHint>{agreement.terms.sessionTypes.map(type=>({VIDEO_CALL:'Online',IN_PERSON:'Presencial',PHONE_CALL:'Telefónica'})[type] ?? type).join(' · ')} · Liquidación {agreement.terms.settlementMode==='SESSION'?'por sesión':'mensual'} · {agreement.terms.validUntil?'Hasta '+new Date(Date.parse(agreement.terms.validUntil)-1).toLocaleDateString('es-ES',{timeZone:'Europe/Madrid'}):agreement.terms.renewalMonths?'Renovación cada '+agreement.terms.renewalMonths+' meses':'Vigencia indefinida'}</WorkflowHint>{!!agreement.terms.additionalConditions&&<WorkflowHint>{agreement.terms.additionalConditions}</WorkflowHint>}</>}
                    {Boolean(agreement.effectiveVersion) && agreement.versions[0]?.status === 'PROPOSED' && !agreement.changesRequested && (!agreement.versions[0].validUntil || Date.parse(agreement.versions[0].validUntil) > Date.now()) && <WorkflowHint>Nueva versión pendiente</WorkflowHint>}
                  </View>
                  <View style={workflow.actions}>
                    {paused.includes(agreement) && (!onlyPaused || actionNeeded) &&
                      <ResumeAgreement id={agreement.id} revision={agreement.revision} request={agreement.resumeRequest}
                        partner={entry.name} busy={busy || !!error} run={runAgreement} />}
                    <Button size="small" variant="outline" onPress={() => viewAgreement(agreement.id)}>Ver acuerdo</Button>
                  </View>
                </View>;
              })}
            </Card>}
            {tab === 'cases' && <Card>
              <WorkflowHeading icon="swap-horizontal-outline" title="Derivaciones con este colaborador" />
              <WorkflowTabs value={caseDirection} onSelect={setCaseDirection} options={[{value:'ALL',label:'Últimas'},{value:'SENT',label:'Enviadas ('+(entry.caseCounts?.sent ?? 0)+')'},{value:'RECEIVED',label:'Recibidas ('+(entry.caseCounts?.received ?? 0)+')'}]}/>
              {!entry.cases?.some(item=>caseDirection==='ALL' || item.outgoing===(caseDirection==='SENT')) && <WorkflowHint>Aún no hay derivaciones autorizadas.</WorkflowHint>}
              {entry.cases?.filter(item=>caseDirection==='ALL' || item.outgoing===(caseDirection==='SENT')).map(item => <View key={item.id} style={[workflow.footer, {borderTopWidth:1,borderColor:theme.borderLight,paddingTop:12}]}>
                <View style={{gap:6}}><Text>{item.patientName || "Referencia · "+item.id.slice(-8)}</Text><WorkflowHint>{item.outgoing?"Enviada":"Recibida"} · {item.purpose==="TRANSFER"?"Cambio de profesional":"Atención complementaria"} · {dateTime(item.createdAt)}</WorkflowHint></View>
                <WorkflowBadge label={referralStatusLabels[item.status]} tone={item.status === 'ACCEPTED' ? 'success' : 'neutral'} />
                <Button size="small" variant="outline" onPress={() => navigation.navigate('Referrals', {id:item.id})}>Ver caso</Button>
              </View>)}
            </Card>}
            {pending && entry.role === 'SENDER' ? (
              <View style={styles.row}>
                <Button disabled={busy} onPress={() => act(entry, 'RESEND')}>
                  Reenviar enlace
                </Button>
                <Button disabled={busy} variant="outline" onPress={() => act(entry, 'CANCEL')}>
                  Cancelar invitación
                </Button>
              </View>
            ) : null}
            {pending && entry.role === 'INVITEE' ? (
              <>
                <WorkflowHint>Al incorporarte a la red no aceptas condiciones económicas ni compartes datos de pacientes.</WorkflowHint>
                {(entry.ownProfileComplete ?? entry.status === 'PROFILE_COMPLETE') ? (
                  <Button disabled={busy} onPress={() => act(entry, 'JOIN')}>Aceptar incorporación</Button>
                ) : (
                  <>
                    <WorkflowHint>Completa tu perfil profesional para aceptar la invitación. Lo comprobaremos al volver.</WorkflowHint>
                    <Button disabled={busy} onPress={() => void run(entry.id + '/profile', async key => {
                      if (entry.status === 'PENDING') await service.decide(entry, 'START', key);
                      navigation.navigate('ProfessionalProfile');
                    })}>Completar mi perfil</Button>
                  </>
                )}
                <Button variant="ghost" disabled={busy} onPress={() => act(entry, 'DECLINE')}>
                  Rechazar invitación
                </Button>
              </>
            ) : null}
          </View>
        ) : null}
      </>
    );
  }
  if (form) return <NetworkInvitationForm onStepChange={onStepChange} busy={busy} notice={notice} onCancel={()=>setForm(false)} onInvite={(contact,draft)=>void run(JSON.stringify({contact,draft}),async key=>{
    await service.invite(contact,key,draft);setForm(false);setMessage('Invitación registrada. Puedes seguir su estado en tu red.');await load();
  })}/>;
  const summary = counts ? (
    <View style={[styles.row, {alignItems:'stretch'}]}>
      {([
        ['people-outline', counts.members, 'Colaboradores', null],
        ['document-text-outline', counts.activeAgreements, 'Acuerdos activos', counts.pendingAgreements + ' pendientes'],
        ['mail-outline', counts.pending, 'Invitaciones pendientes', null],
        ['swap-horizontal-outline', counts.activeCases, 'Casos activos', money(counts.generatedCents) + ' generados como origen'],
      ] as const).map(([icon, value, label, detail]) =>
        <Card key={label} style={{flexGrow:1, flexBasis:166, padding:16, gap:12, flexDirection:'row', alignItems:'flex-start'}}>
          <View style={{width:38,height:38,marginTop:4,borderRadius:12,backgroundColor:theme.secondaryMuted,alignItems:'center',justifyContent:'center'}}>
            <Ionicons name={icon} size={22} color={theme.secondaryDark} />
          </View>
          <View style={{flex:1, gap:2}}>
            <NativeText style={{fontFamily:theme.fontSansBold, fontSize:24, color:theme.textPrimary}}>{value}</NativeText>
            <NativeText style={{fontFamily:theme.fontSansMedium, fontSize:13, color:theme.textPrimary}}>{label}</NativeText>
            {detail && <WorkflowHint>{detail}</WorkflowHint>}
          </View>
        </Card>
      )}
    </View>
  ) : null;
  const filterCount = [direction, specialty, status].filter(Boolean).length;
  const filtered = !!(search || query || filterCount || group);
  const clearFilters = () => {
    setGroup(''); setStatus(''); setDirection(''); setSpecialty('');
    setSearch(''); setQuery(''); setPage(0);
  };
  return (
    <>
      <WorkflowHeader title="Colaboradores" subtitle="Gestiona las invitaciones, los acuerdos y la actividad de tu red profesional." action={
        <View style={workflow.actions}>
          <Button size="small" onPress={() => setForm(true)}>Añadir colaborador</Button>
          {compactList && summary && <WorkflowSummary title="Resumen de mi red">{summary}</WorkflowSummary>}
        </View>
      } />
      {navigationTabs}
      {notice}
      {!compactList && summary}
      <WorkflowTabs value={group} onSelect={value=>{setGroup(value);setStatus('');setPage(0);}} options={[{value:'',label:'Toda mi red',icon:'people-outline'},{value:'MEMBERS',icon:'checkmark-circle-outline',label:'Incorporados'},{value:'PENDING',icon:'mail-outline',label:counts?.pending ? 'Invitaciones pendientes (' + counts.pending + ')' : 'Invitaciones pendientes'},{value:'INCOMPLETE',icon:'person-outline',label:'Perfil incompleto'}]}/>
      <View onLayout={event => setRosterWidth(event.nativeEvent.layout.width)} style={workflow.filterbar}>
        <WorkflowSearch label="Nombre del colaborador o correo de invitación" placeholder="Nombre o correo" value={search} maxLength={254} onChange={setSearch} onSubmit={() => {setQuery(search.trim());setPage(0);}} />
        {compactList && <Button variant="outline" size="small" style={workflow.filterButton}
          accessibilityState={{expanded:showFilters}} onPress={() => setShowFilters(!showFilters)}>
          {filterCount ? `Filtros (${filterCount})` : 'Filtros'}
        </Button>}
        {(!compactList || showFilters) && <>
        <View style={workflow.filterItem}><WorkflowSelect label="Invitaciones" value={direction} options={[{value:'',label:'Todas'},{value:'SENT',label:'Enviadas'},{value:'RECEIVED',label:'Recibidas'}]} onSelect={value=>{setDirection(value);setPage(0);}}/></View>
        <View style={workflow.filterItem}><WorkflowSelect label="Especialidad" value={specialty} options={[{value:'',label:'Todas las especialidades'},...specialties.map(s=>({value:s,label:s}))]} onSelect={value=>{setSpecialty(value);setPage(0);}}/></View>
        <View style={workflow.filterItem}><WorkflowSelect
          label="Estado de incorporación"
          value={status}
          options={[
            { value: '', label: 'Todos los estados' },
            ...(Object.keys(labels) as service.NetworkStatus[]).map((value) => ({
              value,
              label: labels[value],
            })),
          ]}
          onSelect={(value) => {
            setStatus(value);
            setPage(0);
          }}
        />
        </View>
        </>}
        {filtered && <Button variant="ghost" size="small" style={workflow.filterButton} onPress={clearFilters}>Limpiar filtros</Button>}
      </View>
      {loading ? (
        <ActivityIndicator />
      ) : !error && rows.length === 0 ? (
        <WorkflowHint>
          {direction || status || group || specialty || query
            ? 'No hay resultados con estos filtros.'
            : 'Aún no tienes colaboradores ni invitaciones.'}
        </WorkflowHint>
      ) : (
        <View>
        <Card style={{padding:compactList ? 12 : 6,gap:0}}>
          {!compactList && <View style={{flexDirection:'row',alignItems:'center',padding:12,gap:12,backgroundColor:theme.successLight,borderRadius:8}}>
            {['Profesional','Incorporación','Reparto por sesión','Acuerdo y vigencia','Invitación'].map((title,i) => <View key={title} style={{flex:i === 0 ? 1.7 : 1,minWidth:0}}><NativeText style={{fontFamily:theme.fontSansSemiBold,fontSize:13,color:theme.textPrimary}}>{title}</NativeText></View>)}
            <View style={{width:124}} />
          </View>}
          {rows.map(entry => <View key={entry.id} style={{flexDirection:compactList ? 'column' : 'row',alignItems:compactList ? 'flex-start' : 'center',gap:compactList ? 8 : 12,padding:compactList ? 6 : 12,borderBottomWidth:1,borderColor:theme.borderLight}}>
            <View style={[styles.row, !compactList && {flex:1.7}]}><NetworkAvatar entry={entry} /><View style={{flex:1,minWidth:0,gap:3}}>
              <NativeText style={{fontFamily:theme.fontSansSemiBold,fontSize:15,color:theme.textPrimary}}>{entry.name}</NativeText><WorkflowHint>{entry.profile?.specialty || (entry.role === 'SENDER' ? 'Invitación a tu red' : 'Invitación recibida')}</WorkflowHint>{entry.profile && <WorkflowHint>{entry.profile.email}</WorkflowHint>}
            </View></View>
            <View style={[compactList ? styles.row : {flex:1}, {gap:6}]}><WorkflowBadge label={labels[entry.status]} tone={entry.status === 'JOINED' ? 'success' : ['PENDING','STARTED','PROFILE_INCOMPLETE','PROFILE_COMPLETE'].includes(entry.status) ? 'pending' : 'neutral'} />
              <IncorporationProgress entry={entry} />
              {entry.delivery && <WorkflowHint>{deliveryLabels[entry.delivery]}</WorkflowHint>}
            </View>
            <View style={{flex:compactList ? undefined : 1,gap:4}}>
              {entry.agreementConflict && <WorkflowHint>Revisar acuerdos</WorkflowHint>}
              {entry.outgoingTerms && <Text>Derivas · {entry.outgoingTerms.shareBps / 100} % para ti</Text>}
              {entry.incomingTerms && <Text>Atiendes · {(10000-entry.incomingTerms.shareBps) / 100} % para ti</Text>}
              {!entry.incomingTerms && !entry.outgoingTerms && !entry.agreementConflict && <WorkflowHint>Por definir</WorkflowHint>}
            </View>
            <View style={compactList ? styles.row : {flex:1,gap:4}}><WorkflowBadge label={agreementLabel(entry)} tone={entry.pausedAgreement ? 'pending' : entry.activeAgreement ? 'success' : entry.pendingAgreement ? 'pending' : 'neutral'} />{entry.terms && !(entry.outgoingTerms && entry.incomingTerms) && <WorkflowHint>{entry.terms.validUntil?'Hasta '+new Date(Date.parse(entry.terms.validUntil)-1).toLocaleDateString('es-ES',{timeZone:'Europe/Madrid'}):entry.terms.renewalMonths?'Renovable · '+entry.terms.renewalMonths+' meses':'Indefinida'}</WorkflowHint>}</View>
            <View style={compactList ? undefined : {flex:1}}><WorkflowHint>{compactList?'Invitación · ':''}{new Date(entry.createdAt).toLocaleDateString('es-ES',{timeZone:'Europe/Madrid'})}</WorkflowHint></View>
            <Button style={{alignSelf:compactList ? 'flex-start' : undefined,width:124}} size="small" variant="outline" onPress={() => onOpen(entry.linkId)}>
              {entry.status === 'JOINED' ? 'Ver ficha' : 'Ver invitación'}
            </Button>
          </View>)}
        </Card>
        </View>
      )}
      <NetworkStatistics
        onBillingMonth={(month, collaboratorId) =>
          navigation.navigate('ProfessionalBilling', { month, collaboratorId })
        }
      />
      {more || page > 0 ? (
        <ReferralPagination page={page} hasMore={more} loading={loading} onChange={setPage} />
      ) : null}
    </>
  );
}
