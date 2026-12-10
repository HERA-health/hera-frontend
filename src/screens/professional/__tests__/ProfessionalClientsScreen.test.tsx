import type { DirectoryFilters } from '../../../services/patientDirectoryService';
const mockDirectoryRead = jest.fn<Promise<professionalService.Client[]>, [DirectoryFilters]>();
jest.mock('../../../services/patientDirectoryService', () => ({
  getPatientDirectory: (filters: DirectoryFilters) => mockDirectoryRead(filters).then(items => ({ items, pageInfo: { nextPage: null } })),
  activityLabels: { ACTIVE: 'Activo · últimos 60 días', INACTIVE: 'Inactivo', NO_SESSIONS: 'Sin primera sesión' },
}));
import React from 'react';
import { View } from 'react-native';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { ProfessionalClientsScreen } from '../ProfessionalClientsScreen';
import * as professionalService from '../../../services/professionalService';

jest.mock('../../../services/heraCommissionService', () => ({ patient: jest.fn(), invitation: jest.fn() }));

let mockIsFocused = true;

jest.mock('@react-navigation/native', () => {
  const ReactModule = jest.requireActual<typeof React>('react');
  return {
    useNavigation: () => ({ setParams: jest.fn(), navigate: jest.fn() }),
    useRoute: () => ({ params: undefined }),
    useIsFocused: () => mockIsFocused,
    useFocusEffect: (effect: () => void | (() => void)) => ReactModule.useEffect(() => {
      if (mockIsFocused) return effect();
    }, [effect, mockIsFocused]),
  };
});
jest.mock('../../../contexts/ThemeContext', () => ({
  useTheme: () => ({ theme: jest.requireActual('../../../constants/theme').lightTheme, isDark: false }),
}));
jest.mock('../../../components/common/alert', () => ({
  useAppAlert: () => ({}), useAppAlertState: () => ({ isVisible: false }), showAppAlert: jest.fn(),
}));
jest.mock('../../../components/onboarding/professionalTourContext', () => ({
  useProfessionalTourAutoStart: jest.fn(), useOptionalProfessionalTour: () => null,
}));
jest.mock('../../../components/professional/ManagedSessionSchedulerModal', () => {
  const { Button } = jest.requireActual<typeof import('react-native')>('react-native');
  return { ManagedSessionSchedulerModal: ({ visible, onSubmit }: React.ComponentProps<typeof import('../../../components/professional/ManagedSessionSchedulerModal').ManagedSessionSchedulerModal>) => visible
    ? <Button title="Guardar cita de prueba" onPress={() => { void onSubmit({ clientId: 'client-test', date: '2026-10-01T10:00:00Z', duration: 60, type: 'VIDEO_CALL' }); }} />
    : null };
});
jest.mock('../../../services/professionalService', () => ({ getProfessionalClients: jest.fn(), createManagedClientSession: jest.fn(), isManagedSessionBufferConflictError: () => false }));
jest.mock('../../../services/managedPatientConsentService', () => ({ createManagedPatientWithInitialConsent: jest.fn() }));
jest.mock('../../../services/clinicalService', () => ({
  getClinicalAccessStatus: jest.fn(async () => ({ hasPin: true, session: { active: false } })),
  hasAcceptedCurrentDataProcessingAgreement: () => true,
}));

beforeEach(() => {
  mockIsFocused = true;
  mockDirectoryRead.mockReset();
  jest.mocked(professionalService.createManagedClientSession).mockReset();
});

it('requests acquisition categories instead of account types when changing the origin filter', async () => {
  const getClients = mockDirectoryRead;
  getClients.mockResolvedValue([]);
  const view = render(<View><ProfessionalClientsScreen /></View>);
  await waitFor(() => expect(getClients).toHaveBeenLastCalledWith({ provenance: 'ALL', archive: 'OPEN', activity: 'ALL', q: '' }));
  expect(view.queryByText(/Pacientes activos · últimos 60 días:/)).toBeNull();
  expect(view.queryByText('Actualizar actividad')).toBeNull();
  fireEvent.press(view.getByLabelText('Filtrar por procedencia'));
  expect(view.queryByText('Autoregistrados')).toBeNull();
  expect(view.queryByText('Añadidos por mí')).toBeNull();
  fireEvent.press(view.getByText('Directorio HERA'));
  await waitFor(() => expect(getClients).toHaveBeenLastCalledWith({ provenance: 'DIRECTORY', archive: 'OPEN', activity: 'ALL', q: '' }));
  fireEvent.press(view.getByText('Directorio HERA'));
  fireEvent.press(view.getByText('Cartera propia'));
  await waitFor(() => expect(getClients).toHaveBeenLastCalledWith({ provenance: 'OWN', archive: 'OPEN', activity: 'ALL', q: '' }));
  fireEvent.press(view.getByText('Cartera propia'));
  fireEvent.press(view.getByText('Procedencia pendiente'));
  await waitFor(() => expect(getClients).toHaveBeenLastCalledWith({ provenance: 'UNDETERMINED', archive: 'OPEN', activity: 'ALL', q: '' }));
  view.unmount();
});

it('shows a load failure, then a genuine empty result after a successful retry', async () => {
  const getClients = mockDirectoryRead;
  getClients.mockRejectedValueOnce(new Error('Demasiadas solicitudes')).mockResolvedValueOnce([]);
  const view = render(<View><ProfessionalClientsScreen /></View>);
  await waitFor(() => expect(view.getByText('No pudimos cargar los pacientes')).toBeTruthy());
  expect(view.queryByText('No hay pacientes para este filtro')).toBeNull();
  fireEvent.press(view.getByText('Reintentar'));
  await waitFor(() => expect(view.getByText('No hay pacientes para este filtro')).toBeTruthy());
  expect(view.queryByText('No pudimos cargar los pacientes')).toBeNull();
  view.unmount();
});

it('opens with cards on desktop and switches the filtered results between cards and table', async () => {
  const client: professionalService.Client = {
    id: 'referred-patient', userId: null, source: 'MANAGED', displayName: 'Luz Prueba',
    user: { id: null, email: '', name: 'Luz Prueba', userType: 'CLIENT' }, sessions: [],
    heraOrigin: { origin: 'PROFESSIONAL_REFERRAL' }, referenceProfessional: 'Ana Ejemplo',
    formalizedAt: '2026-12-01T12:00:00Z', referralStatus: 'ACTIVE',
  };
  mockDirectoryRead.mockResolvedValue([client]);
  const view = render(<ProfessionalClientsScreen />);
  const results = await view.findByTestId('patient-directory-results');
  fireEvent(results, 'layout', { nativeEvent: { layout: { width: 1200 } } });
  expect(view.getByRole('button', { name: 'Vista de cuadrícula', selected: true })).toBeTruthy();
  expect(view.getByLabelText('Iniciales de Luz Prueba: LP')).toBeTruthy();
  expect(view.queryByText('Profesional de referencia')).toBeNull();

  fireEvent.press(view.getByLabelText('Filtrar por procedencia'));
  fireEvent.press(view.getByText('Recibidos por derivación'));
  await waitFor(() => expect(mockDirectoryRead).toHaveBeenLastCalledWith(
    expect.objectContaining({ provenance: 'REFERRED' }),
  ));
  expect(await view.findByText(/Referencia · Ana Ejemplo/)).toBeTruthy();
  const readsAfterFilter = mockDirectoryRead.mock.calls.length;

  fireEvent.press(view.getByRole('button', { name: 'Vista de lista' }));
  expect(view.getByRole('button', { name: 'Vista de lista', selected: true })).toBeTruthy();
  expect(view.getByText('Profesional de referencia')).toBeTruthy();
  expect(view.getByText('Ana Ejemplo')).toBeTruthy();
  expect(view.getByText('Luz Prueba')).toBeTruthy();
  expect(view.queryByLabelText('Iniciales de Luz Prueba: LP')).toBeNull();

  fireEvent.press(view.getByRole('button', { name: 'Vista de cuadrícula' }));
  expect(view.getByLabelText('Iniciales de Luz Prueba: LP')).toBeTruthy();
  expect(view.getByText('Recibidos por derivación')).toBeTruthy();
  expect(mockDirectoryRead).toHaveBeenCalledTimes(readsAfterFilter);
});

it('keeps initials while photos load, recovers from image errors and retries a changed photo', async () => {
  const client: professionalService.Client = {
    id: 'avatar-test', userId: null, source: 'MANAGED', displayName: 'Sara Prueba', initials: 'SP',
    user: { id: null, email: '', name: 'Sara Prueba', userType: 'CLIENT', avatar: 'https://example.com/old-avatar.png' },
    sessions: [],
  };
  mockDirectoryRead.mockResolvedValueOnce([client]).mockResolvedValueOnce([{
    ...client,
    user: { ...client.user, avatar: 'https://example.com/new-avatar.png' },
  }]);
  const view = render(<ProfessionalClientsScreen />);
  const photo = await view.findByLabelText('Foto de Sara Prueba');
  expect(view.getByLabelText('Iniciales de Sara Prueba: SP')).toBeTruthy();

  fireEvent(photo, 'error', { nativeEvent: { error: 'Image unavailable' } });
  expect(view.queryByLabelText('Foto de Sara Prueba')).toBeNull();
  expect(view.getByLabelText('Iniciales de Sara Prueba: SP')).toBeTruthy();

  mockIsFocused = false;
  view.rerender(<ProfessionalClientsScreen />);
  mockIsFocused = true;
  view.rerender(<ProfessionalClientsScreen />);
  const replacement = await view.findByLabelText('Foto de Sara Prueba');
  expect(replacement.props.source.uri).toBe('https://example.com/new-avatar.png');
  expect(view.getByLabelText('Iniciales de Sara Prueba: SP')).toBeTruthy();
  fireEvent(replacement, 'load');
  expect(view.queryByLabelText('Iniciales de Sara Prueba: SP')).toBeNull();
  expect(view.getByLabelText('Foto de Sara Prueba')).toBeTruthy();
  view.unmount();
});

it('derives nonempty initials from the name when the photo and supplied initials are blank', async () => {
  mockDirectoryRead.mockResolvedValue([{
    id: 'blank-avatar', userId: null, source: 'MANAGED', displayName: '  ', initials: '  ',
    user: { id: null, email: '', name: '  Elena   Gómez  ', userType: 'CLIENT', avatar: '  ' },
    sessions: [],
  }, {
    id: 'missing-avatar', userId: null, source: 'MANAGED', displayName: '', initials: '',
    user: { id: null, email: '', name: '', userType: 'CLIENT' }, sessions: [],
  }]);
  const view = render(<ProfessionalClientsScreen />);
  expect(await view.findByLabelText('Iniciales de Elena   Gómez: EG')).toBeTruthy();
  expect(view.getByLabelText('Iniciales de Paciente: P')).toBeTruthy();
  expect(view.queryByLabelText(/Foto de/)).toBeNull();
  view.unmount();
});

it('refreshes once after a creation during an existing read, without replaying the write', async () => {
  const client: professionalService.Client = {
    id: 'client-test', userId: null, source: 'MANAGED', displayName: 'Paciente de prueba',
    user: { id: null, email: '', name: 'Paciente de prueba', userType: 'CLIENT' }, sessions: [],
  };
  const session: professionalService.Session = {
    id: 'session-test', clientId: client.id, specialistId: 'professional-test', date: '2026-10-01T10:00:00Z', duration: 60, type: 'VIDEO_CALL', status: 'CONFIRMED',
  };
  let resolvePending: ((clients: professionalService.Client[]) => void) | undefined;
  const pending = new Promise<professionalService.Client[]>((resolve) => { resolvePending = resolve; });
  const getClients = mockDirectoryRead;
  getClients.mockResolvedValueOnce([client]).mockReturnValueOnce(pending).mockResolvedValueOnce([{ ...client, sessionCount: 1, nextSessionDate: session.date }]);
  jest.mocked(professionalService.createManagedClientSession).mockResolvedValueOnce(session);
  const view = render(<View><ProfessionalClientsScreen /></View>);
  await waitFor(() => expect(view.getByText('Crear cita')).toBeTruthy());
  fireEvent.press(view.getByText('Crear cita'));
  mockIsFocused = false;
  view.rerender(<View><ProfessionalClientsScreen /></View>);
  mockIsFocused = true;
  view.rerender(<View><ProfessionalClientsScreen /></View>);
  expect(getClients).toHaveBeenCalledTimes(2);
  await act(async () => { fireEvent.press(view.getByText('Guardar cita de prueba')); });
  expect(professionalService.createManagedClientSession).toHaveBeenCalledTimes(1);
  await waitFor(() => expect(view.queryByText('Guardar cita de prueba')).toBeNull());
  expect(getClients).toHaveBeenCalledTimes(2);
  await act(async () => { resolvePending?.([client]); });
  await waitFor(() => expect(view.getByText('1 sesión')).toBeTruthy());
  expect(getClients).toHaveBeenCalledTimes(3);
  expect(professionalService.createManagedClientSession).toHaveBeenCalledTimes(1);
  view.unmount();
});
