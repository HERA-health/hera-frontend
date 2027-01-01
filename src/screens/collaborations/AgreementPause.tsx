import React, { useState } from 'react';
import { View } from 'react-native';
import { DetailDialog } from '../../components/professional/patient-detail/PatientDetailPrimitives';
import { previewPause, type PauseCase, type PauseDecision, decideCollaboration } from '../../services/collaborationService';
import { ReferralField as Field, ReferralText as Text } from '../referrals/ReferralElements';
import { WorkflowButton as Button, WorkflowHint } from '../referrals/WorkflowUI';
import type { CollaborationRun } from './CollaborationAgreement';

type Agreement = { id: string; revision: number; outgoing: boolean };
type Props = { partner: string; busy: boolean; run: CollaborationRun };

export function SuspendAgreementDialog({ agreements, partner, busy, run, onClose, onPaused }: Props & {
  agreements: Agreement[];
  onPaused?:(id:string)=>void;
  onClose: () => void;
}) {
  // Keep the choice and revision shown on opening, even if a background refresh changes the list.
  const [choices] = useState(agreements);
  const [selected, setSelected] = useState(choices.length === 1 ? choices[0] : undefined);
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [patients,setPatients]=useState<PauseCase[]|null>(null);
  const [decisions,setDecisions]=useState<Record<string,PauseDecision>>({});
  const [retry,setRetry]=useState(0);
  React.useEffect(()=>{
    let live=true;
    setPatients(null);setDecisions({});setError('');
    if(selected) void previewPause(selected.id).then(rows=>{if(live)setPatients(rows);}).catch(()=>{if(live)setError('No se pudieron comprobar las citas. Actualiza la lista.');});
    return ()=>{live=false;};
  },[selected,retry]);
  const actions=[['KEEP','Mantener con '+partner],['REASSIGN','Reasignar'],['RETURN','Recuperar'],['FINISH','Finalizar']] as const;
  const complete=patients?.every(row=>decisions[row.referralId]);
  const direction = (item: Agreement) => item.outgoing ? 'Tú derivas a ' + partner : partner + ' te deriva pacientes';
  const submit = async () => {
    if (!selected || !reason.trim() || busy || !patients || !complete) return;
    const action = { action: 'SUSPEND' as const, revision: selected.revision, reason: reason.trim(), ...(patients.length ? {cases:patients.map(({referralId,revision})=>({referralId,revision,decision:decisions[referralId]}))}:{}) };
    setError('');
    if (await run({ ...action, id: selected.id }, key => decideCollaboration(selected.id, action, key), setError)) {
      onClose();
      if (patients.some(p=>decisions[p.referralId]!=='KEEP')) onPaused?.(selected.id);
    }
  };

  return <DetailDialog visible title="Pausar colaboración" busy={busy} maxWidth={560} onClose={onClose}>
    {choices.length === 1 ? <Text>{direction(choices[0])}</Text> : <>
      <Text>Elige qué colaboración quieres pausar.</Text>
      <View style={{ gap: 8 }}>
        {choices.map(item => <Button key={item.id} variant={selected?.id === item.id ? 'primary' : 'outline'}
          accessibilityRole="radio" accessibilityState={{ checked: selected?.id === item.id }}
          disabled={busy} fullWidth onPress={() => setSelected(item)}>{direction(item)}</Button>)}
      </View>
    </>}
    <WorkflowHint>Se bloquearán las nuevas derivaciones y citas. Se conservan las sesiones realizadas y los pagos pendientes. Quien deriva puede reactivar la colaboración.</WorkflowHint>
    {selected && !patients && !error && <WorkflowHint>Comprobando pacientes y citas…</WorkflowHint>}
    {!!patients?.length && <>
      <WorkflowHint>Aplica una opción a todos y ajusta cada caso. Al recuperar o finalizar se cancelan las próximas citas y se inicia la devolución. Para reasignar, envía después la propuesta desde la derivación. Las citas se conservan hasta que se acepte.</WorkflowHint>
      <View style={{flexDirection:'row',flexWrap:'wrap',gap:6}}>{actions.map(([key,title])=><Button key={key} size="small" variant="outline" disabled={busy} onPress={()=>setDecisions(Object.fromEntries(patients.map(p=>[p.referralId,key])))}>Todos · {title}</Button>)}</View>
      {patients.map(p=><View key={p.referralId} style={{gap:6}}>
        <Text title>{p.patientName || 'Caso '+p.referralId.slice(-8)}</Text>
        <WorkflowHint>{p.appointments===null?'Sin permiso para consultar la agenda':p.appointments.map(item=>new Date(item.date).toLocaleString('es-ES')).join(' · ') || 'Sin citas futuras'}</WorkflowHint>
        <View style={{flexDirection:'row',flexWrap:'wrap',gap:6}}>{actions.map(([key,title])=><Button key={key} size="small" disabled={busy} variant={decisions[p.referralId]===key?'primary':'outline'} onPress={()=>setDecisions(old=>({...old,[p.referralId]:key}))}>{title}</Button>)}</View>
      </View>)}
    </>}
    {error && <Button variant="outline" onPress={()=>setRetry(n=>n+1)}>Actualizar pacientes</Button>}
    <Field required label="Motivo de la pausa" placeholder="Ej. Agenda completa" value={reason} onChangeText={setReason} editable={!busy} maxLength={2000} />
    {error ? <Text error>{error}</Text> : null}
    <Button loading={busy} disabled={!selected || !complete || !reason.trim() || busy} onPress={() => void submit()}>Pausar colaboración</Button>
  </DetailDialog>;
}

export function ResumeAgreement({ id, revision, request, partner, busy, run, fullWidth }: Props & {
  fullWidth?: boolean;
  id: string;
  revision: number;
  request: 'SELF' | 'PARTNER' | null;
}) {
  const resume = () => {
    const action = { action: 'RESUME' as const, revision };
    return run({ ...action, id }, key => decideCollaboration(id, action, key));
  };
  return <Button size="small" fullWidth={fullWidth} variant={request === 'PARTNER' ? 'primary' : 'outline'} disabled={busy} onPress={() => void resume()}>
    Reactivar colaboración
  </Button>;
}
