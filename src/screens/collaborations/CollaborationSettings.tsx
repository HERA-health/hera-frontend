import React, { useState } from 'react';
import { View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { z } from 'zod';
import { useAuth } from '../../contexts/AuthContext';
import type { AgreementDraft } from '../../services/professionalNetworkService';
import { ReferralCard, ReferralCheck, ReferralField } from '../referrals/ReferralElements';
import { WorkflowHeading, WorkflowHint, WorkflowButton, WorkflowSelect, workflow } from '../referrals/WorkflowUI';
import { draftIssue, s } from './NetworkTermsEditor';

const party = z.enum(['ORIGIN', 'RECIPIENT']);
const template = z.object({
  collector: party.optional(), issuer: party.optional(), showTotal: z.boolean().optional(),
  showSplit: z.boolean().optional(), showPeers: z.boolean().optional(), patientRate: z.string().max(12).optional(),
  share: z.string().max(12), model: z.enum(['FIXED','PERCENT']).optional(), fixedFee: z.string().max(12).optional(),
  online: z.boolean(), inPerson: z.boolean(), phone: z.boolean(), settlement: z.enum(['MONTHLY','SESSION']).optional(),
});

type Party = z.infer<typeof party>;
type Props = {d: AgreementDraft; change: (patch: Partial<AgreementDraft>) => void; disabled?: boolean; partner?: string};

export function CollaborationSettings({d, change, disabled, partner}: Props) {
  const {user} = useAuth();
  const [message,setMessage] = useState('');
  const key = user?.id && 'hera:collaboration:template:' + user.id;
  const own = d.collector === 'ORIGIN' && d.issuer === 'ORIGIN';
  const options: {value: Party; label: string}[] = [
    {value:'ORIGIN',label:'Quien deriva'}, {value:'RECIPIENT',label:'Quien atiende'},
  ];
  const choose = (field:'collector'|'issuer', value:Party) => {
    const next = {...d, [field]:value};
    change({[field]:value, ...(next.collector !== 'ORIGIN' || next.issuer !== 'ORIGIN'
      ? {showTotal:true, patientRate:''} : {})});
  };
  const useTemplate = async (save:boolean) => {
    if (!key) return;
    try {
      if (save) {
        const issue = draftIssue(d);
        if (issue) {setMessage(issue); return;}
        // Persist only reusable terms on this device. Dates and personal information stay out.
        await AsyncStorage.setItem(key,JSON.stringify(template.parse(d)));
        setMessage('Plantilla guardada en este dispositivo.');
      } else {
        const raw = await AsyncStorage.getItem(key);
        if (!raw) {setMessage('Todavía no has guardado ninguna plantilla en este dispositivo.');return;}
        const settings = template.parse(JSON.parse(raw));
        const next = {...d,patientRate:'',fixedFee:'',model:'PERCENT' as const,...settings};
        const issue = draftIssue(next);
        if (issue) {setMessage(issue);return;}
        change(next);
        setMessage('Plantilla aplicada. Revisa las condiciones y la vigencia.');
      }
    } catch {setMessage('No se pudo ' + (save ? 'guardar' : 'leer') + ' la plantilla. Vuelve a intentarlo.');}
  };
  return <ReferralCard style={s.card}>
    <WorkflowHeading icon="wallet-outline" title="Cobro y facturación" subtitle="Se aplica a todos los pacientes de esta colaboración."/>
    <View style={s.row}>
      <View style={s.field}><WorkflowSelect label="Quién cobra al paciente" disabled={disabled}
        options={options} value={d.collector ?? 'RECIPIENT'} onSelect={value=>choose('collector',value)}/></View>
      <View style={s.field}><WorkflowSelect label="Quién emite la factura" disabled={disabled}
        options={options} value={d.issuer ?? 'RECIPIENT'} onSelect={value=>choose('issuer',value)}/></View>
    </View>
    {own && <ReferralField label="Tarifa propia por sesión en € (opcional)" value={d.patientRate ?? ''}
      onChangeText={patientRate=>change({patientRate})} placeholder="Usar el precio habitual" maxLength={12}
      keyboardType="decimal-pad" editable={!disabled}/>}
    <WorkflowHeading icon="lock-closed-outline" title="Permisos del colaborador" />
    <WorkflowHint>Quien atiende gestiona sus citas y su propio expediente. Solo recibe los pacientes derivados y los datos clínicos que autorices en cada envío. Quien deriva consulta las citas compartidas con autorización.</WorkflowHint>
    <ReferralCheck checked={!own || d.showTotal !== false} disabled={disabled || !own}
      onChange={showTotal=>change({showTotal})} label="Quien atiende puede ver el precio completo"/>
    {!own && <WorkflowHint>El precio debe estar visible para quien cobra o emite la factura.</WorkflowHint>}
    <ReferralCheck checked={d.showSplit !== false} disabled={disabled} onChange={showSplit=>change({showSplit})}
      label="Mostrar el porcentaje y la parte de quien deriva"/>
    {own && d.showTotal === false && d.showSplit !== false && <WorkflowHint>Con su porcentaje y su remuneración se puede deducir el precio de la sesión.</WorkflowHint>}
    <ReferralCheck checked={!!d.showPeers} disabled={disabled} onChange={showPeers=>change({showPeers})}
      label="Permitir consultar los perfiles de otros colaboradores"/>
    <WorkflowHint>Los pacientes que {d.direction === 'RECEIVE' ? 'ya atendías' : (partner || 'el colaborador') + ' ya atendía'} quedan fuera del reparto.</WorkflowHint>
    {key && <WorkflowHint>La plantilla solo se guarda en tu cuenta en este dispositivo.</WorkflowHint>}
    {key && <View style={workflow.footer}>
      <WorkflowButton size="small" disabled={disabled} variant="outline" onPress={()=>void useTemplate(false)}>Aplicar plantilla</WorkflowButton>
      <WorkflowButton size="small" disabled={disabled} variant="ghost" onPress={()=>void useTemplate(true)}>Guardar como plantilla</WorkflowButton>
    </View>}
    {!!message && <WorkflowHint>{message}</WorkflowHint>}
  </ReferralCard>;
}
