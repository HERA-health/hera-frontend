import { ActionsMenu } from '../../components/common/ActionsMenu';
import { ManagedSessionPatientSelector } from '../../components/professional/ManagedSessionPatientSelector';
import type { Client } from '../../services/professionalService';
import { ReferralPreferencesForm } from './ReferralPreferencesForm';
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
import { ReferralClinicalAccess } from './ReferralAccess';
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
  const [moreFilters,setMoreFilters] = useState(false);
  const [partners,setPartners]=useState<{id:string;name:string}[]>([]);
  const [partnerId,setPartnerId]=useState('');
  const [total,setTotal]=useState<number>();
  const [patientPicker,setPatientPicker] = useState(false);
  const [patientFilter,setPatientFilter] = useState<Client|null>(null);
  const [month,setMonth] = useState('');
  const overview = loadedOverview?.month === month && loadedOverview.direction === direction ? loadedOverview.value : undefined;
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [directoryOnly, setDirectoryOnly] = useState<boolean>();
  const openDirectory = () => navigation.navigate('PublicSpecialists');
  const [choosingPatient, setChoosingPatient] = useState(false);
  const [preferences, setPreferences] = useState<service.ReferralPreferences | null>(null);
  const [preferencesError, setPreferencesError] = useState('');
  const generation = useRef(0); const submitting = useRef(false);
  const id = route.params?.id; const clientId = route.params?.clientId;
  useEffect(() => { setGuestSession(''); setChallenge(''); setCode(''); setError(''); setMessage(''); }, [id, token, user?.id]);
  useEffect(()=>{if(route.params?.choosePatient){setChoosingPatient(true);navigation.setParams({choosePatient:undefined});}},[route.params?.choosePatient,navigation]);
  const back = () => { navigation.setParams({ id: undefined, clientId: undefined, token: undefined, agreementVersionId: undefined }); setGuestSession(''); setError(''); };
  const load = useCallback(async () => {
    if (!isAuthenticated || id || clientId) return;
    const current = ++generation.current; setLoading(true); setError('');
    try { const data = await service.listReferrals({ page, q: query || undefined, collaboratorId:partnerId || undefined, month:month || undefined, clientId:patientFilter?.id, direction: professional ? direction : undefined, status }); if (current === generation.current) { setDirectoryOnly(data.directoryOnly ?? false); setItems(data.items); setMore(data.hasMore); setLoadedOverview({month, direction, value:data.overview});setPartners(data.partners??[]);setTotal(data.filteredTotal); } }
    catch (err) { if (current === generation.current) setError(getErrorMessage(err, 'No se pudo cargar la bandeja.')); }
    finally { if (current === generation.current) setLoading(false); }
  }, [isAuthenticated, user?.id, id, clientId, page, direction, status, professional, query, month, patientFilter, partnerId]);
  useFocusEffect(useCallback(() => { void load(); return () => { generation.current++; }; }, [load]));
  useEffect(() => { if (isAuthenticated && id) clearPendingReferralIntent(); }, [isAuthenticated, id]);
  const run = async (operation: () => Promise<void>, reportError = setError) => {
    if (submitting.current) return; submitting.current = true; setBusy(true); reportError('');
    try { await operation(); } catch (err) { reportError(getErrorMessage(err, 'No se pudo completar la operación. Reintenta.')); } finally { setBusy(false); submitting.current = false; }
  };
  if (id && token && !isAuthenticated && !guestSession) return <ScrollView contentContainerStyle={workflow.page} keyboardShouldPersistTaps="handled"><ReferralCard style={{ maxWidth: 640, width: "100%", alignSelf: "center" }}><WorkflowHeading icon="mail-outline" title="Tu propuesta privada" /><ReferralText>Verifica tu correo para conocer los profesionales, el precio y la información que puedes autorizar. No necesitas crear una cuenta.</ReferralText>
    <Button loading={busy} onPress={() => void run(async () => { const result = await service.requestReferralOtp(id, token); setChallenge(result.challenge); setMessage('Código solicitado al correo del paciente. Puede tardar unos minutos. Usa el último código recibido.'); })}>{challenge ? 'Solicitar otro código' : 'Enviar código a mi correo'}</Button>
    {challenge ? <><ReferralField label="Código de seis cifras" keyboardType="number-pad" maxLength={6} value={code} onChangeText={setCode} /><Button loading={busy} disabled={!/^\d{6}$/.test(code)} onPress={() => void run(async () => { const result = await service.verifyReferralOtp(id, challenge, code); setGuestSession(result.session); setCode(''); setMessage(''); })}>Verificar y abrir propuesta</Button></> : null}
    {message ? <ReferralText>{message}</ReferralText> : null}{error ? <ReferralText error>{error}</ReferralText> : null}
  </ReferralCard></ScrollView>;
  if (!isAuthenticated && !guestSession) return <ScrollView contentContainerStyle={workflow.page}><ReferralCard style={{ maxWidth: 640, width: "100%", alignSelf: "center" }}><WorkflowHeading icon="lock-closed-outline" title="Accede a tu propuesta" /><ReferralText>Inicia sesión con la cuenta del destinatario. Si recibiste un enlace sin cuenta, abre el enlace completo del correo para verificarlo.</ReferralText><Button onPress={async () => { if (id) await rememberReferralIntent(id); navigation.navigate('Login', { userType: 'CLIENT' }); }}>Entrar como paciente</Button><Button variant="outline" onPress={async () => { if (id) await rememberReferralIntent(id); navigation.navigate('Login', { userType: 'PROFESSIONAL' }); }}>Entrar como profesional</Button></ReferralCard></ScrollView>;
  if (id || clientId) return <ScrollView style={{ backgroundColor: theme.bg }} contentContainerStyle={[styles.page, { maxWidth: 1400, padding: 20 }]} keyboardShouldPersistTaps="handled">
    {guestSession && token ? <Button variant="ghost" onPress={() => { setGuestSession(''); setChallenge(''); setCode(''); }}>Verificar de nuevo mi correo</Button> : null}
    {professional ? <ReferralClinicalAccess>{clinicalToken => id ? <ReferralDetailView id={id} access={{ clinicalToken }} onBack={back} /> : <ReferralComposer onOpenDirectory={openDirectory} clientId={clientId!} agreementVersionId={route.params?.agreementVersionId} access={{ clinicalToken }} onSaved={nextId => navigation.setParams({ id: nextId, clientId: undefined })} onCancel={back} />}</ReferralClinicalAccess>
      : id ? <ReferralDetailView id={id} access={{ guestSession: guestSession || undefined }} onBack={back} /> : <ReferralText error>Esta acción solo está disponible para profesionales.</ReferralText>}
  </ScrollView>;
  const stateControl = <View style={{gap:7}}><Text style={[controlStyles.label, { color: theme.textSecondary, fontFamily: theme.fontSansMedium }]}>Estado</Text><SimpleDropdown<service.ReferralStatus | 'ALL'> compact presentation="portal" accessibilityLabel="Filtrar por estado" options={[{ value: 'ALL', label: 'Todos los estados' }, ...(Object.keys(referralStatusLabels) as service.ReferralStatus[]).filter(s => professional || s !== 'DRAFT').map(value => ({ value, label: value === 'PENDING_PATIENT' ? professional ? 'Pendiente del paciente' : 'Pendiente de mí' : referralStatusLabels[value] }))]} value={status ?? 'ALL'} highlightSelection={!!status} maxHeight={360} onSelect={value => { setStatus(value === 'ALL' ? undefined : value); setPage(0); }} /></View>;
  const partnerControl=<View style={{gap:7}}><Text style={[controlStyles.label,{color:theme.textSecondary,fontFamily:theme.fontSansMedium}]}>Colaborador</Text>
    <SimpleDropdown compact presentation="portal" accessibilityLabel="Filtrar por colaborador" value={partnerId} options={[{value:'',label:'Todos los colaboradores'},...partners.map(p=>({value:p.id,label:p.name}))]} onSelect={v=>{setPartnerId(v);setPage(0);}}/></View>;
  const monthControl = <WorkflowDate label="Mes de la derivación" granularity="month" value={month} onChangeText={value => {setMonth(value);setPage(0);}} />;
  const summary = professional && overview ? <View style={[styles.row, {alignItems:'stretch'}]}>
      <WorkflowMetric icon="people-outline" value={direction==='RECEIVED'?overview.received:direction==='SENT'?overview.sent:overview.total} label={direction==='RECEIVED'?'Derivaciones recibidas':direction==='SENT'?'Derivaciones enviadas':'Derivaciones totales'} />
      <WorkflowMetric icon="pulse-outline" value={overview.active} label="Activas" />
      <WorkflowMetric icon="checkmark-circle-outline" value={overview.finished} label="Finalizadas" />
      <WorkflowMetric icon="time-outline" value={overview.pending} label="Pendientes" />
      <WorkflowMetric icon="wallet-outline" value={direction==='RECEIVED' ? overview.receivedIncomeCents == null ? '—' : money(overview.receivedIncomeCents) : money(overview.commissionCents)} label={direction==='RECEIVED'?'Ingresos por atención':'Comisiones generadas como origen'} />
    </View> : null;
  const openPreferences = () => void run(async () => { setMessage(''); setPreferences(await service.getReferralPreferences()); }, setPreferencesError);
  const openRequests = () => navigation.navigate('ProfessionalSessions');
  const hasFilters = !!(status || query || patientFilter || month || partnerId);
  return <ScrollView style={{ backgroundColor: theme.bg }} contentContainerStyle={[workflow.page, narrow && { gap: 12 }]} keyboardShouldPersistTaps="handled"><WorkflowHeader eyebrow="RED PROFESIONAL" title="Derivaciones" subtitle={professional ? "Gestiona las derivaciones de pacientes, su seguimiento y la actividad asociada." : "Revisa las propuestas de tus profesionales y decide con quién quieres continuar."} />
    {!narrow && summary}
    <View style={listStyles.toolbar}>
      {professional ? <WorkflowTabs value={direction} options={[{value:'ALL',label:overview?'Todas ('+overview.total+')':'Todas',accessibilityLabel:'Todas'},{value:'SENT',label:overview?'Enviadas ('+overview.sent+')':'Enviadas',accessibilityLabel:'Enviadas'},{value:'RECEIVED',label:overview?'Recibidas ('+overview.received+')':'Recibidas',accessibilityLabel:'Recibidas'}]} onSelect={value=>{setPage(0);setDirection(value);}} /> : null}
      {professional && <View style={[listStyles.actions, narrow && {gap:8}]}>
        {directoryOnly ? <Button size="small" onPress={openDirectory}>Explorar el Directorio</Button> : <Button accessibilityLabel="Nueva derivación" disabled={busy || directoryOnly === undefined} size="small" style={controlStyles.action} icon={!narrow && <Ionicons name="add-outline" size={18} color={theme.actionPrimaryText} />} onPress={() => {navigation.setParams({agreementVersionId:undefined});setChoosingPatient(true);}}>Nueva derivación</Button>}
        {narrow ? <>
          {summary && <WorkflowSummary title="Resumen de derivaciones">{summary}</WorkflowSummary>}
          <ActionsMenu compact context="de derivaciones" items={[
            {label:'Recepción de casos', icon:'options-outline', disabled:busy, onPress:openPreferences},
            ...(direction === 'RECEIVED' ? [{label:'Solicitudes del Directorio', icon:'calendar-outline' as const, onPress:openRequests}] : []),
          ]} />
        </> : <>
          <Button size="small" variant="outline" disabled={busy} onPress={openPreferences}>Recepción de casos</Button>
          {direction === 'RECEIVED' && <Button size="small" variant="outline" onPress={openRequests}>Solicitudes del Directorio</Button>}
        </>}
      </View>}
    </View>
    <View onLayout={event => setFilterWidth(event.nativeEvent.layout.width)} style={[workflow.filterbar,{paddingVertical:6,borderTopWidth:1,borderColor:theme.borderLight}]}>
      {!narrow && professional && <View style={workflow.filterItem}>{partnerControl}</View>}
      {(!narrow || !professional) && <View style={workflow.filterItem}>{stateControl}</View>}
      {!narrow && professional && <View style={workflow.filterItem}>{monthControl}</View>}
      <WorkflowSearch label={professional ? 'Buscar por paciente, profesional o referencia' : 'Buscar por profesional o referencia'}
        placeholder={professional ? 'Paciente, profesional o ref.' : 'Profesional o referencia'}
        value={search} maxLength={80} onChange={setSearch} onSubmit={() => {setPage(0);setQuery(search.trim());}}/>
      {professional && <Button size="small" variant="outline" style={{alignSelf:'flex-end'}} accessibilityState={{expanded:moreFilters}}
        onPress={() => setMoreFilters(!moreFilters)}>{narrow ? 'Filtros' : 'Filtrar por paciente'}</Button>}
    </View>
    {professional && moreFilters ? <ReferralCard style={{zIndex:patientPicker ? 2 : 0,padding:14}}><View style={workflow.filterbar}>
      {narrow && <><View style={workflow.filterItem}>{partnerControl}</View><View style={workflow.filterItem}>{stateControl}</View><View style={workflow.filterItem}>{monthControl}</View></>}
      <View style={{flexGrow:1,flexBasis:210,minWidth:0,zIndex:patientPicker ? 1 : 0}}><ManagedSessionPatientSelector remote clients={[]} selectedClient={patientFilter} selectedClientId={patientFilter?.id ?? ''} open={patientPicker} onOpenChange={setPatientPicker} onSelectClient={setPatientFilter} onSelect={()=>setPage(0)} placeholderSubtitle="Filtrar por un paciente de mi consulta" /></View>
    </View></ReferralCard> : null}
      {hasFilters ? <Button size="small" variant="ghost" style={controlStyles.action} onPress={() => { setStatus(undefined); setSearch(''); setQuery(''); setPatientFilter(null); setMonth('');setPartnerId(''); setPage(0); }}>Limpiar filtros</Button> : null}

    {professional ? <>
      {preferences ? <ReferralPreferencesForm initial={preferences} busy={busy} error={preferencesError}
        onCancel={() => {setPreferences(null); setPreferencesError('');}}
        onSave={value => void run(async () => {
          await service.saveReferralPreferences(value);
          setPreferences(null);
          setMessage('Preferencias guardadas.');
        }, setPreferencesError)} /> : preferencesError ? <ReferralText error>{preferencesError}</ReferralText> : null}
      {choosingPatient && directoryOnly === false && <ReferralPatientSelector
        onClose={() => setChoosingPatient(false)}
        onCreate={() => {
          setChoosingPatient(false);
          navigation.navigate('ProfessionalClients', { openCreatePatient: true, returnToReferral: true, agreementVersionId: route.params?.agreementVersionId });
        }}
        onSelect={patientId => navigation.setParams({ clientId: patientId })} />}
    </> : null}
    {loading ? <ActivityIndicator accessibilityLabel="Cargando derivaciones" /> : !items.length && !error ? <WorkflowColumns><WorkflowEmpty icon="swap-horizontal-outline" title="No hay propuestas en esta vista" description={status ? "No hay propuestas con este estado. Puedes quitar el filtro para consultar el resto." : professional ? "Las propuestas aparecerán aquí para que puedas seguir su evolución, desde el borrador hasta la aceptación." : "Cuando un profesional te proponga una derivación, podrás revisarla y decidir aquí."} action={status ? <Button variant="outline" onPress={() => { setStatus(undefined); setPage(0); }}>Ver todos los estados</Button> : undefined} /><ReferralCard><WorkflowHeading icon="shield-checkmark-outline" title="Cada paso, con tu paciente" /><WorkflowHeading number="01" title="El profesional propone" subtitle="Prepara el motivo y las opciones de atención." /><WorkflowHeading number="02" title="El paciente elige" subtitle="Decide qué profesional recibe la información y autoriza el intercambio." /><WorkflowHeading number="03" title="El receptor valora" subtitle="Confirma su encaje y disponibilidad antes de aceptar el caso." /></ReferralCard></WorkflowColumns> : !error ? <ReferralInbox received={direction==='RECEIVED'} items={items} professional={professional} onOpen={id=>navigation.setParams({id})} onBilling={id=>navigation.navigate('ProfessionalBilling',{referralId:id})} /> : null}
    {error ? <ReferralLoadError message={error} loading={loading} onRetry={() => void load()} /> : null}{message ? <ReferralText>{message}</ReferralText> : null}
    {!error && (items.length > 0 || page > 0) ? <ReferralPagination total={total} page={page} hasMore={more} loading={loading} onChange={setPage} /> : null}
    {professional ? <NetworkStatistics /> : null}
  </ScrollView>;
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
function ReferralInbox({items,professional,received,onOpen,onBilling}:{received:boolean;items:service.ReferralListItem[];professional:boolean;onOpen:(id:string)=>void;onBilling:(id:string)=>void}) {
  const {theme}=useTheme(),[wide,setWide]=useState(false);
  const headers=professional && received ? ['Paciente','Profesional que deriva','Fecha de derivación','Estado','Sesiones','Importe repartido','Tu importe (atención)'] : professional?['Paciente','Colaborador','Tipo de derivación','Fecha de derivación','Estado','Sesiones','Comisión generada']:['Propuesta','Profesionales','Tipo de derivación','Fecha de derivación','Estado'];
  const widths=[1.6,1.45,1.35,1.05,1.05,0.65,0.9];
  return <View onLayout={e=>setWide(e.nativeEvent.layout.width>=940)}><ReferralCard style={{padding:10,gap:0}}>
    {wide && <View style={[listStyles.line,{backgroundColor:theme.bgMuted,paddingVertical:10}]}>{headers.map((h,i)=><Text key={h} style={{flex:widths[i],minWidth:0,color:theme.textPrimary,fontFamily:theme.fontSansBold,fontSize:12}}>{h}</Text>)}<View style={{width:140}}/></View>}
    {items.map(item=>{
      const purpose=item.purpose==='TRANSFER'?'Continuidad asistencial':'Atención complementaria';
      const direction=item.reciprocal?'Derivación mutua':item.outgoing === true?'Yo derivo pacientes':item.outgoing === false?'Recibo pacientes':'Derivación';
      const peer=professional?item.partner?.name ?? (item.outgoing?'Pendiente de elección':item.origin.user.name):[item.origin.user.name,item.recipient?.user.name].filter(Boolean).join(' → ');
      const patient=<InboxPerson name={item.patientName|| (professional?'Paciente de la propuesta':purpose)} reference={item.id.slice(-8)}/>;
      const partner=<InboxPerson name={peer} avatar={item.partner?.avatar}/>;
      const kind=<View style={{gap:3}}><ReferralText>{professional?direction:purpose}</ReferralText>{professional&&<Text style={{color:theme.textSecondary,fontSize:12,fontFamily:theme.fontSans}}>{purpose}</Text>}</View>;
      const date=new Date(item.createdAt).toLocaleDateString('es-ES',{timeZone:'Europe/Madrid',day:'numeric',month:'short',year:'numeric'});
      const state=<WorkflowBadge label={(!professional&&item.status==='PENDING_PATIENT')?'Pendiente de tu decisión':referralStatusLabels[item.status]} tone={item.status==='ACCEPTED'?'success':item.status.startsWith('PENDING')?'pending':'neutral'}/>;
      const action=<View style={{flexDirection:'row',alignItems:'center',gap:4}}><Button size="small" style={{minWidth:94,paddingHorizontal:8,flexShrink:0}} variant="outline" onPress={()=>onOpen(item.id)}>Ver detalle</Button>
        {professional&&!!item.economics&&<ActionsMenu compact context={'de '+item.id.slice(-8)} items={[{label:'Ver reparto en Facturación',icon:'wallet-outline',onPress:()=>onBilling(item.id)}]}/>}</View>;
      const cells=professional && received ? [patient,partner,<ReferralText>{date}</ReferralText>,state] : [patient,partner,kind,<ReferralText>{date}</ReferralText>,state];
      const attending = item.economics?.recipientCents;
      if(professional && received) cells.push(<ReferralText>{item.economics?.sessions??"—"}</ReferralText>,<ReferralText>{attending!=null && item.economics?money(attending+item.economics.commissionCents):"—"}</ReferralText>,<ReferralText>{attending!=null?money(attending):"—"}</ReferralText>);
      if(professional && !received) cells.push(<ReferralText>{item.economics?.sessions??'—'}</ReferralText>,<ReferralText>{item.economics?money(item.economics.commissionCents):'—'}</ReferralText>);
      return <View key={item.id} style={{borderTopWidth:1,borderColor:theme.borderLight}}>
        {wide?<View style={[listStyles.line,{paddingVertical:10}]}>{cells.map((cell,i)=><View key={headers[i]} style={{flex:widths[i],minWidth:0}}>{cell}</View>)}<View style={{width:140}}>{action}</View></View>:
        <View style={{gap:9,padding:12}}><View style={workflow.footer}><View style={{flex:1,minWidth:140}}>{patient}</View>{state}</View>
          {partner}<WorkflowHint>{professional?direction+' · ':''}{purpose} · {date}</WorkflowHint><View style={workflow.footer}>
          {professional&&item.economics&&<WorkflowHint>{item.economics.sessions} sesiones · {received ? (attending == null ? "—" : money(attending))+" por atención" : money(item.economics.commissionCents)+" de comisión"}</WorkflowHint>}{action}</View></View>}
        {item.expiresAt&&item.status.startsWith('PENDING')&&<WorkflowHint>Vence {dateTime(item.expiresAt)}</WorkflowHint>}
      </View>;
    })}</ReferralCard></View>;
}

const listStyles = StyleSheet.create({
  line:{flexDirection:'row',alignItems:'center',gap:12,paddingHorizontal:9},
  toolbar: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', gap: 16 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10, maxWidth: '100%' },
});
