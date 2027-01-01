import { agreementShare } from '../collaborations/agreementShare';
import { ActionsMenu } from '../../components/common/ActionsMenu';
import { ManagedSessionPatientSelector } from '../../components/professional/ManagedSessionPatientSelector';
import type { Client } from '../../services/professionalService';
import { NetworkStatistics } from '../collaborations/NetworkStatistics';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { SimpleDropdown } from '../../components/common/SimpleDropdown';
import { ReferralLoadError, ReferralPagination, controlStyles } from './ReferralControls';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { WorkflowButton as Button, WorkflowHeader, WorkflowHeading, WorkflowColumns, WorkflowEmpty, WorkflowBadge, WorkflowMetric, WorkflowSummary, WorkflowTabs, WorkflowHint, WorkflowSearch, WorkflowDate, workflow } from './WorkflowUI';
import { useAuth } from '../../contexts/AuthContext';
import { useTheme } from '../../contexts/ThemeContext';
import { getErrorMessage } from '../../constants/errors';
import type { RootStackParamList } from '../../constants/types';
import * as service from '../../services/referralService';
import { rememberReferralIntent, clearPendingReferralIntent, getReferralGuestToken } from '../../services/pendingReferralIntent';
import { InlineReferralAccess, ReferralClinicalAccess } from './ReferralAccess';
import { ReferralComposer } from './ReferralComposer';
import { ReferralPatientSelector } from './ReferralPatientSelector';
import { ReferralDetailView } from './ReferralDetail';
import { ReferralCard, ReferralCheck, ReferralField, ReferralText, dateTime, money, referralStatusLabels, styles } from './ReferralElements';

export function ReferralsScreen({ route, navigation }: NativeStackScreenProps<RootStackParamList, 'Referrals'>) {
  const { user, isAuthenticated } = useAuth(); const { theme } = useTheme();
  const {width} = useWindowDimensions();
  const [filterWidth, setFilterWidth] = useState(0);
  const narrow = (filterWidth || width) < 950;
  const professional = user?.type === 'professional';
  const token = getReferralGuestToken(route.params?.id); const [guestSession, setGuestSession] = useState(''); const [challenge, setChallenge] = useState(''); const [code, setCode] = useState('');
  const [error, setError] = useState(''); const [message, setMessage] = useState(''); const [busy, setBusy] = useState(false); const [loading, setLoading] = useState(false);
  const [items, setItems] = useState<service.ReferralListItem[]>([]); const [page, setPage] = useState(0); const [more, setMore] = useState(false); const [direction, setDirection] = useState<'ALL' | 'SENT' | 'RECEIVED'>('ALL'); const [status, setStatus] = useState<service.ReferralStatus | undefined>();
  const [loadedOverview, setLoadedOverview] = useState<{month: string; direction: typeof direction; value?: service.ReferralOverview}>();
  const [group,setGroup]=useState<service.ReferralGroup>();
  const [purpose,setPurpose]=useState<service.ReferralPurpose>();
  const [from,setFrom]=useState('');
  const [to,setTo]=useState('');
  const [moreFilters,setMoreFilters] = useState(false);
  const [partners,setPartners]=useState<{id:string;name:string}[]>([]);
  const [partnerId,setPartnerId]=useState('');
  const [total,setTotal]=useState<number>();
  const [patientPicker,setPatientPicker] = useState(false);
  const [patientFilter,setPatientFilter] = useState<Client|null>(null);
  const [month,setMonth] = useState('');
  const overview = !loading && !error && loadedOverview?.month === month && loadedOverview.direction === direction ? loadedOverview.value : undefined;
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [directoryOnly, setDirectoryOnly] = useState<boolean>();
  const openDirectory = () => navigation.navigate('PublicSpecialists');
  const [choosingPatient, setChoosingPatient] = useState(false);
  const generation = useRef(0); const submitting = useRef(false);
  const id = route.params?.id; const clientId = route.params?.clientId;
  const filterClientId=route.params?.filterClientId;
  useEffect(() => { setGuestSession(''); setChallenge(''); setCode(''); setError(''); setMessage(''); }, [id, token, user?.id]);
  useEffect(()=>{if(route.params?.choosePatient){setChoosingPatient(true);navigation.setParams({choosePatient:undefined});}},[route.params?.choosePatient,navigation]);
  const back = () => { navigation.setParams({ id: undefined, clientId: undefined, token: undefined, agreementVersionId: undefined }); setGuestSession(''); setError(''); };
  const load = useCallback(async () => {
    if (!isAuthenticated || id || clientId) return;
    const current = ++generation.current; setLoading(true); setError('');
    try { const data = await service.listReferrals({ page,group,purpose,from:from || undefined,to:to || undefined, q: query || undefined, collaboratorId:partnerId || undefined, month:month || undefined, clientId:patientFilter?.id ?? filterClientId, direction: professional ? direction : undefined, status }); if (current === generation.current) { setDirectoryOnly(data.directoryOnly ?? false); setItems(data.items); setMore(data.hasMore); setLoadedOverview({month, direction, value:data.overview});setPartners(data.partners??[]);setTotal(data.filteredTotal); } }
    catch (err) { if (current === generation.current) setError(getErrorMessage(err, 'No se pudo cargar la bandeja.')); }
    finally { if (current === generation.current) setLoading(false); }
  }, [isAuthenticated, user?.id, id, clientId, page, group, purpose, from, to, direction, status, professional, query, month, patientFilter,filterClientId, partnerId]);
  useFocusEffect(useCallback(() => { void load(); return () => { generation.current++; }; }, [load]));
  useEffect(() => { if (isAuthenticated && id) clearPendingReferralIntent(); }, [isAuthenticated, id]);
  const run = async (operation: () => Promise<void>) => {
    if (submitting.current) return; submitting.current = true; setBusy(true); setError('');
    try { await operation(); } catch (err) { setError(getErrorMessage(err, 'No se pudo completar la operación. Reintenta.')); } finally { setBusy(false); submitting.current = false; }
  };
  if (id && token && !isAuthenticated && !guestSession) return <ScrollView contentContainerStyle={workflow.page} keyboardShouldPersistTaps="handled"><ReferralCard style={{ maxWidth: 640, width: "100%", alignSelf: "center" }}><WorkflowHeading icon="mail-outline" title="Tu propuesta privada" /><ReferralText>Verifica tu correo para conocer los profesionales, el precio y la información que puedes autorizar. No necesitas crear una cuenta.</ReferralText>
    <Button loading={busy} onPress={() => void run(async () => { const result = await service.requestReferralOtp(id, token); setChallenge(result.challenge); setMessage('Código solicitado al correo del paciente. Puede tardar unos minutos. Usa el último código recibido.'); })}>{challenge ? 'Solicitar otro código' : 'Enviar código a mi correo'}</Button>
    {challenge ? <><ReferralField label="Código de seis cifras" keyboardType="number-pad" maxLength={6} value={code} onChangeText={setCode} /><Button loading={busy} disabled={!/^\d{6}$/.test(code)} onPress={() => void run(async () => { const result = await service.verifyReferralOtp(id, challenge, code); setGuestSession(result.session); setCode(''); setMessage(''); })}>Verificar y abrir propuesta</Button></> : null}
    {message ? <ReferralText>{message}</ReferralText> : null}{error ? <ReferralText error>{error}</ReferralText> : null}
  </ReferralCard></ScrollView>;
  if (!isAuthenticated && !guestSession) return <ScrollView contentContainerStyle={workflow.page}><ReferralCard style={{ maxWidth: 640, width: "100%", alignSelf: "center" }}><WorkflowHeading icon="lock-closed-outline" title="Accede a tu propuesta" /><ReferralText>Inicia sesión con la cuenta del destinatario. Si recibiste un enlace sin cuenta, abre el enlace completo del correo para verificarlo.</ReferralText><Button onPress={async () => { if (id) await rememberReferralIntent(id); navigation.navigate('Login', { userType: 'CLIENT' }); }}>Entrar como paciente</Button><Button variant="outline" onPress={async () => { if (id) await rememberReferralIntent(id); navigation.navigate('Login', { userType: 'PROFESSIONAL' }); }}>Entrar como profesional</Button></ReferralCard></ScrollView>;
  if ((id || clientId) && !professional) return <ScrollView style={{backgroundColor:theme.bg}} contentContainerStyle={styles.page}>
    {guestSession && token ? <Button variant="ghost" onPress={() => { setGuestSession(''); setChallenge(''); setCode(''); }}>Verificar de nuevo mi correo</Button> : null}
    {id ? <ReferralDetailView id={id} access={{guestSession:guestSession || undefined}} onBack={back}/> : <ReferralText error>Esta acción solo está disponible para profesionales.</ReferralText>}
  </ScrollView>;
  const filterLabel = { color: theme.textPrimary, fontFamily: theme.fontSansSemiBold, fontSize: 14 };
  const stateControl = professional ? <View style={{gap:7}}><Text style={filterLabel}>Estado</Text>
    <SimpleDropdown<service.ReferralGroup|'DRAFT'|'ALL'> presentation="portal" accessibilityLabel="Filtrar por estado"
      value={group ?? 'ALL'}
      options={[{value:'ALL',label:'Todos los estados'},{value:'PENDING',label:'Pendiente'},{value:'ACTIVE',label:'Activa'},
        {value:'PAUSED',label:'En pausa'},{value:'DECLINED',label:'Rechazada'},{value:'CLOSED',label:'Finalizada'}]}
      onSelect={v=>{setStatus(undefined);setGroup(v==='ALL'||v==='DRAFT'?undefined:v);setPage(0);}} />
    </View> : <View style={{gap:7}}><Text style={filterLabel}>Estado</Text><SimpleDropdown<service.ReferralStatus | 'ALL'> presentation="portal" accessibilityLabel="Filtrar por estado" options={[{ value: 'ALL', label: 'Todos los estados' }, ...(Object.keys(referralStatusLabels) as service.ReferralStatus[]).filter(s => professional || s !== 'DRAFT').map(value => ({ value, label: value === 'PENDING_PATIENT' ? professional ? 'Pendiente del paciente' : 'Pendiente de mí' : referralStatusLabels[value] }))]} value={status ?? 'ALL'} highlightSelection={!!status} maxHeight={360} onSelect={value => { setStatus(value === 'ALL' ? undefined : value); setPage(0); }} /></View>;
  const partnerControl=<View style={{gap:7}}><Text style={filterLabel}>Colaborador</Text>
    <SimpleDropdown presentation="portal" accessibilityLabel="Filtrar por colaborador" value={partnerId} options={[{value:'',label:'Todos los colaboradores'},...partners.map(p=>({value:p.id,label:p.name}))]} onSelect={v=>{setPartnerId(v);setPage(0);}}/></View>;
  const monthControl = <WorkflowDate label="Mes de la derivación" granularity="month" value={month} onChangeText={value => {setMonth(value);setFrom('');setTo('');setPage(0);}} />;
  const summary = professional && overview ? <View style={[styles.row, {alignItems:'stretch'}]}>
      <WorkflowMetric icon="people-outline" value={direction==='RECEIVED'?overview.received:direction==='SENT'?overview.sent:overview.total} label={direction==='RECEIVED'?'Derivaciones recibidas':direction==='SENT'?'Derivaciones enviadas':'Derivaciones totales'} />
      <WorkflowMetric icon="pulse-outline" value={overview.active} label="Activas" />
      <WorkflowMetric icon="pause-circle-outline" value={overview.paused??0} label="En pausa" />
      <WorkflowMetric icon="checkmark-circle-outline" value={overview.finished} label="Finalizadas" />
      <WorkflowMetric icon="time-outline" value={overview.pending} label="Pendientes" />
      <WorkflowMetric icon="wallet-outline" value={direction==='RECEIVED' ? overview.receivedIncomeCents == null ? '—' : money(overview.receivedIncomeCents) : money(overview.commissionCents)} label={direction==='RECEIVED'?'Ingresos por atención':'Comisiones generadas como origen'} />
    </View> : null;
  const openRequests = () => navigation.navigate('ProfessionalSessions');
  const hasFilters = !!(group || purpose || from || to || status || query || filterClientId || patientFilter || month || partnerId);
  const overviewScreen = <ScrollView style={{ backgroundColor: theme.bg }} contentContainerStyle={[workflow.page, narrow && { gap: 12 }]} keyboardShouldPersistTaps="handled"><WorkflowHeader eyebrow="RED PROFESIONAL" title="Derivaciones" subtitle={professional ? "Gestiona las derivaciones y colaboraciones con otros especialistas." : "Consulta las propuestas de tus profesionales y responde a las que están pendientes."} />
    {!narrow && summary}
    <View style={listStyles.toolbar}>
      {professional ? <WorkflowTabs value={direction} options={[{value:'ALL',label:overview && direction==='ALL'?'Todas ('+overview.total+')':'Todas',accessibilityLabel:'Todas'},{value:'SENT',label:overview && direction==='ALL'?'Enviadas ('+overview.sent+')':'Enviadas',accessibilityLabel:'Enviadas'},{value:'RECEIVED',label:overview && direction==='ALL'?'Recibidas ('+overview.received+')':'Recibidas',accessibilityLabel:'Recibidas'}]} onSelect={value=>{setPage(0);setDirection(value);if(status==='DRAFT') setStatus(undefined);}} /> : null}
      {professional && <View style={[listStyles.actions, narrow && {gap:8}]}>
        <Button variant={group==='PENDING'?'primary':'outline'} size="small" onPress={()=>{setStatus(undefined);setGroup(group==='PENDING'?undefined:'PENDING');setPage(0);}}>{direction==='RECEIVED'?'Pendientes recibidas':direction==='SENT'?'Pendientes enviadas':'Pendientes'}</Button>
        <Button variant={status==='DRAFT'?'primary':'outline'} size="small" onPress={()=>{setStatus(status==='DRAFT'?undefined:'DRAFT');setGroup(undefined);setDirection('ALL');setPage(0);}}>Borradores</Button>
        {directoryOnly ? <Button size="small" onPress={openDirectory}>Explorar el Directorio</Button> : <Button accessibilityLabel="Derivar o colaborar" disabled={busy || directoryOnly === undefined} size="small" style={controlStyles.action} icon={!narrow && <Ionicons name="add-outline" size={18} color={theme.actionPrimaryText} />} onPress={() => {navigation.setParams({agreementVersionId:undefined});setChoosingPatient(true);}}>Derivar o colaborar</Button>}
        {narrow && summary && <WorkflowSummary title="Resumen de derivaciones">{summary}</WorkflowSummary>}
        {direction === 'RECEIVED' && <Button size="small" variant="outline" onPress={openRequests}>Solicitudes del Directorio</Button>}
      </View>}
    </View>
    <View onLayout={event => setFilterWidth(event.nativeEvent.layout.width)} style={[workflow.filterbar,{paddingVertical:6,borderTopWidth:1,borderColor:theme.borderLight}]}>
      {!narrow && professional && <View style={workflow.filterItem}>{partnerControl}</View>}
      {(!narrow || !professional) && <View style={workflow.filterItem}>{stateControl}</View>}
      {!narrow && professional && <View style={workflow.filterItem}>{monthControl}</View>}
      <WorkflowSearch label={professional ? 'Buscar por paciente, profesional o referencia' : 'Buscar por profesional o referencia'}
        placeholder={professional ? 'Paciente, profesional o ref.' : 'Profesional o referencia'}
        value={search} maxLength={80} onChange={setSearch} onSubmit={() => {setPage(0);setQuery(search.trim());}}/>
      {professional && <Button size="small" variant="outline" style={workflow.filterButton} accessibilityState={{expanded:moreFilters}}
        onPress={() => setMoreFilters(!moreFilters)}>Más filtros</Button>}
    </View>
    {professional && moreFilters ? <ReferralCard style={{zIndex:patientPicker ? 2 : 0,padding:14}}><View style={workflow.filterbar}>
      <View style={workflow.filterItem}><Text style={filterLabel}>Tipo de colaboración</Text>
        <SimpleDropdown<service.ReferralPurpose|'ALL'> presentation="portal" accessibilityLabel="Tipo de colaboración"
          value={purpose ?? 'ALL'} options={[{value:'ALL',label:'Todos los tipos'},{value:'TRANSFER',label:'Derivación'},{value:'COMPLEMENTARY',label:'Colaboración'}]}
          onSelect={value=>{setPurpose(value==='ALL'?undefined:value);setPage(0);}}/></View>
      <View style={workflow.filterItem}><WorkflowDate label="Desde" value={from} onChangeText={value=>{setFrom(value);setMonth('');setPage(0);}} /></View>
      <View style={workflow.filterItem}><WorkflowDate label="Hasta" value={to} onChangeText={value=>{setTo(value);setMonth('');setPage(0);}} /></View>
      {narrow && <><View style={workflow.filterItem}>{partnerControl}</View><View style={workflow.filterItem}>{stateControl}</View><View style={workflow.filterItem}>{monthControl}</View></>}
      <View style={{flexGrow:1,flexBasis:210,minWidth:0,zIndex:patientPicker ? 1 : 0}}><ManagedSessionPatientSelector remote clients={[]} selectedClient={patientFilter} selectedClientId={patientFilter?.id ?? ''} open={patientPicker} onOpenChange={setPatientPicker} onSelectClient={client=>{setPatientFilter(client);navigation.setParams({filterClientId:undefined});}} onSelect={()=>setPage(0)} placeholderSubtitle="Filtrar por un paciente de mi consulta" /></View>
    </View></ReferralCard> : null}
    {filterClientId && <WorkflowHint>Solo se muestran las derivaciones del paciente seleccionado en su ficha.</WorkflowHint>}
      {hasFilters ? <Button size="small" variant="outline" glyph="close-circle-outline" style={controlStyles.action} onPress={() => { setStatus(undefined);setGroup(undefined);setFrom('');setTo('');setPurpose(undefined); setSearch(''); setQuery(''); setPatientFilter(null);navigation.setParams({filterClientId:undefined}); setMonth('');setPartnerId(''); setPage(0); }}>Limpiar filtros</Button> : null}

    {professional ? <>
      {choosingPatient && directoryOnly === false && <ReferralPatientSelector
        onClose={() => setChoosingPatient(false)}
        onCreate={() => {
          setChoosingPatient(false);
          navigation.navigate('ProfessionalClients', { openCreatePatient: true, returnToReferral: true, agreementVersionId: route.params?.agreementVersionId });
        }}
        onSelect={patientId => navigation.setParams({ clientId: patientId })} />}
    </> : null}
    {loading ? <ActivityIndicator accessibilityLabel="Cargando derivaciones" /> : !items.length && !error ? <WorkflowColumns><WorkflowEmpty icon="swap-horizontal-outline" title="No hay propuestas en esta vista" description={status ? "No hay propuestas con este estado. Puedes quitar el filtro para consultar el resto." : professional ? "Las propuestas aparecerán aquí para que puedas seguir su evolución, desde el borrador hasta la aceptación." : "Aquí podrás consultar las propuestas de tus profesionales."} action={status ? <Button variant="outline" onPress={() => { setStatus(undefined); setPage(0); }}>Ver todos los estados</Button> : undefined} /><ReferralCard><WorkflowHeading icon="shield-checkmark-outline" title="Derivaciones y colaboraciones" /><WorkflowHeading title="Cartera propia" subtitle="El especialista envía la propuesta directamente a su colaborador." /><WorkflowHeading title="Directorio HERA" subtitle="Para estos pacientes utiliza «No puedo continuar con este acompañamiento» desde su ficha." /></ReferralCard></WorkflowColumns> : !error ? <ReferralInbox received={direction==='RECEIVED'} items={items} professional={professional} onOpen={id=>navigation.setParams({id})} onBilling={id=>navigation.navigate('ProfessionalBilling',{referralId:id})} /> : null}
    {error ? <ReferralLoadError message={error} loading={loading} onRetry={() => void load()} /> : null}{message ? <ReferralText>{message}</ReferralText> : null}
    {!error && (items.length > 0 || page > 0) ? <ReferralPagination total={total} page={page} hasMore={more} loading={loading} onChange={setPage} /> : null}
    {professional ? <NetworkStatistics /> : null}
  </ScrollView>;
  if (!professional) return overviewScreen;
  return <ReferralClinicalAccess key={user.id} overview={id||clientId ? undefined : overviewScreen}>
    {clinicalToken => <ScrollView style={{backgroundColor:theme.bg}} contentContainerStyle={[styles.page,{maxWidth:1400,padding:20}]} keyboardShouldPersistTaps="handled">
      {id ? <ReferralDetailView key={id} id={id} access={{ clinicalToken }} onBack={back} /> : <ReferralComposer onOpenDirectory={openDirectory} clientId={clientId!} agreementVersionId={route.params?.agreementVersionId} access={{ clinicalToken }} onSaved={nextId => navigation.setParams({ id: nextId, clientId: undefined })} onCancel={back} />}
    </ScrollView>}
  </ReferralClinicalAccess>;
}

function InboxPerson({name,avatar,reference}:{name:string;avatar?:string|null;reference?:string}) {
  const {theme}=useTheme();
  return <View style={{flexDirection:'row',alignItems:'center',gap:7,minWidth:0}}>
    {avatar ? <Image source={{uri:avatar}} style={{width:30,height:30,borderRadius:15}}/> :
      <View style={{width:30,height:30,borderRadius:15,backgroundColor:theme.successLight,alignItems:'center',justifyContent:'center'}}>
        <Text style={{color:theme.secondaryDark,fontFamily:theme.fontSansBold,fontSize:11}}>{name.split(/\s+/).slice(0,2).map(p=>p[0]).join('').toLocaleUpperCase('es')}</Text></View>}
    <View style={{flex:1,minWidth:0}}><Text style={{color:theme.textPrimary,fontFamily:theme.fontSansSemiBold,fontSize:14}}>{name}</Text>
    {reference && <Text style={{color:theme.textMuted,fontFamily:theme.fontSans,fontSize:11}}>Referencia · {reference}</Text>}</View></View>;
}
const reasonTitles:Record<service.ReferralContent['reason'],string>={
  COMPETENCE:'Ámbito de competencia',AVAILABILITY:'Disponibilidad',PREFERENCE:'Preferencia del paciente',
  COMPLEMENTARY:'Atención complementaria',OTHER:'Otro motivo',
};
function ProtectedReason({id,clinicalToken}:{id:string;clinicalToken:string}){
  const [reason,setReason]=useState<string>();
  useFocusEffect(useCallback(()=>{
    let live=true;
    const fetchReason=async()=>{
      try{
        const {content}=await service.getReferral(id,{clinicalToken});
        if(live) setReason(content?.reason ? reasonTitles[content.reason] : 'Motivo no disponible');
      }catch{if(live)setReason('No se pudo consultar el motivo. Revisa el acceso en el detalle.');}
    };
    void fetchReason();
    return ()=>{live=false;setReason(undefined);};
  },[id,clinicalToken]));
  return <ReferralText>Motivo · {reason ?? 'Consultando…'}</ReferralText>;
}
function CaseSettlement({item}:{item:service.ReferralListItem}){
  const { theme } = useTheme();
  const strong = { color: theme.textPrimary, fontFamily: theme.fontSansBold };
  const summary=item.settlement;
  const terms=summary ?? item.economics;
  if(!terms) return null;
  const amount=(amount:number,covered:number,receiving:boolean)=>{
    if(!amount && !covered)return null;
    return <View style={{ gap: 6 }}>
      <ReferralText>{receiving ? 'A tu favor' : 'A tu cargo'}</ReferralText>
      <View style={[workflow.fieldRow, { columnGap: 24, rowGap: 6 }]}>
        <WorkflowHint>Generado <Text style={strong}>{money(amount)}</Text></WorkflowHint>
        <WorkflowHint>Base con pago confirmado <Text style={strong}>{money(covered)}</Text></WorkflowHint>
        <WorkflowHint>{summary?.partial ? 'Sin asignar' : 'Pendiente'} <Text style={strong}>{money(amount-covered)}</Text></WorkflowHint>
      </View>
    </View>;
  };
  return <View style={{gap:10}}>
    <WorkflowHint>{summary?.multiple?'Varios repartos · Consulta el desglose por sesión':agreementShare(terms)}</WorkflowHint>
    {summary && amount(summary.fromOrigin,summary.coveredOrigin,!item.outgoing)}
    {summary?.fromRecipient!=null && amount(summary.fromRecipient,summary.coveredRecipient??0,!!item.outgoing)}
    {summary?.partial && <WorkflowHint>Hay pagos parciales o ajustes del periodo. Consulta el saldo de la liquidación en Facturación.</WorkflowHint>}
  </View>;
}
function ReferralInbox({items,professional,received,onOpen,onBilling}:{received:boolean;items:service.ReferralListItem[];professional:boolean;onOpen:(id:string)=>void;onBilling:(id:string)=>void}) {
  const {theme}=useTheme(),[wide,setWide]=useState(false);
  const [expanded,setExpanded]=useState<string>();
  const headers=professional && received ? ['Paciente','Profesional de origen','Propuesta','Estado','Sesiones','Importe repartido','Tu importe (atención)'] : professional?['Paciente','Colaborador','Tipo de propuesta','Fecha','Estado','Sesiones','Tu importe']:['Propuesta','Profesionales','Tipo de propuesta','Fecha','Estado'];
  const widths = received ? [1.5, 1.4, 1.25, 1.25, 0.72, 1, 1.05] : [1.5, 1.4, 1.15, 1, 1.3, 0.72, 1];
  return <View onLayout={e=>setWide(e.nativeEvent.layout.width>=940)}><ReferralCard style={{padding:10,gap:0}}>
    {wide && <View style={[listStyles.line,{backgroundColor:theme.bgMuted,paddingVertical:10}]}>{headers.map((h,i)=><Text key={h} style={{flex:widths[i],minWidth:0,color:theme.textPrimary,fontFamily:theme.fontSansBold,fontSize:12}}>{h}</Text>)}<View style={{width:140}}/></View>}
    {items.map(item=>{
      const purpose=item.purpose==='TRANSFER'?'Derivación':'Colaboración';
      const direction=item.outgoing === true?'Enviada':item.outgoing === false?'Recibida':'Propuesta';
      const peer=professional?item.partner?.name ?? (item.outgoing?'Pendiente de aceptación':item.origin.user.name):[item.origin.user.name,item.recipient?.user.name ?? item.proposedRecipientName].filter(Boolean).join(' → ');
      const patient=<InboxPerson name={item.patientName|| (professional?'Paciente de la propuesta':purpose)} reference={item.id.slice(-8)}/>;
      const partner=<InboxPerson name={peer} avatar={item.partner?.avatar}/>;
      const kind=<View style={{gap:3}}><ReferralText>{professional?direction:purpose}</ReferralText>{professional&&<Text style={{color:theme.textSecondary,fontSize:12,fontFamily:theme.fontSans}}>{purpose}</Text>}</View>;
      const date=new Date(item.createdAt).toLocaleDateString('es-ES',{timeZone:'Europe/Madrid',day:'numeric',month:'short',year:'numeric'});
      const state=<WorkflowBadge label={professional ? (item.paused ? 'En pausa' : item.status==='ACCEPTED' ? 'Activa' :
        item.status==='PENDING_RECIPIENT' ? item.outgoing?'Pendiente · Esperando respuesta':'Pendiente · Tu respuesta' :
        item.status==='PENDING_PATIENT' ? 'Pendiente del paciente' : item.status==='RETURNED' ? 'Pendiente · Completar' :
        item.status==='CANCELLED' || item.status==='EXPIRED' ? 'Finalizada · '+referralStatusLabels[item.status] : referralStatusLabels[item.status]) : (!professional&&item.status==='PENDING_PATIENT')?'Pendiente de tu decisión':referralStatusLabels[item.status]} tone={item.paused || item.status.startsWith('PENDING') || item.status==='RETURNED' ? 'pending' : item.status==='ACCEPTED'?'success':'neutral'}/>;
      const action=<View style={{flexDirection:'row',alignItems:'center',gap:6}}><Button size="small" style={{minWidth:94,paddingHorizontal:8,flexShrink:0}} variant="secondary" onPress={()=>onOpen(item.id)}>Ver detalle</Button>
        {professional&&!!item.economics&&<ActionsMenu compact context={'de '+item.id.slice(-8)} items={[{label:'Ver reparto en Facturación',icon:'wallet-outline',onPress:()=>onBilling(item.id)}]}/>}</View>;
      const cells=professional && received ? [patient,partner,<View style={{gap:3}}><ReferralText>{purpose}</ReferralText><WorkflowHint>{date}</WorkflowHint></View>,state] : [patient,partner,kind,<ReferralText>{date}</ReferralText>,state];
      const attending = item.economics?.recipientCents;
      if(professional && received) cells.push(<ReferralText>{item.economics?.sessions??"—"}</ReferralText>,<ReferralText>{attending!=null && item.economics?.commissionCents!=null?money(attending+item.economics.commissionCents):"—"}</ReferralText>,<ReferralText>{attending!=null?money(attending):"—"}</ReferralText>);
    if(professional && !received) {
      const own = item.outgoing === false ? attending : item.economics?.commissionCents;
      cells.push(<ReferralText>{item.economics?.sessions??'—'}</ReferralText>,
        <ReferralText>{own == null ? '—' : money(own) + (item.outgoing === false ? ' por atención' : ' por derivar')}</ReferralText>);
    }
      return <View key={item.id} style={{borderTopWidth:1,borderColor:theme.borderLight}}>
        {wide?<View style={[listStyles.line,{paddingVertical:10}]}>{cells.map((cell,i)=><View key={headers[i]} style={{flex:widths[i],minWidth:0}}>{cell}</View>)}<View style={{width:140}}>{action}</View></View>:
        <View style={{gap:9,padding:12}}><View style={workflow.footer}><View style={{flex:1,minWidth:140}}>{patient}</View>{state}</View>
          {partner}<WorkflowHint>{professional?direction+' · ':''}{purpose} · {date}</WorkflowHint><View style={workflow.footer}>
          {professional&&item.economics&&<WorkflowHint>{item.economics.sessions} {item.economics.sessions === 1 ? 'sesión' : 'sesiones'} · {item.outgoing === false ? (attending == null ? "—" : money(attending))+" por atención" : item.economics.commissionCents!=null ? money(item.economics.commissionCents)+" de reparto" : "—"}</WorkflowHint>}{action}</View></View>}
        {professional && <View style={{ paddingBottom: 10, gap: 10 }}>
          <View style={{ ...workflow.actions, paddingHorizontal: 10, alignItems: 'center' }}>
            {item.expiresAt&&item.status.startsWith('PENDING')&&<WorkflowHint>Vence {dateTime(item.expiresAt)}</WorkflowHint>}
            <Button size="small" variant="outline" glyph={expanded===item.id ? 'chevron-up' : 'chevron-down'} iconPosition="right"
              accessibilityState={{ expanded: expanded === item.id }} onPress={()=>setExpanded(old=>old===item.id?undefined:item.id)}>
              {expanded===item.id?'Ocultar información':'Motivo y reparto'}
            </Button>
          </View>
          {expanded===item.id && <View style={{ gap: 14, padding: wide ? 14 : 8, backgroundColor: theme.bgMuted, borderRadius: 12 }}>
            <CaseSettlement item={item}/>
            <InlineReferralAccess key={item.id}>{token=><ProtectedReason id={item.id} clinicalToken={token}/>}</InlineReferralAccess>
          </View>}
        </View>}
      </View>;
    })}</ReferralCard></View>;
}

const listStyles = StyleSheet.create({
  line:{flexDirection:'row',alignItems:'center',gap:12,paddingHorizontal:9},
  toolbar: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', gap: 16 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10, maxWidth: '100%' },
});
