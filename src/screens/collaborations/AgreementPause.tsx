import React, { useState } from 'react';
import { View } from 'react-native';
import { DetailDialog } from '../../components/professional/patient-detail/PatientDetailPrimitives';
import { decideCollaboration } from '../../services/collaborationService';
import { ReferralField as Field, ReferralText as Text } from '../referrals/ReferralElements';
import { WorkflowButton as Button, WorkflowHint } from '../referrals/WorkflowUI';
import type { CollaborationRun } from './CollaborationAgreement';

type Agreement = { id: string; revision: number; outgoing: boolean };
type Props = { partner: string; busy: boolean; run: CollaborationRun };

export function SuspendAgreementDialog({ agreements, partner, busy, run, onClose }: Props & {
  agreements: Agreement[];
  onClose: () => void;
}) {
  // Keep the choice and revision shown on opening, even if a background refresh changes the list.
  const [choices] = useState(agreements);
  const [selected, setSelected] = useState(choices.length === 1 ? choices[0] : undefined);
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const direction = (item: Agreement) => item.outgoing ? 'Tú derivas a ' + partner : partner + ' te deriva pacientes';
  const submit = async () => {
    if (!selected || !reason.trim() || busy) return;
    const action = { action: 'SUSPEND' as const, revision: selected.revision, reason: reason.trim() };
    setError('');
    if (await run({ ...action, id: selected.id }, key => decideCollaboration(selected.id, action, key), setError)) onClose();
  };

  return <DetailDialog visible title="Suspender acuerdo" busy={busy} maxWidth={560} onClose={onClose}>
    {choices.length === 1 ? <Text>{direction(choices[0])}</Text> : <>
      <Text>Elige qué acuerdo quieres suspender.</Text>
      <View style={{ gap: 8 }}>
        {choices.map(item => <Button key={item.id} variant={selected?.id === item.id ? 'primary' : 'outline'}
          accessibilityRole="radio" accessibilityState={{ checked: selected?.id === item.id }}
          disabled={busy} fullWidth onPress={() => setSelected(item)}>{direction(item)}</Button>)}
      </View>
    </>}
    <WorkflowHint>Se pausarán las nuevas derivaciones de este acuerdo. Los pacientes actuales mantienen sus condiciones y los cobros pendientes se conservan. Ambos debéis confirmar la reactivación.</WorkflowHint>
    <Field required label="Motivo de suspensión" placeholder="Ej. Agenda completa" value={reason} onChangeText={setReason} editable={!busy} maxLength={2000} />
    {error ? <Text error>{error}</Text> : null}
    <Button loading={busy} disabled={!selected || !reason.trim() || busy} onPress={() => void submit()}>Suspender nuevas derivaciones</Button>
  </DetailDialog>;
}

export function ResumeAgreement({ id, revision, request, partner, busy, run, fullWidth }: Props & {
  fullWidth?: boolean;
  id: string;
  revision: number;
  request: 'SELF' | 'PARTNER' | null;
}) {
  if (request === 'SELF') return <WorkflowHint>Reactivación solicitada. Pendiente de la respuesta de {partner}.</WorkflowHint>;
  const resume = () => {
    const action = { action: 'RESUME' as const, revision };
    return run({ ...action, id }, key => decideCollaboration(id, action, key));
  };
  return <Button size="small" fullWidth={fullWidth} variant={request === 'PARTNER' ? 'primary' : 'outline'} disabled={busy} onPress={() => void resume()}>
    {request === 'PARTNER' ? 'Confirmar reactivación' : 'Solicitar reactivación'}
  </Button>;
}
