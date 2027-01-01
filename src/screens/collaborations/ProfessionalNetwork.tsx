import { ParticipantName } from './ProfessionalIdentity';
import { agreementShare, fixedAmount } from './agreementShare';
import { ActionsMenu } from '../../components/common/ActionsMenu';
import * as Clipboard from 'expo-clipboard';
import { getProfessionalTypeLabel } from '../../constants/professionalTypes';
import { useAgreementRefresh } from './useCollaborationClock';
import { ResumeAgreement, SuspendAgreementDialog } from './AgreementPause';
import { CollaborationAgreement, CollaborationTermsForm, type CollaborationRun } from './CollaborationAgreement';
import { getCollaboration } from '../../services/collaborationService';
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
  WorkflowCaseButton,
  WorkflowDetailHeader,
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

// The header and every row share the same column widths, including the action.
const columns = [
  {flexBasis:162, flexGrow:5, minWidth:0},
  {flexBasis:158, flexGrow:1},
  {flexBasis:157, flexGrow:1.5},
  {flexBasis:146, flexGrow:1},
  {flexBasis:104, flexGrow:0.5},
];
const actionWidth = 128;
const progressHeight = 5;
const progressGap = 6;
const captionHeight = 18;
const captionGap = 4;

const labels: Record<service.NetworkStatus, string> = {
  PENDING: 'Pendiente de respuesta',
  STARTED: 'Registro iniciado',
  PROFILE_INCOMPLETE: 'Perfil incompleto',
  PROFILE_COMPLETE: 'Perfil completado',
  JOINED: 'Incorporado a la red',
  DECLINED: 'Propuesta rechazada',
  EXPIRED: 'Propuesta caducada',
  CANCELLED: 'Propuesta cancelada',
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
const milestones: Partial<Record<service.NetworkStatus, number>> = {
  PENDING: 1, STARTED: 2, PROFILE_INCOMPLETE: 2, PROFILE_COMPLETE: 3, JOINED: 4,
};

function IncorporationProgress({ entry }: { entry: service.NetworkEntry }) {
  const { theme } = useTheme();
  const reached = milestones[entry.status];
  if (!reached) return null;
  return <View style={{ flexDirection:'row', gap:4, marginHorizontal:10, alignSelf:'stretch' }} accessibilityRole="progressbar"
    accessibilityLabel={'Incorporación de ' + entry.name}
    aria-valuemin={0} aria-valuemax={4} aria-valuenow={reached} aria-valuetext={labels[entry.status]}>
    {[1,2,3,4].map(step => <View key={step} style={{flex:1, height:progressHeight, borderRadius:3,
      backgroundColor:step > reached ? theme.border : reached === 4 ? theme.success : theme.warningAmber }} />)}
  </View>;
}

function agreementLabel(entry: service.NetworkEntry) {
  if (entry.proposedShareBps != null) return 'Propuesta pendiente';
  if (entry.agreementConflict) return 'Revisar repartos';
  if (entry.pausedAgreement) return entry.activeAgreement ? 'Reparto activo y otro en pausa' : 'Reparto en pausa';
  if (entry.activeAgreement) return entry.pendingAgreement ? 'Reparto activo · Propuesta pendiente' : 'Reparto activo';
  switch (entry.agreementPreview?.state) {
    case 'DRAFT': return 'Borrador sin enviar';
    case 'AWAITING': return 'Falta la propuesta';
    case 'SCHEDULED': return 'Reparto programado';
  }
  return entry.pendingAgreement ? 'Invitación pendiente' : 'Sin reparto vigente';
}

function agreementTone(entry: service.NetworkEntry) {
  if (entry.pausedAgreement || entry.agreementConflict) return 'pending';
  if (entry.activeAgreement) return 'success';
  return entry.pendingAgreement || entry.agreementPreview || entry.proposedShareBps != null ? 'pending' : 'neutral';
}

function RosterShare({ outgoing, shareBps, fixedFeeCents }: {
  outgoing?: boolean;
  shareBps: number;
  fixedFeeCents?: number | null;
}) {
  const { theme } = useTheme();
  const percent = (bps: number) => String(bps / 100).replace('.', ',') + ' %';
  const direction = outgoing == null ? 'Bidireccional' : outgoing ? 'Derivas' : 'Atiendes';
  const icon = outgoing == null ? 'swap-horizontal' : outgoing ? 'arrow-forward' : 'arrow-back';
  const amount = fixedFeeCents == null ? null : fixedAmount(fixedFeeCents).replace(/(,00)? €$/, '\u00a0€');
  const label = {fontFamily:theme.fontSansSemiBold, fontSize:14, lineHeight:20, color:theme.textPrimary};
  const caption = {fontFamily:theme.fontSans, fontSize:13, lineHeight:captionHeight, color:theme.textSecondary};

  if (amount) return <View style={{gap:2}}>
    <View style={{flexDirection:'row', alignItems:'center', gap:5}}>
      <Ionicons name={icon} size={16} color={theme.textPrimary} />
      <NativeText style={label}>{direction}</NativeText>
    </View>
    <NativeText style={caption}>Hasta {amount} {outgoing == null ? 'por atención' : outgoing ? 'a quien atiende' : 'para ti'}</NativeText>
  </View>;
  if (outgoing == null) return <View style={{gap:2}}>
    <NativeText style={label}>{percent(shareBps)} al derivar</NativeText>
    <NativeText style={label}>{percent(10000-shareBps)} al atender</NativeText>
  </View>;
  return <NativeText style={label}>{direction} · {percent(outgoing ? shareBps : 10000-shareBps)} para ti</NativeText>;
}

function NetworkSplit({entry}: {entry: service.NetworkEntry}) {
  const {agreementPreview: preview, outgoingTerms: sent, incomingTerms: received} = entry;
  if (entry.agreementConflict) return <WorkflowHint>Consulta la ficha</WorkflowHint>;
  if (sent && received && sent.fixedFeeCents === received.fixedFeeCents && sent.shareBps === received.shareBps)
    return <RosterShare shareBps={sent.shareBps} fixedFeeCents={sent.fixedFeeCents}/>;
  if (sent || received) return <>
    {sent && <RosterShare {...sent}/>}
    {received && <RosterShare {...received}/>}
  </>;
  if (entry.proposedShareBps != null) {
    const outgoing = entry.proposalDirection === 'BOTH' ? undefined
      : (entry.role === 'SENDER') !== (entry.proposalDirection === 'RECEIVE');
    return <RosterShare outgoing={outgoing} shareBps={entry.proposedShareBps} fixedFeeCents={entry.proposedFixedFeeCents}/>;
  }
  if (preview?.state === 'DRAFT') {
    if (preview.fixedFeeCents === null) return <WorkflowHint>Falta el importe fijo</WorkflowHint>;
    if (preview.fixedFeeCents === undefined && preview.shareBps == null) return <WorkflowHint>Falta el porcentaje</WorkflowHint>;
    return <RosterShare outgoing shareBps={preview.shareBps ?? 0} fixedFeeCents={preview.fixedFeeCents}/>;
  }
  if (preview?.state === 'SCHEDULED' || preview?.state === 'PROPOSED')
    return <RosterShare outgoing={preview.bidirectional ? undefined : preview.outgoing} shareBps={preview.shareBps} fixedFeeCents={preview.fixedFeeCents}/>;
  return <WorkflowHint>{entry.pausedAgreement ? 'En pausa' : entry.pendingAgreement ? 'Ver propuestas' : 'Sin reparto activo'}</WorkflowHint>;
}

function agreementPeriod(entry: service.NetworkEntry) {
  const preview = entry.agreementPreview;
  if (preview?.state === 'SCHEDULED') return 'Desde ' + new Date(preview.validFrom).toLocaleDateString('es-ES',{timeZone:'Europe/Madrid'});
  if (!entry.terms) return null;
  if (entry.outgoingTerms && entry.incomingTerms && (entry.outgoingTerms.validUntil !== entry.incomingTerms.validUntil
    || entry.outgoingTerms.renewalMonths !== entry.incomingTerms.renewalMonths)) return 'Ver vigencias en la ficha';
  if (entry.terms.validUntil) return 'Hasta ' + new Date(Date.parse(entry.terms.validUntil)-1).toLocaleDateString('es-ES',{timeZone:'Europe/Madrid'});
  return entry.terms.renewalMonths ? 'Renovable · ' + entry.terms.renewalMonths + ' meses' : 'Indefinida';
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
  const [group,setGroup]=useState<''|'MEMBERS'|'PENDING'>('');
  const [specialty,setSpecialty]=useState('');
  const [specialties,setSpecialties]=useState<string[]>([]);
  const [caseDirection,setCaseDirection]=useState<'ALL'|'SENT'|'RECEIVED'>('ALL');
  const [rosterWidth, setRosterWidth] = useState(0);
  const compactList = (rosterWidth || width) < 950;
  const [showFilters, setShowFilters] = useState(false);
  const [removing,setRemoving]=useState(false);
  const [suspending, setSuspending] = useState(false);
  const [form, setForm] = useState(false);
  const [completing, setCompleting] = useState(false);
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
        const proposal = entry.agreementId ? await getCollaboration(entry.agreementId) : undefined;
        if (sequence.current === current) setSelected({
          ...entry, proposal: proposal?.proposalLink === link && entry.role === 'SENDER'
            ? {...proposal, recipient:{...proposal.recipient, name:entry.name}} : proposal,
        });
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
    setCompleting(false);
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
      if(action==='REMOVE_MEMBER'){setRemoving(false);onBack();return;}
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
      if (saved && entry?.proposal && values && typeof values === 'object' && 'action' in values) {
        if (values.action === 'ACCEPT_VERSION') setMessage('Invitación aceptada. Ya sois colaboradores en HERA.');
        onStepChange?.();
      }
      return saved;
    };
    const compactHeader = width < 500;
    const headerButton = compactHeader ? { flexGrow: 1, paddingHorizontal: 12 } : undefined;
    const current = agreements.filter(a => a.currentVersionId && !a.terminatedAt && a.revision);
    const active = current.filter(a => !a.suspendedAt);
    const paused = current.filter(a => a.suspendedAt);
    const onlyPaused = current.length === 1 ? paused[0] : undefined;
    const canSuspend = active.some(a=>a.outgoing) && !entry?.agreementConflict;
    const open = agreements.filter(a => !a.terminatedAt || Date.parse(a.terminatedAt) > Date.now());
    const outgoingAgreement = open.find(a => a.outgoing);
    const incoming = open.find(a => !a.outgoing);
    const actionNeeded = open.find(a => a.outgoing && a.changesRequested) ?? open.find(a => {
      const latest = a.versions[0];
      return !a.outgoing && !a.terminatedAt && !a.changesRequested && latest?.status === 'PROPOSED' &&
        (!latest.validUntil || Date.parse(latest.validUntil) > Date.now());
    });
    const hasDraft = entry?.agreementPreview?.state === 'DRAFT';
    const proposeLabel = hasDraft ? 'Retomar borrador' : incoming ? 'Proponer sentido inverso' : 'Proponer condiciones';
    const awaitingProposal = entry?.agreementPreview?.state === 'AWAITING' || (entry?.role === 'INVITEE' && !!entry.sentTerms && !agreements.length);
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
        <WorkflowDetailHeader secondary title={pending ? 'Propuesta de colaboración' : 'Ficha del colaborador'}
          backLabel="Volver a mi red" onBack={onBack}
          refresh={pending && entry.role === 'SENDER'
            ? { onPress: () => void load(), loading, disabled: busy, label: 'Actualizar estado' }
            : undefined} />
        {notice}
        {loading ? (
          <ActivityIndicator />
        ) : entry ? (
          <View style={{gap:16}}>
          <Card>
            <View style={[styles.row,{gap:16,alignItems:'center'}]}>
              <NetworkAvatar entry={entry} size={82} />
              <View style={{flex:1,minWidth:160,gap:5}}>
                <WorkflowHeading title={entry.name} subtitle={entry.profile ? [getProfessionalTypeLabel(entry.profile.profession) || entry.profile.specialty,'Profesional de tu red'].filter(Boolean).join(' · ') : !pending ? undefined : entry.role === 'SENDER' ? 'Invitación enviada' : 'Invitación recibida'} />
                <View style={styles.row}>
                  <WorkflowBadge label={entry.proposal?.changeRequest && !entry.proposal.changeRequest.kept ? 'Modificaciones solicitadas' : labels[entry.status]} tone={entry.joinedAt ? 'success' : pending ? 'pending' : 'neutral'} />
                  {entry.profile && <WorkflowBadge label={entry.profileComplete?'Perfil completo':'Perfil pendiente'} tone={entry.profileComplete?'success':'pending'}/>}
                  {entry.profile && <WorkflowBadge label={agreementLabel(entry)} tone={agreementTone(entry)} />}
                </View>
              </View>
              {entry.profile && <View style={[styles.row, { maxWidth: '100%' }, compactHeader && { width: '100%' }]}>
                {outgoingVersionId && <Button style={headerButton} size="small" onPress={() => navigation.navigate('Referrals', {
                  agreementVersionId: outgoingVersionId, choosePatient: true,
                })}>Derivar</Button>}
                {!outgoingVersionId && (actionNeeded ? reviewButton
                  : entry.agreementConflict || (paused.length > 0 && !onlyPaused) ? <Button style={headerButton} size="small" onPress={() => setTab('agreements')}>Revisar repartos</Button>
              : onlyPaused?.outgoing && onlyPaused.originSetupPending ? <Button onPress={()=>navigation.navigate('Collaborations',{id:onlyPaused.id})}>Configurar mi reparto</Button>
              : onlyPaused?.outgoing ? <ResumeAgreement id={onlyPaused.id} revision={onlyPaused.revision}
                      fullWidth={compactHeader} request={onlyPaused.resumeRequest} partner={entry.name} busy={busy || !!error} run={runAgreement} />
                  : outgoingAgreement ? <Button style={headerButton} size="small" onPress={() => viewAgreement(outgoingAgreement.id)}>Ver mis condiciones</Button>
                  : incoming ? <Button style={headerButton} size="small" onPress={() => viewAgreement(incoming.id)}>Ver condiciones recibidas</Button>
                  : entry.canProposeAgreement === false ? <Button style={headerButton} size="small" variant="outline" onPress={() => navigation.navigate('PublicSpecialists')}>Explorar el Directorio</Button>
                  : !awaitingProposal && <Button style={headerButton} size="small" onPress={()=>onAgreement(entry.profile!.email,entry.linkId,entry.name)}>{proposeLabel}</Button>)}
                {canSuspend && <Button style={headerButton} size="small" variant="outline" accessibilityLabel="Pausar colaboración" disabled={busy || !!error}
                  icon={<Ionicons name="pause-circle-outline" size={18} color={theme.textPrimary} />}
                  onPress={() => setSuspending(true)}>Pausar colaboración</Button>}
                {outgoingVersionId && reviewButton}
                <View style={[styles.row, { maxWidth: '100%' }, compactHeader && { width: '100%' }]}>
                <Button style={headerButton} size="small" variant="outline" onPress={()=>void Linking.openURL('mailto:'+entry.profile!.email).catch(()=>setError('No se pudo abrir la aplicación de correo.'))}>Enviar mensaje</Button>
                <ActionsMenu compact context="del colaborador" items={[
                  {label:"Copiar correo profesional",icon:"copy-outline",onPress:()=>void Clipboard.setStringAsync(entry.profile!.email).then(ok=>ok ? setMessage("Correo profesional copiado.") : setError("No se pudo copiar el correo.")).catch(()=>setError("No se pudo copiar el correo."))},
              ...(entry.canRemove ? [{label:"Quitar de mi red",icon:"person-remove-outline" as const,onPress:()=>setRemoving(true)}] : []),
                  {label:"Abrir notas privadas",icon:"clipboard-outline",onPress:()=>setTab("notes")},
                ]}/>
                </View>
              </View>}
            </View>
            {removing && <Card><Text title>Quitar a {entry.name} de mi red</Text>
              <WorkflowHint>Se cerrará la colaboración en ambos sentidos. Se conservan las sesiones realizadas, facturas, liquidaciones e histórico. Resuelve antes todos los casos y pagos abiertos.</WorkflowHint>
        {entry.removalBlockers?.cases && <Text>Quedan derivaciones activas, pendientes o en borrador.</Text>}
        {entry.removalBlockers?.appointments && <Text>Hay citas pendientes o confirmadas.</Text>}
        {entry.removalBlockers?.proposals && <Text>Quedan invitaciones sin resolver.</Text>}
        {entry.removalBlockers?.payments && <Text>Hay liquidaciones abiertas, documentos o pagos pendientes.</Text>}
        <View style={styles.row}>
          <Button variant="outline" onPress={()=>{setRemoving(false);setTab('cases');}}>Revisar derivaciones</Button>
          {entry.removalBlockers?.appointments && agreements.map(a=><Button key={'sessions-'+a.id} variant="outline" onPress={()=>navigation.navigate('Collaborations',{id:a.id,tab:'sessions'})}>Revisar citas {a.outgoing?'derivadas':'recibidas'}</Button>)}
          {entry.removalBlockers?.proposals && <Button variant="outline" onPress={()=>{setRemoving(false);setTab('agreements');}}>Revisar invitaciones</Button>}
          {agreements.map(a=><Button key={a.id} variant="outline" onPress={()=>navigation.navigate('Collaborations',{id:a.id,tab:'periods'})}>{a.outgoing ? 'Liquidaciones de mis envíos' : 'Liquidaciones de mis atenciones'}</Button>)}
        </View>
              <View style={styles.row}><Button variant="outline" onPress={()=>setRemoving(false)} disabled={busy}>Cancelar</Button>
              <Button disabled={busy || Object.values(entry.removalBlockers??{}).some(Boolean)} onPress={()=>act(entry,'REMOVE_MEMBER')}>Confirmar retirada</Button></View>
            </Card>}
            {suspending && <SuspendAgreementDialog partner={entry.name} busy={busy} run={runAgreement}
              agreements={active.filter(a=>a.outgoing).map(a => ({ id: a.id, revision: a.revision, outgoing: !!a.outgoing }))}
        onPaused={id=>navigation.navigate('Collaborations',{id,tab:'patients'})}
        onClose={() => setSuspending(false)} />}
            {active.length > 0 && paused.length === 1 && <WorkflowHint>
              {paused[0].outgoing ? 'Las derivaciones que envías están en pausa.' : 'Las derivaciones que recibes están en pausa.'}
              {paused[0].resumeRequest === 'PARTNER' ? ' Revisa la solicitud de reactivación en «Condiciones».' : ''}
            </WorkflowHint>}
      {paused.filter(item=>item.outgoing).map(item=><Button key={item.id} variant="outline" onPress={()=>navigation.navigate('Collaborations',{id:item.id,tab:item.originSetupPending?undefined:'patients'})}>{item.originSetupPending ? 'Configurar mi reparto' : 'Resolver pacientes y citas de la pausa'}</Button>)}
            {entry.agreementConflict && <Text error>Hay varios repartos vigentes en un mismo sentido. Podéis suspender o cerrar el reparto que ya no corresponda antes de volver a derivar en ese sentido.</Text>}
            {entry.agreementPreview?.state === 'SCHEDULED' && <WorkflowHint>El reparto se aplicará desde el {new Date(entry.agreementPreview.validFrom).toLocaleDateString('es-ES',{timeZone:'Europe/Madrid'})}.</WorkflowHint>}
            {entry.profile && !agreements.length && <WorkflowHint>{hasDraft
              ? 'El colaborador ya está en tu red. Retoma el borrador y envía la invitación.'
              : awaitingProposal
                ? 'Ya estás en la red de ' + entry.name + '. Podrás aceptar la invitación cuando la recibas.'
                : 'Ya estáis en la misma red. Configura el reparto antes de derivar pacientes.'}</WorkflowHint>}
            </Card>
            {entry.status === 'DECLINED' && entry.rejectionReason && <Card>
              <WorkflowHeading title="Motivo del rechazo" />
              <Text>{entry.rejectionReason}</Text>
            </Card>}
            {pending && entry.role === 'SENDER' && <View style={styles.row}>
              <WorkflowBadge tone={entry.delivery === 'SENT' ? 'success' : 'pending'} label={entry.delivery ? deliveryLabels[entry.delivery] : 'Envío sin confirmar'} />
            </View>}
            {pending && entry.role === 'SENDER' && entry.delivery === 'FAILED' && <Text error>Se han agotado los intentos de envío. Puedes reenviar el enlace para volver a intentarlo.</Text>}
            {pending && entry.expiresAt && <WorkflowHint>La propuesta caduca el {dateTime(entry.expiresAt)}</WorkflowHint>}
            {pending && entry.proposal && <CollaborationAgreement collaboration={entry.proposal} busy={busy} run={runAgreement}/>}
            {pending && !entry.proposal && entry.role === 'SENDER' && (completing
              ? <CollaborationTermsForm allowDirection busy={busy} partnerName={entry.name} savedTerms={entry.sentTerms}
                  onCancel={() => setCompleting(false)} onSubmit={async version => {
                    if (await run(JSON.stringify([entry.id,entry.revision,version]),key=>service.completeProposal(entry,key,version))) {
                      setCompleting(false);
                      await load();
                    }
                    onStepChange?.();
                  }}/>
              : <Button disabled={busy} onPress={()=>setCompleting(true)}>Completar y enviar invitación</Button>)}
            {entry.sentTerms && tab === 'agreements' && <TermsSummary d={entry.sentTerms} name={entry.name} invitation={entry.role} initialTerms/>}
            {entry.profile && <WorkflowTabs value={tab} onSelect={value => { setTab(value); if (value === 'agreements') void load(true); }} options={[
              {value:'profile',label:'Información general',icon:'person-outline'}, {value:'agreements',label:'Condiciones',icon:'document-text-outline'},
              {value:'cases',label:'Derivaciones',icon:'swap-horizontal-outline'}, {value:'activity',label:'Actividad',icon:'stats-chart-outline'},{value:'notes',label:'Notas',icon:'clipboard-outline'},
            ] as const} />}
            {entry.profile && tab === 'profile' && agreements.map(agreement => agreement.payments &&
              <NetworkPayments partner={entry.name} key={agreement.id} collaborationId={agreement.id} isOrigin={!!agreement.outgoing}
                agreementLabel={agreement.terminatedAt && Date.parse(agreement.terminatedAt) <= Date.now()
                  ? 'Reparto finalizado el ' + dateTime(agreement.terminatedAt) : undefined}
                payments={agreement.payments} busy={busy || !!error} onRefresh={() => load(true)}
                run={(values, operation, onError) => run(JSON.stringify(values), operation, onError)}
                onReview={periodId => navigation.navigate('Collaborations', { id: agreement.id, tab: 'periods', periodId })} />)}
            {entry.profile && tab === 'profile' && agreements.map(agreement => agreement.reversePayments &&
              <NetworkPayments partner={entry.name} key={"reverse-"+agreement.id} collaborationId={agreement.id} isOrigin={!agreement.outgoing}
                agreementLabel={agreement.terminatedAt && Date.parse(agreement.terminatedAt) <= Date.now()
                  ? 'Reparto finalizado el ' + dateTime(agreement.terminatedAt) : undefined}
                payments={agreement.reversePayments} busy={busy || !!error} onRefresh={() => load(true)}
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
              <WorkflowHeading icon="document-text-outline" title="Condiciones de colaboración" />
              {!entry.agreements?.length && !entry.sentTerms && !hasDraft && <WorkflowHint>Aún no hay repartos.</WorkflowHint>}
              {entry.agreements?.map(agreement => {
                const state = agreement.terminatedAt
                  ? Date.parse(agreement.terminatedAt) > Date.now() ? 'Finalización programada' : 'Finalizado'
                  : agreement.suspendedAt ? 'En pausa' : agreement.changesRequested ? 'Modificaciones solicitadas'
                  : agreement.effectiveVersion ? 'Activo · Versión ' + agreement.effectiveVersion
                  : agreement.versions[0]?.validUntil && Date.parse(agreement.versions[0].validUntil) <= Date.now() ? 'Caducado'
                  : agreement.versions[0]?.status === 'ACCEPTED' && agreement.terms && Date.parse(agreement.terms.validFrom) > Date.now()
                    ? 'Programado · Desde ' + new Date(agreement.terms.validFrom).toLocaleDateString('es-ES',{timeZone:'Europe/Madrid'})
                  : agreement.versions[0]?.status === 'ACCEPTED' ? 'Aceptado fuera de vigencia'
                  : agreement.versions[0]?.status === 'REJECTED' ? 'Rechazado' : 'Invitación pendiente';
                return <View key={agreement.id} style={[workflow.footer, {borderTopWidth:1,borderColor:theme.borderLight,paddingTop:12}]}>
                  <View style={{gap:6, maxWidth:'100%', flexShrink:1}}>
                    <WorkflowBadge label={state} tone={state.startsWith('Activo') ? 'success' : state === 'Invitación pendiente' || state === 'En pausa' ? 'pending' : 'neutral'} />
                    {agreement.terms && <><Text>{agreement.outgoing ? <>Derivas a <ParticipantName>{entry.name}</ParticipantName></> : <><ParticipantName>{entry.name}</ParticipantName> te deriva pacientes</>} · {agreementShare(agreement.terms)}</Text><WorkflowHint>{agreement.terms.sessionTypes.map(type=>({VIDEO_CALL:'Online',IN_PERSON:'Presencial',PHONE_CALL:'Telefónica'})[type] ?? type).join(' · ')} · Liquidación {agreement.terms.settlementMode==='SESSION'?'por sesión':'mensual'} · {agreement.terms.validUntil?'Hasta '+new Date(Date.parse(agreement.terms.validUntil)-1).toLocaleDateString('es-ES',{timeZone:'Europe/Madrid'}):agreement.terms.renewalMonths?'Renovación cada '+agreement.terms.renewalMonths+' meses':'Vigencia indefinida'}</WorkflowHint></>}
                    {Boolean(agreement.effectiveVersion) && agreement.versions[0]?.status === 'PROPOSED' && !agreement.changesRequested && (!agreement.versions[0].validUntil || Date.parse(agreement.versions[0].validUntil) > Date.now()) && <WorkflowHint>Nueva versión pendiente</WorkflowHint>}
                  </View>
                  <View style={workflow.actions}>
                    {agreement.outgoing && !agreement.originSetupPending && paused.includes(agreement) && (!onlyPaused || actionNeeded) &&
                      <ResumeAgreement id={agreement.id} revision={agreement.revision} request={agreement.resumeRequest}
                        partner={entry.name} busy={busy || !!error} run={runAgreement} />}
                    <Button size="small" variant="secondary" glyph="document-text-outline" onPress={() => viewAgreement(agreement.id)}>Ver condiciones</Button>
                  </View>
                </View>;
              })}
            </Card>}
            {tab === 'cases' && <Card>
              <WorkflowHeading icon="swap-horizontal-outline" title="Derivaciones con este colaborador" />
              <WorkflowTabs value={caseDirection} onSelect={setCaseDirection} options={[{value:'ALL',label:'Últimas'},{value:'SENT',label:'Enviadas ('+(entry.caseCounts?.sent ?? 0)+')'},{value:'RECEIVED',label:'Recibidas ('+(entry.caseCounts?.received ?? 0)+')'}]}/>
              {!entry.cases?.some(item=>caseDirection==='ALL' || item.outgoing===(caseDirection==='SENT')) && <WorkflowHint>Aún no hay derivaciones autorizadas.</WorkflowHint>}
              {entry.cases?.filter(item=>caseDirection==='ALL' || item.outgoing===(caseDirection==='SENT')).map(item => <View key={item.id} style={[workflow.footer, {borderTopWidth:1,borderColor:theme.borderLight,paddingTop:12}]}>
                <View style={{gap:5,flexBasis:210,flexGrow:1,minWidth:0}}><Text>{item.patientName || "Referencia · "+item.id.slice(-8)}</Text><WorkflowHint>{item.outgoing?"Enviada":"Recibida"} · {item.purpose==="TRANSFER"?"Cambio de profesional":"Atención complementaria"} · {dateTime(item.createdAt)}</WorkflowHint></View>
                <WorkflowBadge label={referralStatusLabels[item.status]} tone={item.status === 'ACCEPTED' ? 'success' : item.status.startsWith('PENDING') ? 'pending' : 'neutral'} />
                <WorkflowCaseButton onPress={() => navigation.navigate('Referrals', {id:item.id})} />
              </View>)}
            </Card>}
            {pending && entry.role === 'SENDER' && !completing ? (
              <View style={styles.row}>
                {entry.invitationUrl && <Button variant="outline" disabled={busy} onPress={() => void Clipboard.setStringAsync(entry.invitationUrl!)
                  .then(ok => ok ? setMessage('Enlace de invitación copiado.') : setError('No se pudo copiar el enlace.'))
                  .catch(() => setError('No se pudo copiar el enlace.'))}>Copiar enlace</Button>}
                {entry.proposal && <Button disabled={busy} onPress={() => act(entry, 'RESEND')}>
                  Reenviar enlace
                </Button>}
                <Button disabled={busy} variant="outline" onPress={() => act(entry, 'CANCEL')}>
                  Cancelar invitación
                </Button>
              </View>
            ) : null}
            {pending && entry.role === 'INVITEE' && !entry.proposal && <>
              {entry.proposedShareBps == null
                ? <WorkflowHint><ParticipantName>{entry.name}</ParticipantName> todavía tiene que enviar la propuesta. Podrás revisarla aquí cuando la recibas.</WorkflowHint>
                : <>
                  <WorkflowHint>Completa los datos que faltan en tu perfil para revisar la propuesta.</WorkflowHint>
                  <Button disabled={busy} onPress={() => void run(entry.id + '/profile', async key => {
                    if (entry.status === 'PENDING') await service.decide(entry, 'START', key);
                    navigation.navigate('ProfessionalProfile');
                  })}>Completar mi perfil</Button>
                </>}
              <Button variant="ghost" disabled={busy} onPress={() => act(entry, 'DECLINE')}>Declinar invitación</Button>
            </>}
          </View>
        ) : null}
      </>
    );
  }
  if (form) return <NetworkInvitationForm onStepChange={onStepChange} busy={busy}
    notice={error ? <Text error>{error}</Text> : null}
    onCancel={() => { setForm(false); setError(''); onStepChange?.(); }}
    onInvite={async (contact, version) => {
      await run(JSON.stringify({contact,version}),async key => {
        await service.propose(contact, key, version);
        setForm(false);
        setMessage('Invitación registrada. Puedes consultar su estado en «Mi red».');
        await load();
      });
      onStepChange?.();
    }} />;
  const summary = counts ? (
    <View style={[styles.row, {alignItems:'stretch'}]}>
      {([
        ['people-outline', counts.members, 'Colaboradores', null],
        ['document-text-outline', counts.activeAgreements, 'Repartos activos', counts.pendingAgreements ? counts.pendingAgreements + ' invitaciones pendientes' : null],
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
      <WorkflowHeader title="Colaboradores" subtitle="Consulta tus colaboradores, sus repartos y las invitaciones pendientes." action={
        <View style={workflow.actions}>
          <Button size="small" onPress={() => {setMessage('');setError('');setForm(true);onStepChange?.();}}>Añadir colaborador</Button>
          {compactList && summary && <WorkflowSummary title="Resumen de mi red">{summary}</WorkflowSummary>}
        </View>
      } />
      {navigationTabs}
      {notice}
      {!compactList && summary}
      <WorkflowTabs value={group} onSelect={value=>{setGroup(value);setStatus('');setPage(0);}} options={[{value:'',label:'Toda mi red',icon:'people-outline'},{value:'MEMBERS',icon:'checkmark-circle-outline',label:'Incorporados'},{value:'PENDING',icon:'mail-outline',label:counts?.pending ? 'Invitaciones pendientes (' + counts.pending + ')' : 'Invitaciones pendientes'}]}/>
      <View onLayout={event => setRosterWidth(event.nativeEvent.layout.width)} style={workflow.filterbar}>
        <WorkflowSearch label="Nombre del colaborador o correo profesional" placeholder="Nombre o correo" value={search} maxLength={254} onChange={setSearch} onSubmit={() => {setQuery(search.trim());setPage(0);}} />
        {compactList && <Button variant="outline" size="small" style={workflow.filterButton}
          accessibilityState={{expanded:showFilters}} onPress={() => setShowFilters(!showFilters)}>
          {filterCount ? `Filtros (${filterCount})` : 'Filtros'}
        </Button>}
        {(!compactList || showFilters) && <>
        <View style={workflow.filterItem}><WorkflowSelect label="Propuestas" value={direction} options={[{value:'',label:'Todas'},{value:'SENT',label:'Enviadas'},{value:'RECEIVED',label:'Recibidas'}]} onSelect={value=>{setDirection(value);setPage(0);}}/></View>
        <View style={workflow.filterItem}><WorkflowSelect label="Especialidad" value={specialty} options={[{value:'',label:'Todas las especialidades'},...specialties.map(s=>({value:s,label:s}))]} onSelect={value=>{setSpecialty(value);setPage(0);}}/></View>
        <View style={workflow.filterItem}><WorkflowSelect
          label="Estado de incorporación"
          value={status}
          options={[
            { value: '', label: 'Todos los estados' },
            ...(['PENDING','JOINED','DECLINED','EXPIRED','CANCELLED'] as service.NetworkStatus[]).map((value) => ({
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
            : 'Aún no tienes colaboradores ni propuestas.'}
        </WorkflowHint>
      ) : (
        <View>
        <Card style={{padding:compactList ? 12 : 6,gap:0}}>
          {!compactList && <View style={{flexDirection:'row',alignItems:'center',padding:12,gap:12,backgroundColor:theme.successLight,borderRadius:8}}>
            {['Profesional','Incorporación','Reparto por sesión','Estado y vigencia','Primer contacto'].map((title,i) =>
              <View key={title} style={columns[i]}><NativeText style={{fontFamily:theme.fontSansSemiBold,fontSize:13,color:theme.textPrimary}}>{title}</NativeText></View>)}
            <View style={{width:actionWidth}} />
          </View>}
          {rows.map(entry => {
            const period = agreementPeriod(entry);
            const progress = !!milestones[entry.status];
            return <View key={entry.id} style={{flexDirection:compactList ? 'column' : 'row',alignItems:compactList ? 'flex-start' : 'center',gap:compactList ? 8 : 12,paddingHorizontal:compactList ? 6 : 12,paddingVertical:compactList ? 16 : period ? 8 : 12,borderBottomWidth:1,borderColor:theme.borderLight}}>
              <View style={[styles.row, compactList ? {width:'100%'} : columns[0]]}><NetworkAvatar entry={entry} /><View style={{flex:1,minWidth:0,gap:3}}>
                <NativeText style={{fontFamily:theme.fontSansSemiBold,fontSize:15,color:theme.textPrimary}}>{entry.name}</NativeText>
                <NativeText style={{fontFamily:theme.fontSans,fontSize:13,lineHeight:captionHeight,color:theme.textSecondary}}>{entry.profile ? entry.profile.specialty || 'Profesional de tu red'
                  : entry.delivery && entry.delivery !== 'SENT' ? deliveryLabels[entry.delivery]
                  : entry.role === 'SENDER' ? 'Invitación enviada' : 'Invitación recibida'}</NativeText>
                {entry.profile && <NativeText selectable numberOfLines={1} ellipsizeMode="middle" accessibilityLabel={entry.profile.email}
                  style={{fontFamily:theme.fontSansSemiBold,fontSize:13,lineHeight:captionHeight,color:theme.textPrimary}}>{entry.profile.email}</NativeText>}
              </View></View>
              <View style={compactList ? {maxWidth:'100%'} : columns[1]}>
                <View style={{alignSelf:'flex-start',maxWidth:'100%',gap:progressGap,paddingTop:!compactList && progress ? progressHeight + progressGap : 0}}>
                  <WorkflowBadge label={labels[entry.status]} tone={entry.status === 'JOINED' ? 'success' : ['PENDING','STARTED','PROFILE_INCOMPLETE','PROFILE_COMPLETE'].includes(entry.status) ? 'pending' : 'neutral'} />
                  {progress && <IncorporationProgress entry={entry} />}
                </View>
              </View>
              <View style={[!compactList && columns[2],{gap:4}]}><NetworkSplit entry={entry} /></View>
              <View style={[compactList ? styles.row : columns[3],{gap:captionGap,paddingTop:!compactList && period ? captionHeight + captionGap : 0}]}>
                <WorkflowBadge label={agreementLabel(entry)} tone={agreementTone(entry)} />
                {period && <NativeText style={{fontFamily:theme.fontSans,fontSize:13,lineHeight:captionHeight,color:theme.textSecondary}}>{period}</NativeText>}
              </View>
              <View style={!compactList && columns[4]}><WorkflowHint>{compactList?'Primer contacto · ':''}{new Date(entry.createdAt).toLocaleDateString('es-ES',{timeZone:'Europe/Madrid'})}</WorkflowHint></View>
              <Button style={{alignSelf:compactList ? 'stretch' : 'center',width:compactList ? '100%' : actionWidth, paddingHorizontal:8}} size="small" variant="secondary" glyph="chevron-forward" iconPosition="right" onPress={() => onOpen(entry.linkId)}>
                {entry.status === 'JOINED' ? 'Ver ficha' : 'Ver invitación'}
              </Button>
            </View>;
          })}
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
