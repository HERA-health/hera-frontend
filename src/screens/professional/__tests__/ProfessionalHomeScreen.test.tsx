import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import type { ProfessionalHomeData, ProfessionalHomeSession } from '../../../services/dashboardService';
import type { ProfileCompletionItem } from '../../../services/profileCompletionService';
import { buildDayRows, formatDuration, nextSessionLabel } from '../../../components/professional/home/professionalHomeDay';
import { ProfessionalHomeScreen } from '../ProfessionalHomeScreen';

const mockDispatch = jest.fn();
const mockOpenMeeting = jest.fn();
const mockRefresh = jest.fn();
const mockRefreshProfile = jest.fn();
const mockRefreshSupport = jest.fn();
const mockNetwork = {
  items: [] as import('../../../services/networkAttention').NetworkNotice[],
  ready: true, failed: false, refresh: jest.fn(),
};
let mockSupportStatus: 'ready' | 'error';
let mockData: ProfessionalHomeData;
let mockProfile: ProfileCompletionItem[];
let mockStatus: 'ready' | 'stale';

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ dispatch: mockDispatch }),
  CommonActions: { navigate: (options: unknown) => options },
}));
jest.mock('../../../contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'test', name: 'Hera' } }) }));
jest.mock('../../../contexts/ThemeContext', () => ({
  useTheme: () => ({ theme: require('../../../constants/theme').lightTheme }),
}));
jest.mock('../../../contexts/ProfileCompletionContext', () => ({
  useProfileCompletion: () => ({
    snapshot: { role: 'PROFESSIONAL', items: mockProfile }, status: 'ready', refresh: mockRefreshProfile,
  }),
}));
jest.mock('../../../contexts/ProfessionalWorkspaceContext', () => ({
  useProfessionalWorkspace: () => {
    const [homeNamesHidden, setHomeNamesHidden] = require('react').useState(false);
    return {
      network: mockNetwork, homeData: mockData, homeStatus: mockStatus, refreshHome: mockRefresh,
      unreadSupport: 0, supportStatus: mockSupportStatus, refreshSupport: mockRefreshSupport, homeNamesHidden, setHomeNamesHidden,
    };
  },
}));
jest.mock('../../../components/common', () => ({
  ...jest.requireActual('../../../components/common/Button'),
  ...jest.requireActual('../../../components/common/AnimatedPressable'),
}));
jest.mock('../../../components/common/LoadingState', () => () => null);
jest.mock('../../../components/common/alert', () => ({ useAppAlert: () => ({}) }));
jest.mock('../../../components/subscriptions/SubscriptionInvitation', () => ({ SubscriptionInvitation: () => null }));
jest.mock('../../../components/updates/HomeUpdates', () => ({ HomeUpdates: () => null }));
jest.mock('../../../components/onboarding/professionalTourContext', () => ({
  useProfessionalTourAutoStart: jest.fn(), useProfessionalTourStepPreparation: jest.fn(), useOptionalProfessionalTour: () => null,
}));
jest.mock('../../../hooks/useGeneralRateLimit', () => ({ useGeneralRateLimit: () => 0 }));
jest.mock('../../../services/professionalService', () => ({}));
jest.mock('../../../services/professionalWorkspaceAnalytics', () => ({ trackProfessionalWorkspaceEvent: jest.fn() }));
jest.mock('../../../utils/openSessionMeeting', () => ({
  openSessionMeeting: (...args: unknown[]) => mockOpenMeeting(...args),
}));

function visit(id: string, time: string, status: ProfessionalHomeSession['status']): ProfessionalHomeSession {
  return {
    id, patient: { id, displayName: `Nombre ${id}` },
    startsAt: `2026-12-16T${time}:00Z`, status, durationMinutes: 50,
    type: 'VIDEO_CALL', origin: 'PRIVATE', clinicName: null, serviceName: null,
    inProgress: false, canJoinVideo: status === 'CONFIRMED',
  };
}

beforeEach(() => {
  jest.clearAllMocks();
  mockNetwork.items = [];
  mockNetwork.ready = true;
  mockNetwork.failed = false;
  mockStatus = 'ready';
  mockSupportStatus = 'ready';
  mockProfile = [];
  mockData = {
    generatedAt: '2026-12-16T10:22:00Z', timeZone: 'Europe/Madrid', nextSession: null,
    today: { date: '2026-12-16', bookedMinutes: 0, sessions: [] },
    week: {
      startDate: '2026-12-14', endDate: '2026-12-20', totalSessions: 0, bookedMinutes: 0,
      completedSessions: 0, pendingSessions: 0,
      days: Array.from({ length: 7 }, (_, index) => ({ date: `2026-12-${14 + index}`, sessions: 0, bookedMinutes: 0 })),
    },
    pendingRequests: { total: 0, items: [] }, draftInvoices: 0, availabilityConfiguredDays: 5,
    automation: { sessionConfirmation: false, invoiceGeneration: true, invoiceDelivery: false },
  };
});

it('shows network tasks from the attention centre and opens the exact case or version', () => {
  const date = '2026-12-16T10:22:00Z';
  mockNetwork.items = [
    { kind: 'REFERRAL', id: 'case', date },
    { kind: 'UPDATED', id: 'agreement', versionId: 'v2', date },
  ];
  render(<ProfessionalHomeScreen />);
  expect(screen.queryByText('Todo al día')).toBeNull();
  fireEvent.press(screen.getByText('Nueva derivación'));
  expect(mockDispatch).toHaveBeenCalledWith({ name: 'Referrals', params: { id: 'case' }, pop: true });
  fireEvent.press(screen.getByText('Nuevo reparto de colaboración'));
  expect(mockDispatch).toHaveBeenCalledWith({
    name: 'Collaborations', params: { id: 'agreement', tab: 'patients', versionId: 'v2' }, pop: true,
  });
});

it('does not give the all clear before the network response and offers a retry on failure', () => {
  mockNetwork.ready = false;
  const { rerender } = render(<ProfessionalHomeScreen />);
  expect(screen.getByText('Comprobando pendientes…')).toBeTruthy();
  mockNetwork.failed = true;
  rerender(<ProfessionalHomeScreen />);
  expect(screen.queryByText('Todo al día')).toBeNull();
  fireEvent.press(screen.getByText('Reintentar'));
  expect(mockNetwork.refresh).toHaveBeenCalledTimes(1);
  mockNetwork.failed = false;
  mockNetwork.ready = true;
  rerender(<ProfessionalHomeScreen />);
  expect(screen.getByText('Todo al día')).toBeTruthy();
});

it('keeps the empty week, automations and only actionable profile notices with their specific destinations', () => {
  mockData.draftInvoices = 5;
  mockProfile = [
    { code: 'PROFILE_BIO', severity: 'WARNING', state: 'ACTION_REQUIRED' },
    { code: 'PROFESSIONAL_VERIFICATION', severity: 'INFO', state: 'WAITING_REVIEW' },
  ];
  render(<ProfessionalHomeScreen />);
  expect(screen.getByText('Hoy no tienes citas')).toBeTruthy();
  expect(screen.getByText('Por revisar')).toBeTruthy();
  expect(screen.getByText('6')).toBeTruthy();
  expect(screen.getByText('Esta semana')).toBeTruthy();
  expect(screen.getByText('0 h')).toBeTruthy();
  expect(screen.getByText('Automatizaciones')).toBeTruthy();
  expect(screen.getByText('Automática')).toBeTruthy();
  fireEvent.press(screen.getByText('Completa tu descripción profesional'));
  expect(mockDispatch).toHaveBeenLastCalledWith({
    name: 'ProfessionalProfile', params: { initialTab: 'information', initialSection: 'bio' }, pop: true,
  });
  fireEvent.press(screen.getByText('Nueva cita'));
  expect(mockDispatch).toHaveBeenLastCalledWith({
    name: 'ProfessionalSessions', params: { openCreateSession: true }, pop: true,
  });
});

it.each([0, 1, 3])('keeps the same consultation shortcuts with %i visits today', count => {
  const sessions = Array.from({ length: count }, (_, i) => visit(String(i), `${11 + i}:00`, 'CONFIRMED'));
  mockData.today.sessions = sessions;
  mockData.today.bookedMinutes = count * 50;
  mockData.nextSession = sessions[0] ?? null;
  render(<ProfessionalHomeScreen />);

  expect(screen.getByText('Prepara tu consulta')).toBeTruthy();
  expect(screen.getByText('Horario base de 5 días a la semana')).toBeTruthy();
  expect(screen.queryByText(/Automatizaciones activas/)).toBeNull();
  fireEvent.press(screen.getByText('Disponibilidad'));
  expect(mockDispatch).toHaveBeenLastCalledWith({ name: 'ProfessionalAvailability', pop: true });
  fireEvent.press(screen.getByText('Ver servicios'));
  expect(mockDispatch).toHaveBeenLastCalledWith({ name: 'ProfessionalTariffs', pop: true });
  fireEvent.press(screen.getByText('Añadir paciente'));
  expect(mockDispatch).toHaveBeenLastCalledWith({
    name: 'ProfessionalClients', params: { openCreatePatient: true }, pop: true,
  });
});

it('opens the corresponding settings from both manual and automatic rows', () => {
  render(<ProfessionalHomeScreen />);
  fireEvent.press(screen.getByRole('button', { name: 'Confirmación de citas, Manual. Configurar' }));
  expect(mockDispatch).toHaveBeenLastCalledWith({
    name: 'ProfessionalSessions', params: { openAgendaSettings: true }, pop: true,
  });
  fireEvent.press(screen.getByRole('button', { name: 'Creación de borradores, Automática. Configurar' }));
  expect(mockDispatch).toHaveBeenLastCalledWith({
    name: 'ProfessionalBilling', params: { initialSection: 'invoiceGeneration' }, pop: true,
  });
  fireEvent.press(screen.getByRole('button', { name: 'Envío de facturas, Manual. Configurar' }));
  expect(mockDispatch).toHaveBeenLastCalledWith({
    name: 'ProfessionalBilling', params: { initialSection: 'invoiceDelivery' }, pop: true,
  });
});

it('features a visit once, folds past visits, hides names throughout and opens the correct request', () => {
  const next = visit('siguiente', '10:30', 'CONFIRMED');
  mockData.nextSession = next;
  mockData.today.sessions = [visit('anterior', '09:00', 'COMPLETED'), next, visit('tarde', '12:00', 'CONFIRMED')];
  mockData.today.bookedMinutes = 150;
  mockData.pendingRequests = { total: 4, items: [visit('solicitud', '15:00', 'PENDING')] };
  render(<ProfessionalHomeScreen />);
  expect(screen.getByText('Nombre siguiente')).toBeTruthy();
  expect(screen.getByText('Próxima cita · En 8 min')).toBeTruthy();
  expect(screen.getByText('40 min entre citas')).toBeTruthy();
  expect(screen.queryByText('Nombre anterior')).toBeNull();
  fireEvent.press(screen.getByText('1 cita completada'));
  expect(screen.getByText('Nombre anterior')).toBeTruthy();
  fireEvent.press(screen.getByLabelText('Ocultar nombres'));
  expect(screen.queryByText(/Nombre /)).toBeNull();
  expect(screen.getByText('3 solicitudes más')).toBeTruthy();
  fireEvent.press(screen.getByText('Solicitud de cita'));
  expect(mockDispatch).toHaveBeenLastCalledWith({
    name: 'ProfessionalSessions', params: { focusSessionId: 'solicitud' }, pop: true,
  });
  fireEvent.press(screen.getByLabelText('Mostrar nombres'));
  expect(screen.getByText('Solicitud de Nombre solicitud')).toBeTruthy();
  fireEvent.press(screen.getByText('Agrupar citas completadas'));
  expect(screen.queryByText('Nombre anterior')).toBeNull();
});

it('gives a single visit a timeline with the Madrid time, countdown and a separate end', () => {
  const session = { ...visit('única', '20:15', 'CONFIRMED'), durationMinutes: 60, serviceName: 'Terapia general' };
  mockData.generatedAt = '2026-12-16T18:13:00Z';
  mockData.nextSession = session;
  mockData.today.sessions = [session];
  mockData.today.bookedMinutes = 60;
  render(<ProfessionalHomeScreen />);
  expect(screen.getByText('19:13')).toBeTruthy();
  expect(screen.getByText('Ahora')).toBeTruthy();
  expect(screen.getByText('2 h 2 min hasta la cita')).toBeTruthy();
  expect(screen.getByText('21:15')).toBeTruthy();
  expect(screen.getByText(/Próxima cita.*Terapia general/)).toBeTruthy();
  expect(screen.getByText('22:15')).toBeTruthy();
  expect(screen.getByText('Fin de la sesión')).toBeTruthy();
  fireEvent.press(screen.getByLabelText('Ocultar nombres'));
  expect(screen.queryByText('Nombre única')).toBeNull();
  fireEvent.press(screen.getByText('Ver cita'));
  expect(mockDispatch).toHaveBeenLastCalledWith({
    name: 'ProfessionalSessions', params: { focusSessionId: 'única' }, pop: true,
  });
  fireEvent.press(screen.getByText('Nueva cita'));
  expect(mockDispatch).toHaveBeenLastCalledWith({
    name: 'ProfessionalSessions', params: { openCreateSession: true }, pop: true,
  });
});

it('keeps the end time of an ongoing visit across midnight without a countdown', () => {
  const session = { ...visit('nocturna', '22:30', 'CONFIRMED'), inProgress: true };
  mockData.generatedAt = '2026-12-16T22:35:00Z';
  mockData.nextSession = session;
  mockData.today.sessions = [session];
  render(<ProfessionalHomeScreen />);
  expect(screen.getByText('En curso')).toBeTruthy();
  expect(screen.queryByText('Ahora')).toBeNull();
  expect(screen.queryByText(/hasta la cita/)).toBeNull();
  expect(screen.getByText('00:20')).toBeTruthy();
  expect(screen.getByText('Fin de la sesión (+1 día)')).toBeTruthy();
});

it('opens the authorized call for the next appointment and only that one', async () => {
  const next = visit('videollamada', '10:30', 'CONFIRMED');
  mockData.nextSession = next;
  mockData.today.sessions = [next, visit('tarde', '12:00', 'CONFIRMED')];
  render(<ProfessionalHomeScreen />);
  await act(async () => { fireEvent.press(screen.getByText('Unirse')); });
  expect(mockOpenMeeting).toHaveBeenCalledTimes(1);
  expect(mockOpenMeeting).toHaveBeenCalledWith('videollamada', expect.any(Function));
});

it('shows the next confirmed date even with an empty day and respects the video permission', () => {
  mockData.nextSession = { ...visit('futura', '10:00', 'CONFIRMED'), startsAt: '2026-12-22T10:00:00Z', canJoinVideo: false };
  render(<ProfessionalHomeScreen />);
  expect(screen.getByText(/martes, 22 de diciembre/)).toBeTruthy();
  expect(screen.queryByText('Ahora')).toBeNull();
  expect(screen.queryByText(/Fin de la sesión/)).toBeNull();
  expect(screen.queryByText('Unirse')).toBeNull();
  fireEvent.press(screen.getByText('Ver cita'));
  expect(mockDispatch).toHaveBeenCalledWith({
    name: 'ProfessionalSessions', params: { focusSessionId: 'futura' }, pop: true,
  });
});

it('distinguishes requests from booked visits in the day summary', () => {
  const pending = visit('pending', '10:30', 'PENDING');
  mockData.today.sessions = [pending];
  const { rerender } = render(<ProfessionalHomeScreen />);
  expect(screen.getByText('1 solicitud pendiente')).toBeTruthy();
  expect(screen.queryByText(/0 h de consulta/)).toBeNull();
  const completed = visit('completed', '09:00', 'COMPLETED');
  mockData.today.sessions = [completed, pending, visit('second', '11:30', 'PENDING')];
  mockData.today.bookedMinutes = 50;
  rerender(<ProfessionalHomeScreen />);
  expect(screen.getByText('1 cita · 50 min de consulta · 2 solicitudes pendientes')).toBeTruthy();
});

it('retries only the failed source of pending items', () => {
  mockSupportStatus = 'error';
  render(<ProfessionalHomeScreen />);
  expect(screen.queryByText('Todo al día')).toBeNull();
  fireEvent.press(screen.getByText('Reintentar'));
  expect(mockRefreshSupport).toHaveBeenCalledTimes(1);
  expect(mockRefreshProfile).not.toHaveBeenCalled();
  expect(mockRefresh).not.toHaveBeenCalled();
});

it('never declares all clear or shows a countdown on stale data', () => {
  mockStatus = 'stale';
  mockData.nextSession = visit('futura', '10:30', 'CONFIRMED');
  mockData.today.sessions = [mockData.nextSession];
  render(<ProfessionalHomeScreen />);
  expect(screen.queryByText('Ahora')).toBeNull();
  expect(screen.queryByText(/hasta la cita/)).toBeNull();
  expect(screen.queryByText('Todo al día')).toBeNull();
  expect(screen.queryByText(/En 8 min/)).toBeNull();
  expect(screen.getByText('Pendientes sin actualizar')).toBeTruthy();
  expect(screen.queryByText('Comprobando pendientes…')).toBeNull();
  fireEvent.press(screen.getByText('Reintentar'));
  expect(mockRefresh).toHaveBeenCalledWith(true);
});

it('uses minute precision and avoids suggesting breaks for overlaps and unconfirmed requests', () => {
  const session = visit('uno', '10:30', 'CONFIRMED');
  const rows = buildDayRows([
    session, visit('dos', '10:45', 'CONFIRMED'), visit('tres', '13:00', 'PENDING'),
  ], false);
  expect(rows.every(row => row.kind === 'appointment' && row.gap === 0)).toBe(true);
  expect(formatDuration(800)).toBe('13 h 20 min');
  expect(nextSessionLabel({ ...session, inProgress: true }, mockData.generatedAt, false)).toBe('En curso');
});
