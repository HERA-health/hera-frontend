import { ParticipantName } from './ProfessionalIdentity';
import React, { useState } from 'react';
import { View } from 'react-native';
import { PROFESSIONAL_TYPE_OPTIONS } from '../../constants/professionalTypes';
import type { AgreementDraft, InvitationContact } from '../../services/professionalNetworkService';
import type { CollaborationTerms } from '../../services/collaborationService';
import { ReferralCard as Card, ReferralField as Field } from '../referrals/ReferralElements';
import {
  WorkflowButton as Button,
  WorkflowHeading as Heading,
  WorkflowHeader,
  WorkflowColumns,
  WorkflowHint,
  WorkflowSelect,
  workflow,
} from '../referrals/WorkflowUI';
import { CollaborationTermsForm } from './CollaborationAgreement';
import { TermsStepBar, s } from './NetworkTermsEditor';

export function NetworkInvitationForm({
  busy,
  notice,
  onCancel,
  onInvite,
  onStepChange,
}: {
  onStepChange?: () => void;
  busy: boolean;
  notice: React.ReactNode;
  onCancel: () => void;
  onInvite: (contact: InvitationContact, version: CollaborationTerms) => Promise<void>;
}) {
  const [step, setStep] = useState(0);
  const [contact, setContact] = useState<InvitationContact>({
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    specialty: '',
  });
  const [terms, setTerms] = useState<AgreementDraft>();
  const validContact =
    !!contact.firstName.trim() &&
    !!contact.lastName.trim() &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact.email.trim());
  const name = [contact.firstName.trim(), contact.lastName.trim()].join(' ');
  const go = (next: 0 | 1 | 2) => {
    setStep(next);
    onStepChange?.();
  };
  const field = (key: 'firstName' | 'lastName' | 'email' | 'phone', label: string, placeholder: string) => (
    <View style={s.field}>
      <Field
        required={key !== 'phone'}
        label={label}
        placeholder={placeholder}
        value={contact[key]}
        autoCapitalize={key === 'email' ? 'none' : 'words'}
        autoCorrect={false}
        keyboardType={key === 'email' ? 'email-address' : key === 'phone' ? 'phone-pad' : 'default'}
        editable={!busy}
        maxLength={key === 'email' ? 254 : key === 'phone' ? 40 : key === 'lastName' ? 150 : 100}
        onChangeText={(value) => setContact((old) => ({ ...old, [key]: value }))}
      />
    </View>
  );
  return (
    <View style={{ gap: 14, width: '100%', alignSelf: 'center' }}>
      <WorkflowHeader title="Añadir colaborador" subtitle={step === 0
        ? 'Elige con quién quieres colaborar.'
        : step === 2 ? 'Comprueba el destinatario y el reparto antes de enviar la propuesta.'
        : <>Define las condiciones que propones a <ParticipantName>{name}</ParticipantName>.</>} />
      <TermsStepBar step={step} />
      {notice}
      {step === 0 ? (
        <>
          <WorkflowColumns primaryWeight={2.25}>
          <Card style={s.card}>
            <Heading icon="person-outline" title="Datos del colaborador" />
            <View style={s.row}>
              {field('firstName', 'Nombre', 'Nombre')}
              {field('lastName', 'Apellidos', 'Apellidos')}
            </View>
            <View style={s.row}>
              {field('email', 'Correo profesional', 'nombre@consulta.es')}
              {field('phone', 'Teléfono (opcional)', '+34')}
            </View>
            <WorkflowSelect
              label="Tipo de profesional (opcional)"
              value={contact.specialty}
              options={[
                { value: '', label: 'Selecciona el tipo de profesional' },
                ...PROFESSIONAL_TYPE_OPTIONS.map((o) => ({ value: o.label, label: o.label })),
              ]}
              onSelect={(specialty) => setContact((old) => ({ ...old, specialty }))}
            />
          </Card>
          <Card style={s.card}>
            <Heading icon="arrow-forward-circle-outline" title="Siguiente paso" />
            <WorkflowHint>Vosotros decidís quién deriva y cómo se reparte cada sesión.</WorkflowHint>
            <WorkflowHint>• Porcentaje por sesión, por ejemplo 40 % y 60 %.</WorkflowHint>
            <WorkflowHint>• Importe fijo para quien atiende, por ejemplo 40 €.</WorkflowHint>
          </Card>
          </WorkflowColumns>
          <View style={workflow.footer}>
            <Button variant="ghost" onPress={onCancel} disabled={busy}>Cancelar</Button>
            <Button onPress={() => go(1)} disabled={!validContact || busy}>Definir condiciones</Button>
          </View>
        </>
      ) : (
        <CollaborationTermsForm
          busy={busy}
          partnerName={name}
          partnerEmail={contact.email.trim()}
          savedTerms={terms}
          allowDirection
          reviewing={step === 2}
          onReview={review => go(review ? 2 : 1)}
          onCancel={draft => { setTerms(draft); go(0); }}
          onSubmit={version => onInvite({ ...contact, email: contact.email.trim() }, version)}
        />
      )}
    </View>
  );
}
