import React, { useState } from 'react';
import { View } from 'react-native';
import { useTheme } from '../../contexts/ThemeContext';
import { PROFESSIONAL_TYPE_OPTIONS } from '../../constants/professionalTypes';
import type { AgreementDraft, InvitationContact } from '../../services/professionalNetworkService';
import {
  ReferralCard as Card,
  ReferralField as Field,
  ReferralText as Text,
} from '../referrals/ReferralElements';
import {
  WorkflowButton as Button,
  WorkflowColumns,
  WorkflowHeading as Heading,
  WorkflowHeader,
  WorkflowHint,
  WorkflowSelect,
  workflow,
} from '../referrals/WorkflowUI';
import {
  emptyTerms,
  TermsRole,
  TermsSplit,
  TermsValidity,
  TermsModalities,
  TermsExtra,
  TermsSummary,
  TermsStepBar,
  draftIssue,
  s,
} from './NetworkTermsEditor';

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
  onInvite: (contact: InvitationContact, draft?: AgreementDraft) => void;
}) {
  const { theme } = useTheme();
  const [step, setStep] = useState(0);
  const [contact, setContact] = useState<InvitationContact>({
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    specialty: '',
  });
  const [d, setDraft] = useState(emptyTerms);
  const [withTerms, setWithTerms] = useState(true);
  const [error, setError] = useState('');
  const [wide, setWide] = useState(false);
  const controls = {
    d,
    disabled: busy,
    change: (patch: Partial<AgreementDraft>) => {
      setDraft((previous) => ({ ...previous, ...patch }));
      setError('');
    },
  };
  const validContact =
    !!contact.firstName.trim() &&
    !!contact.lastName.trim() &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact.email.trim());
  const name = [contact.firstName, contact.lastName].filter(Boolean).join(' ');
  const go = (next: number) => {
    setError('');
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
        keyboardType={key === 'email' ? 'email-address' : key === 'phone' ? 'phone-pad' : 'default'}
        editable={!busy}
        maxLength={key === 'email' ? 254 : key === 'phone' ? 40 : key === 'lastName' ? 150 : 100}
        onChangeText={(value) => setContact((old) => ({ ...old, [key]: value }))}
      />
    </View>
  );
  return (
    <View style={{ gap: 14 }} onLayout={(e) => setWide(e.nativeEvent.layout.width >= 1030)}>
      <Button size="small" variant="ghost" onPress={onCancel} disabled={busy}>
        ‹ Colaboradores
      </Button>
      <WorkflowHeader
        title="Invitar a un colaborador"
        subtitle="Incorpora a un profesional a tu red y prepara las condiciones de colaboración."
      />
      <TermsStepBar step={step} />
      {notice}
      <WorkflowColumns primaryWeight={2.75}>
        <View style={{ gap: 12 }}>
          {step === 0 && (
            <>
              <View style={{ gap: 12, flexDirection: wide ? 'row' : 'column' }}>
                <Card style={[s.card, wide && { flex: 1 }]}>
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
                  <WorkflowHint>
                    Recibirá un enlace por correo para completar su perfil profesional en HERA.
                  </WorkflowHint>
                </Card>
                <Card style={[s.card, wide && { flex: 1 }]}>
                  <Heading icon="people-outline" title="Colaboración y acuerdo" />
                  <TermsRole {...controls} />
                  <TermsSplit {...controls} />
                  <WorkflowHint>
                    Ambas partes suman el 100 % del importe de cada sesión elegible.
                  </WorkflowHint>
                </Card>
              </View>
              <Card style={s.card}>
                <Heading icon="layers-outline" title="Modalidades, vigencia y condiciones" />
                <View style={s.row}>
                  <View style={s.field}>
                    <Text>Modalidades de atención</Text>
                    <TermsModalities {...controls} />
                  </View>
                  <View style={{ flexGrow: 1.55, flexBasis: 255, gap: 8 }}>
                    <Text>Vigencia del acuerdo</Text>
                    <TermsValidity {...controls} />
                  </View>
                </View>
                <TermsExtra {...controls} />
              </Card>
            </>
          )}
          {step === 1 && (
            <>
              <Card style={s.card}>
                <Heading icon="people-outline" title="Tipo de colaboración" />
                <TermsRole {...controls} />
              </Card>
              <Card style={s.card}>
                <Heading icon="swap-horizontal-outline" title="Condiciones económicas" />
                <TermsSplit {...controls} />
                <View style={s.row}>
                  <View style={s.field}>
                    <Text>Base de cálculo</Text>
                    <WorkflowHint>Importe de la sesión, tras descuentos y antes de impuestos.</WorkflowHint>
                  </View>
                  <View style={s.field}>
                    <WorkflowSelect
                      label="Periodicidad de liquidación"
                      value={d.settlement ?? 'MONTHLY'}
                      options={[
                        { value: 'MONTHLY', label: 'Mensual' },
                        { value: 'SESSION', label: 'Por sesión' },
                      ]}
                      onSelect={(settlement) => controls.change({ settlement })}
                    />
                  </View>
                </View>
              </Card>
              <Card style={s.card}>
                <Heading icon="calendar-outline" title="Vigencia del acuerdo" />
                <TermsValidity {...controls} />
                <TermsExtra {...controls} />
              </Card>
            </>
          )}
          {step === 2 && (
            <Card style={s.card}>
              <Heading icon="mail-open-outline" title="Revisa la invitación antes de enviarla" />
              <Text title>{name}</Text>
              <Text>{contact.email}</Text>
              {!!contact.phone && <Text>{contact.phone}</Text>}
              {!!contact.specialty && <Text>{contact.specialty}</Text>}
              <WorkflowHint>
                {withTerms
                  ? 'La invitación incluye las condiciones que has preparado. Al completar la incorporación podréis formalizar el acuerdo.'
                  : 'Enviarás una invitación a tu red. Podréis definir las condiciones después de la incorporación.'}
              </WorkflowHint>
              <Button size="small" variant="outline" onPress={() => go(0)}>
                Editar datos
              </Button>
              {withTerms && (
                <Button size="small" variant="outline" onPress={() => go(1)}>
                  Editar condiciones
                </Button>
              )}
            </Card>
          )}
        </View>
        <View style={{ gap: 12 }}>
          {(step !== 2 || withTerms) && (
            <TermsSummary brief={step === 0} d={d} name={name} email={contact.email} />
          )}
          <Card style={[s.card, { backgroundColor: theme.successLight }]}>
            <Heading icon="help-circle-outline" title="¿Qué sucede después?" />
            {[
              'Enviaremos un enlace al correo profesional.',
              'El colaborador accederá y completará su perfil.',
              'Ambos revisaréis y aceptaréis el acuerdo.',
              'Con el acuerdo vigente podrás proponer derivaciones.',
            ].map((line, i) => (
              <WorkflowHint key={line}>
                {i + 1}. {line}
              </WorkflowHint>
            ))}
          </Card>
        </View>
      </WorkflowColumns>
      {error && <Text error>{error}</Text>}
      <View style={workflow.footer}>
        <Button
          variant="ghost"
          disabled={busy}
          onPress={step === 0 ? onCancel : () => go(step === 2 && !withTerms ? 0 : step - 1)}
        >
          {step === 0 ? 'Cancelar' : 'Volver'}
        </Button>
        <View style={s.row}>
          {step === 0 && (
            <Button
              variant="outline"
              disabled={!validContact || busy}
              onPress={() => {
                setWithTerms(false);
                go(2);
              }}
            >
              Invitar sin acuerdo
            </Button>
          )}
          <Button
            loading={busy}
            disabled={!validContact || busy}
            onPress={() => {
              if (step === 2) {
                onInvite(contact, withTerms ? d : undefined);
                return;
              }
              if (step === 1) {
                const issue = draftIssue(d);
                if (issue) {
                  setError(issue);
                  return;
                }
              }
              setWithTerms(true);
              go(step + 1);
            }}
          >
            {step === 0 ? 'Continuar al acuerdo' : step === 1 ? 'Revisar invitación' : 'Enviar invitación'}
          </Button>
        </View>
      </View>
    </View>
  );
}
