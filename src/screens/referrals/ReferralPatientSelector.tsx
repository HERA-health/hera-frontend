import React from 'react';
import { ManagedSessionPatientSelector } from '../../components/professional/ManagedSessionPatientSelector';
import { DetailDialog } from '../../components/professional/patient-detail/PatientDetailPrimitives';
import { WorkflowButton, WorkflowHint } from './WorkflowUI';

export function ReferralPatientSelector({ onSelect, onClose, onCreate }: {
  onSelect: (clientId: string) => void;
  onClose: () => void;
  onCreate?: () => void;
}) {
  return <DetailDialog visible title="Elige a tu paciente" maxWidth={560} onClose={onClose}
    footer={onCreate && <WorkflowButton variant="outline" onPress={onCreate}>Dar de alta a un paciente</WorkflowButton>}>
    <WorkflowHint>Puedes elegir a un paciente de tu cartera o del Directorio HERA.</WorkflowHint>
    <ManagedSessionPatientSelector remote forReferral inlineSearch open clients={[]} selectedClient={null}
      selectedClientId="" onOpenChange={onClose} onSelect={onSelect} />
  </DetailDialog>;
}
