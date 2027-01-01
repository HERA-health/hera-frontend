import { ParticipantName } from './ProfessionalIdentity';
import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { useTheme } from '../../contexts/ThemeContext';
import { downloadVersionPdf, uploadVersionPdf, type Collaboration, type CollaborationVersion } from '../../services/collaborationService';
import { openPrivateDocument } from '../../utils/openPrivateDocument';
import { formatMadridDateKey, getMadridDateKey } from '../../utils/madridTime';
import { dateTime, styles } from '../referrals/ReferralElements';
import { WorkflowButton as Button, WorkflowDisclosure, WorkflowHint, WorkflowHeading, workflow } from '../referrals/WorkflowUI';
import type { CollaborationRun } from './CollaborationAgreement';
import { fixedAmount, fixedLimit } from './agreementShare';

type Props = {
  collaboration: Collaboration;
  version: CollaborationVersion;
  busy: boolean;
  run: CollaborationRun;
  allowUpload: boolean;
};

const date = (value: string, lastDay = false) => formatMadridDateKey(
  getMadridDateKey(new Date(Date.parse(value) - (lastDay ? 1 : 0))),
  { day: 'numeric', month: 'short', year: 'numeric' },
);
const modes = { VIDEO_CALL: 'online', IN_PERSON: 'presencial', PHONE_CALL: 'telefónica' };
const percent = (bps: number) => String(bps / 100).replace('.', ',') + ' %';

function Documents({ collaboration: c, version: v, busy, run, allowUpload }: Props) {
  const { theme } = useTheme();
  const [selected, select] = useState<DocumentPicker.DocumentPickerAsset | null>(null);
  const [error, setError] = useState('');
  const [working, setWorking] = useState(false);
  const partner = c.role === 'ORIGIN' ? c.recipient.name : c.origin.name;
  async function pick() {
    setWorking(true);
    setError('');
    try {
      const result = await DocumentPicker.getDocumentAsync({type:'application/pdf', copyToCacheDirectory:true, multiple:false, base64:false});
      if (result.canceled) return;
      const asset = result.assets[0];
      if ((asset.size ?? 0) > 10 * 1024 * 1024) return setError('El PDF debe ocupar como máximo 10 MB.');
      select(asset);
    } catch { setError('No se pudo abrir el selector de archivos. Inténtalo otra vez.'); }
    finally { setWorking(false); }
  }
  async function upload() {
    if (!selected) return;
    setError('');
    const saved = await run({action:'ATTACH_VERSION_DOCUMENT', versionId:v.id, name:selected.name, size:selected.size, modified:selected.lastModified},
      key => uploadVersionPdf(c.id, v.id, selected, key), setError);
    if (saved) select(null);
  }
  async function download(doc: CollaborationVersion['documents'][number]) {
    setError('');
    setWorking(true);
    try {
      await openPrivateDocument(await downloadVersionPdf(c.id, doc.id), doc.id, doc.fileName, 'application/pdf');
    } catch { setError('No se pudo descargar el PDF. Inténtalo otra vez.'); }
    finally { setWorking(false); }
  }
  const disabled = busy || working;
  if (!allowUpload && !v.documents.length) return null;
  return <View style={[s.section, { borderColor:theme.borderLight }]}>
    <View style={workflow.footer}>
      <View style={s.flex}>
        <Text style={{fontFamily:theme.fontSansBold, fontSize:17, color:theme.textPrimary}}>Documentación privada</Text>
        {!v.documents.length && <WorkflowHint>Sin documentos adjuntos. PDF opcional de hasta 10 MB.</WorkflowHint>}
      </View>
      {allowUpload && !selected && <Button variant="outline" size="small" disabled={disabled} onPress={pick}>Adjuntar PDF</Button>}
    </View>
    {v.documents.map(doc => <View key={doc.id} style={workflow.footer}>
      <View style={s.flex}>
        <Text style={{color:theme.textPrimary, fontFamily:theme.fontSansBold}}>{doc.fileName}</Text>
        <WorkflowHint><ParticipantName>{doc.uploadedBy === (c.role === 'ORIGIN' ? c.origin.id : c.recipient.id) ? 'Tú' : partner}</ParticipantName> · {dateTime(doc.readyAt)} · {Math.ceil(doc.sizeBytes/1024)} KB</WorkflowHint>
      </View>
      <Button size="small" variant="outline" glyph="download-outline" disabled={disabled} accessibilityLabel={'Descargar ' + doc.fileName} onPress={() => download(doc)}>Descargar</Button>
    </View>)}
    {allowUpload && selected && <View style={{gap:8}}>
      <Text style={{color:theme.textPrimary,fontFamily:theme.fontSansBold}}>{selected.name}</Text>
      <WorkflowHint>Se compartirá con <ParticipantName>{partner}</ParticipantName> en la versión {v.number}. No incluyas datos de pacientes. El PDF se conservará sin sustituir otros archivos y no cambiará los cálculos.</WorkflowHint>
      <View style={styles.row}>
        <Button size="small" disabled={disabled} onPress={upload}>Compartir PDF</Button>
        <Button size="small" variant="ghost" disabled={disabled} onPress={() => {select(null);setError('');}}>Cancelar</Button>
      </View>
    </View>}
    {!!error && <Text accessibilityRole="alert" style={{fontFamily:theme.fontSans, color:theme.error}}>{error}</Text>}
  </View>;
}

export function HistoricalConditions({version:v}:{version:CollaborationVersion}) {
  const { theme } = useTheme();
  const historic = v.historical;
  return historic && <WorkflowDisclosure title={'texto y condiciones originales de la versión ' + v.number}>
      <WorkflowHeading title="Archivo histórico" subtitle={historic.originName + ' y ' + historic.recipientName} />
      {[historic.object, historic.scope, historic.terminationClause, historic.additionalConditions, historic.contractText].map((line,i) =>
        line ? <Text selectable key={i} style={{ maxWidth:720, color:theme.textSecondary, fontFamily:theme.fontSans, fontSize:15, lineHeight:23 }}>{line}</Text> : null)}
    </WorkflowDisclosure>;
}

export function VersionDetails(props: Props) {
  const { theme } = useTheme();
  const { version:v, collaboration:c } = props;
  const [example, showExample] = useState(false);
  const proposed = v.status !== 'ACCEPTED';
  const both = proposed && v.proposalDirection === 'BOTH';
  const reverse = proposed && v.proposalDirection === 'RECEIVE';
  const partner = c.role === 'ORIGIN' ? c.recipient.name : c.origin.name;
  const refer = (c.role === 'ORIGIN') !== reverse;
  const fixed = v.fixedFeeCents;
  const share = v.originShareBps;
  const amount = (who:string, role:string, value:string, end=false) => <View style={{flex:1,minWidth:0,gap:3}}>
    <Text style={{fontFamily:theme.fontSansBold,fontSize:fixed == null ? 32 : 21,color:theme.textPrimary,textAlign:end?'right':'left'}}>{value}</Text>
    <Text style={{fontFamily:theme.fontSans,fontSize:16,lineHeight:22,color:theme.textSecondary,textAlign:end?'right':'left'}}>
      {both ? <ParticipantName>{who + ' ' + role}</ParticipantName> : <><ParticipantName>{who}</ParticipantName> {role}</>}
    </Text>
  </View>;
  const originExample = fixed != null ? Math.max(0,6000-fixed) : share!=null ? Math.round(6000 * share / 10000) : null;
  const byAttendance = v.accrualPolicy === 'ATTENDANCE_V2';
  const rows = [
    ['Cobro al paciente', v.collector === 'ORIGIN' ? 'Quien deriva' : 'Quien atiende'],
    ['Emisión de la factura', v.issuer === 'ORIGIN' ? 'Quien deriva' : 'Quien atiende'],
    ...(v.patientRateCents ? [['Tarifa de la colaboración',fixedAmount(v.patientRateCents)]] : []),
    ['Cálculo', byAttendance ? 'Por sesión atendida' : 'Sobre la base cobrada'],
    ['Liquidación', v.settlementMode === 'SESSION' ? 'Por sesión' : 'Mensual'],
    ['Modalidades', v.sessionTypes.map(type => modes[type]).join(', ').replace(/, ([^,]+)$/, ' y $1').replace(/^./, c => c.toUpperCase())],
    ['Vigencia', v.validUntil ? date(v.validFrom) + ' – ' + date(v.validUntil,true)
      : 'Desde ' + date(v.validFrom) + (v.renewalMonths ? ' · Renovación cada ' + v.renewalMonths + ' meses' : ' · Sin fecha de fin')],
  ];
  return <>
    {share==null || (v.showSplit === false && c.role !== 'ORIGIN') ? <WorkflowHint>Consulta tu remuneración en el detalle de cada sesión.</WorkflowHint> : <View style={{gap:12}}>
      <View style={s.split}>
        {amount(both ? 'Quien' : refer ? 'Tú' : partner, !both && refer ? 'derivas' : 'deriva', fixed == null ? percent(share) : 'Resto disponible')}
        {amount(both ? 'Quien' : refer ? partner : 'Tú', !both && !refer ? 'atiendes' : 'atiende', fixed == null ? percent(10000-share) : 'Hasta ' + fixedAmount(fixed), true)}
      </View>
      {fixed == null ? <View accessible={false} style={[s.bar,{backgroundColor:theme.secondaryLight}]}>
        <View style={{width: `${share/100}%`,backgroundColor:theme.textPrimary}}/>
      </View> : <WorkflowHint>{fixedLimit}</WorkflowHint>}
      {both && <WorkflowHint>Ambos podéis derivar. Cada sentido tiene sus propios permisos, cobros y liquidaciones. Si hay condiciones privadas, configura tu sentido antes de derivar.</WorkflowHint>}
      <Button variant="secondary" size="small" glyph={example ? "chevron-up" : "calculator-outline"} accessibilityState={{expanded:example}} onPress={() => showExample(!example)}>
        {example ? 'Ocultar cálculo' : 'Cómo se calcula el reparto'}
      </Button>
      {example && originExample!=null && <View style={{gap:6,padding:14,borderRadius:12,backgroundColor:theme.bgMuted}}>
        <WorkflowHint>{byAttendance ? 'Se toma el importe de la sesión atendida tras descuentos y antes de impuestos.' : 'Se tiene en cuenta solo la base cobrada de las sesiones elegibles.'}</WorkflowHint>
        <Text style={{fontFamily:theme.fontSansBold,fontSize:15,color:theme.textPrimary}}>De 60 € disponibles, {fixedAmount(originExample)} corresponden a quien deriva y {fixedAmount(6000-originExample)} a quien atiende.</Text>
      </View>}
    </View>}
    <View style={[s.section,{borderColor:theme.borderLight}]}>
      {rows.map(([key,value]) => <View key={key} style={s.row}>
        <Text style={{color:theme.textSecondary,fontFamily:theme.fontSans,fontSize:15,flexBasis:98,flexGrow:1}}>{key}</Text>
        <Text style={{color:theme.textPrimary,fontFamily:theme.fontSansSemiBold,fontSize:15,flexBasis:150,flexGrow:3}}>{value}</Text>
      </View>)}
    </View>
    {!proposed && <Documents {...props}/>}
    {v.responseReason && <WorkflowHint>Motivo del rechazo · {v.responseReason}</WorkflowHint>}
  </>;
}

const s = StyleSheet.create({
  flex:{flexGrow:1,flexShrink:1,flexBasis:185,minWidth:0,gap:4},
  split:{flexDirection:'row',justifyContent:'space-between',gap:12},
  bar:{flexDirection:'row',height:10,borderRadius:5,overflow:'hidden'},
  section:{borderTopWidth:1,paddingTop:16,gap:12},
  row:{flexDirection:'row',flexWrap:'wrap',columnGap:12,rowGap:3},
});
