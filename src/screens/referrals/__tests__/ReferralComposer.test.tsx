jest.mock('../../../services/profileDiscoveryService', () => ({ getProfileOptions: jest.fn().mockResolvedValue({ languages: [{ value: 'spanish', label: 'Español', aliases: [] }], religions: [], religionEnabled: false }) }));
import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { ReferralComposer } from '../ReferralComposer';
import * as service from '../../../services/referralService';
import { getReferralCandidate, listEligibleAgreements } from '../../../services/collaborationService';
import { getProfileOptions } from '../../../services/profileDiscoveryService';
jest.mock('../../../services/referralService', () => ({ getReferralDirectoryOptions: jest.fn(), searchReferralDirectory: jest.fn(), createReferral: jest.fn(), editReferral: jest.fn(), getReferral: jest.fn(), decideReferral: jest.fn() }));
jest.mock('../../../services/collaborationService', () => ({ getReferralCandidate: jest.fn(), listEligibleAgreements: jest.fn() }));
jest.mock('expo-crypto', () => ({ randomUUID: () => 'test-command' }));
jest.mock('../../../components/common/AnimatedPressable', () => ({
  AnimatedPressable: ({ children, onPress, accessibilityLabel, accessibilityRole, accessibilityState, disabled }: {
    children: React.ReactNode; onPress?: () => void; accessibilityLabel?: string;
    accessibilityRole?: import('react-native').AccessibilityRole; accessibilityState?: import('react-native').AccessibilityState; disabled?: boolean;
  }) => {
    const { Pressable } = require('react-native');
    return <Pressable onPress={onPress} accessibilityLabel={accessibilityLabel} accessibilityRole={accessibilityRole} accessibilityState={accessibilityState} disabled={disabled}>{children}</Pressable>;
  },
}));
const profiles: service.ReferralCandidate[] = ['A', 'B', 'C', 'D'].map(id => ({ id, user: { name: `Profesional ${id}` }, publicSlug: null, specialization: 'Psicología', professionalType: null, pricePerSession: 60, languagesSpoken: ['spanish'], verificationStatus: 'VERIFIED', referralCapabilities: ['Adultos'], referralExclusions: [] }));
const search = jest.mocked(service.searchReferralDirectory);
const options = jest.mocked(service.getReferralDirectoryOptions);
const save = jest.mocked(service.editReferral);
const legacy: service.ReferralDetail = {
  id: 'legacy', revision: 1, purpose: 'TRANSFER', status: 'DRAFT', role: 'ORIGIN', origin: { id: 'origin', name: 'Sara' },
  recipientId: null, client: { id: 'patient-test', name: 'Paciente' }, content: null, candidates: [], documents: [], authorizedAt: null, withdrawnAt: null,
  acceptedAt: null, expiresAt: null, careContextId: null, agreementVersionId: null, previousId: null, milestones: { visible: false, booked: false, attended: false }, events: [], deliveries: [],
};
const setup = () => render(<ReferralComposer initial={legacy} clientId="patient-test" access={{}} onSaved={jest.fn()} onCancel={jest.fn()} />);
beforeEach(() => {
  jest.clearAllMocks();
  options.mockResolvedValue({ specializations: ['Psicología'], languages: ['spanish'], capabilities: ['Adultos'] });
  search.mockResolvedValue({ items: profiles, hasMore: false });
});
test('uses directory values, converts the budget, and preserves selections when filters change', async () => {
  setup();
  fireEvent.press(await screen.findByLabelText('Idioma'));
  fireEvent.press(screen.getByText('Español'));
  fireEvent.changeText(screen.getByLabelText('Presupuesto máximo por sesión (€)'), '60,50');
  fireEvent.press(screen.getByText('Buscar profesionales'));
  await screen.findByText('Profesional A');
  expect(getProfileOptions).toHaveBeenCalledTimes(1);
  expect(search).toHaveBeenCalledWith(expect.objectContaining({ language: 'spanish', maxPriceCents: 6050, page: 0 }));
  fireEvent.press(screen.getByText('Añadir a Profesional A'));
  fireEvent.changeText(screen.getByLabelText('Nombre o palabra clave'), 'nuevo');
  expect(screen.getByText('Profesionales propuestos · 1/3 *')).toBeTruthy();
  expect(screen.queryByText('Añadir a Profesional B')).toBeNull();
  expect(screen.getByText('Explora el directorio')).toBeTruthy();
});
test('requires a reason and candidates, limits selection to three, and retains draft on failure', async () => {
  save.mockRejectedValue(new Error('No se pudo guardar'));
  setup();
  await screen.findByLabelText('Idioma');
  expect(screen.getByText('Guardar borrador')).toBeDisabled();
  fireEvent.press(screen.getByLabelText('Motivo principal *'));
  fireEvent.press(screen.getByText('Disponibilidad'));
  fireEvent.changeText(screen.getByLabelText('Explicación de la propuesta (opcional)'), 'Explicación de prueba');
  fireEvent.press(screen.getByText('Buscar profesionales'));
  await screen.findByText('Profesional A');
  for (const id of ['A', 'B', 'C']) fireEvent.press(screen.getByText(`Añadir a Profesional ${id}`));
  expect(screen.getByText('Añadir a Profesional D')).toBeDisabled();
  fireEvent.press(screen.getByText('Guardar borrador'));
  await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
  await screen.findByText('No se pudo guardar');
  expect(screen.getByLabelText('Explicación de la propuesta (opcional)').props.value).toBe('Explicación de prueba');
  expect(screen.getByText('Profesionales propuestos · 3/3 *')).toBeTruthy();
});
test('ignores a pending response when a dropdown changes', async () => {
  let resolveSearch: ((value: { items: service.ReferralCandidate[]; hasMore: boolean }) => void) | undefined;
  search.mockImplementationOnce(() => new Promise(resolve => { resolveSearch = resolve; }));
  setup();
  fireEvent.press(await screen.findByLabelText('Idioma'));
  fireEvent.press(screen.getByText('Español'));
  fireEvent.press(screen.getByText('Buscar profesionales'));
  fireEvent.press(screen.getByLabelText('Idioma'));
  fireEvent.press(screen.getByText('Cualquier idioma'));
  await act(async () => { resolveSearch?.({ items: profiles, hasMore: false }); });
  expect(screen.queryByText('Profesional A')).toBeNull();
});
test('retries unavailable options without losing the explanation', async () => {
  options.mockRejectedValueOnce(new Error('Filtros no disponibles'));
  setup();
  fireEvent.press(screen.getByLabelText('Motivo principal *'));
  fireEvent.press(screen.getByText('Disponibilidad'));
  fireEvent.changeText(screen.getByLabelText('Explicación de la propuesta (opcional)'), 'Se conserva');
  fireEvent.press(await screen.findByText('Reintentar filtros'));
  await screen.findByLabelText('Especialidad');
  expect(screen.getByLabelText('Explicación de la propuesta (opcional)').props.value).toBe('Se conserva');
});
test('offers the public directory for psychiatry without starting a private proposal', async () => {
  jest.mocked(listEligibleAgreements).mockResolvedValueOnce({ items: [], hasMore: false, directoryOnly: true });
  const openDirectory = jest.fn();
  render(<ReferralComposer clientId="patient" access={{ clinicalToken: 'test' }} onCancel={jest.fn()} onSaved={jest.fn()} onOpenDirectory={openDirectory} />);
  fireEvent.press(await screen.findByText('Explorar el Directorio'));
  expect(openDirectory).toHaveBeenCalledTimes(1);
  expect(screen.queryByText(/No tienes repartos vigentes/)).toBeNull();
});

test('impide derivar un paciente del Directorio incluso mediante enlace directo', async () => {
  jest.mocked(getReferralCandidate).mockResolvedValueOnce({ ...profiles[0], channel:'DIRECTORY' });
  render(<ReferralComposer clientId="patient-test" agreementVersionId="version" access={{}} onSaved={jest.fn()} onCancel={jest.fn()} />);
  expect(await screen.findByText(/Solo puedes derivar pacientes de tu cartera propia/)).toBeTruthy();
  expect(screen.queryByText('Enviar al colaborador')).toBeNull();
  expect(service.createReferral).not.toHaveBeenCalled();
});
test.each(['sent', 'previous terms', 'patient changed', 'price changed', 'lost response'])('sends from the form and recovers the saved proposal on failure · %s', async outcome => {
  const onSaved = jest.fn();
  const channel = 'OWN' as const;
  const candidate = { ...profiles[0], priceCents:6000, channel, patientName:'Alba López',
    agreement: { number: 1, originShareBps: 4000, settlementMode: 'MONTHLY', requiresShareDisclosure: outcome === 'previous terms' } };
  jest.mocked(getReferralCandidate).mockResolvedValueOnce(candidate);
  jest.mocked(service.createReferral).mockResolvedValueOnce({id:'draft'});
  jest.mocked(service.getReferral).mockResolvedValueOnce({
    ...legacy, id:'draft', channel, client:outcome === 'patient changed' ? {id:'other', name:'Otro'} : legacy.client, candidates:[{ ...candidate, priceCents:outcome === 'price changed' ? 6500 : 6000 }], agreementVersionId:'version',
  });
  if (outcome === 'lost response') jest.mocked(service.decideReferral).mockRejectedValueOnce(new Error('offline'));
  render(<ReferralComposer clientId="patient-test" agreementVersionId="version" access={{}} onSaved={onSaved} onCancel={jest.fn()} />);
  await screen.findByText(/Profesional A · /);
  fireEvent.press(screen.getByLabelText('Motivo principal *'));
  fireEvent.press(screen.getByText('Disponibilidad'));
  fireEvent.changeText(screen.getByLabelText('Explicación de la propuesta (opcional)'), 'Explicación de prueba');
  expect(screen.getByText('Alba López → Profesional A')).toBeTruthy();
  const send = screen.getByRole('button', {name:'Enviar al colaborador'});
  expect(send).toBeDisabled();
  const confirmation = screen.getByRole('checkbox', {name:/He informado al paciente.*precio total de la sesión/});
  if (outcome === 'previous terms') expect(confirmation).toHaveTextContent(/mi porcentaje según el reparto vigente/);
  else expect(confirmation).not.toHaveTextContent(/porcentaje|reparto|comisión/);
  fireEvent.press(confirmation);
  fireEvent.press(send);
  if (outcome === 'price changed' || outcome === 'patient changed' || outcome === 'lost response') {
    const recover = await screen.findByText('Revisar propuesta guardada');
    expect(onSaved).not.toHaveBeenCalled();
    fireEvent.press(recover);
  }
  await waitFor(() => expect(onSaved).toHaveBeenCalledWith('draft'));
  expect(service.createReferral).toHaveBeenCalledTimes(1);
  if (outcome === 'price changed' || outcome === 'patient changed') expect(service.decideReferral).not.toHaveBeenCalled();
  else {
    expect(service.decideReferral).toHaveBeenCalledWith('draft',expect.objectContaining({ action:'SEND', patientInformed:true, revision:1 }),{});
    expect(jest.mocked(service.decideReferral).mock.calls[0][1].authorizationOnFile).toBe(channel === 'OWN' ? true : undefined);
  }
});

test('saves the proposal and selected profile without copying search filters into clinical content', async () => {
  const onSaved = jest.fn();
  jest.mocked(listEligibleAgreements).mockResolvedValueOnce({ items: [{ id: 'version', name: 'María', number: 1, originShareBps: 4000, validUntil: '2027-01-01', scope: 'Consulta' }], hasMore: false });
  jest.mocked(getReferralCandidate).mockResolvedValueOnce(profiles[0]);
  jest.mocked(service.createReferral).mockResolvedValueOnce({ id: 'draft-test' });
  render(<ReferralComposer clientId="patient-test" access={{}} onSaved={onSaved} onCancel={jest.fn()} />);
  await waitFor(() => expect(getReferralCandidate).toHaveBeenCalledWith('version', 'patient-test'));
  fireEvent.press(screen.getByLabelText('Motivo principal *'));
  fireEvent.press(screen.getByText('Disponibilidad'));
  expect(screen.queryByText('Seleccionar a María')).toBeNull();
  fireEvent.press(screen.getByText('Guardar borrador'));
  await waitFor(() => expect(onSaved).toHaveBeenCalledWith('draft-test'));
  expect(service.createReferral).toHaveBeenCalledWith(expect.objectContaining({ agreementVersionId: 'version', clientId: 'patient-test', candidateIds: ['A'], content: { reason: 'AVAILABILITY', explanation: '', summary: '', needs: '', transition: '' } }), {});
});

const currentAgreement = { id: 'version', name: 'María', number: 2, originShareBps: 0, validUntil: null, scope: 'Consulta' };
const returned: service.ReferralDetail = {
  ...legacy, status: 'RETURNED', purpose: 'COMPLEMENTARY', channel: 'OWN', agreementVersionId: 'version',
  content: { reason: 'AVAILABILITY', explanation: 'Revisar modalidad', needs: 'Dato privado', summary: 'Resumen anterior', transition: 'Cita' },
  authorizedAt: '2026-10-10T00:00:00Z',
  documents: [{ id: 'doc', fileName: 'anterior.pdf', sizeBytes: 123, mimeType: 'application/pdf', sha256: 'hash' }],
  events: [{ action: 'REQUEST_INFORMATION', actorType: 'PROFESSIONAL', revision: 3, createdAt: '2026-10-11T00:00:00Z', reasonCode: 'INFORMATION_REQUIRED', reasonNote: '¿Presencial u online?' }],
};

test('recupera solo el motivo y la explicación de la devolución, sin reutilizar permisos ni adjuntos', async () => {
  jest.mocked(listEligibleAgreements).mockResolvedValueOnce({ items: [currentAgreement], hasMore: false });
  jest.mocked(getReferralCandidate).mockResolvedValueOnce({ ...profiles[0], channel:'OWN' });
  jest.mocked(service.createReferral).mockResolvedValueOnce({id:'siguiente'});
  const onSaved = jest.fn();
  render(<ReferralComposer returned={returned} previousId={returned.id} clientId="patient-test" access={{}} onSaved={onSaved} onCancel={jest.fn()} />);
  await screen.findByText(/Profesional A · /);
  expect(screen.getByText('¿Presencial u online?')).toBeTruthy();
  expect(screen.queryByText('anterior.pdf')).toBeNull();
  expect(screen.getByText('Enviar al colaborador')).toBeDisabled();
  fireEvent.press(screen.getByText('Guardar borrador'));
  await waitFor(() => expect(onSaved).toHaveBeenCalledWith('siguiente'));
  expect(service.createReferral).toHaveBeenCalledWith(expect.objectContaining({
    purpose: 'COMPLEMENTARY', previousId: returned.id, agreementVersionId: 'version',
    content: {reason:'AVAILABILITY', explanation:'Revisar modalidad', summary:'', transition:'', needs:''},
  }), {});
  expect(service.decideReferral).not.toHaveBeenCalled();
});

test('pide revisar una versión diferente aunque solo exista una y exige texto para Otro motivo', async () => {
  jest.mocked(listEligibleAgreements).mockResolvedValueOnce({items:[currentAgreement],hasMore:false});
  jest.mocked(getReferralCandidate).mockResolvedValueOnce({ ...profiles[0], channel:'OWN' });
  render(<ReferralComposer returned={{...returned,agreementVersionId:'old'}} previousId={returned.id} clientId="patient-test" access={{}} onSaved={jest.fn()} onCancel={jest.fn()} />);
  const selector = await screen.findByLabelText('Colaborador *');
  expect(getReferralCandidate).not.toHaveBeenCalled();
  expect(screen.getByText('Guardar borrador')).toBeDisabled();
  fireEvent.press(selector);
  fireEvent.press(await screen.findByText('María · 0 % para ti'));
  await screen.findByText(/Profesional A · /);
  fireEvent.press(screen.getByLabelText('Motivo principal *'));
  fireEvent.press(screen.getByText('Otro motivo'));
  fireEvent.changeText(screen.getByLabelText('Explicación de la propuesta *'), '  ');
  expect(screen.getByText('Guardar borrador')).toBeDisabled();
  fireEvent.changeText(screen.getByLabelText('Explicación de la propuesta *'), 'Atención en otro horario');
  expect(screen.getByText('Guardar borrador')).toBeEnabled();
});
