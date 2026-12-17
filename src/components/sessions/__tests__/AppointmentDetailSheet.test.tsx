const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({ navigate: mockNavigate }) }));
jest.mock('../../professional/SessionMeetingControls', () => ({ SessionMeetingControls: () => null }));
import React from 'react';
import { act, render, screen, fireEvent, waitFor } from '@testing-library/react-native';
import * as cases from '../../../services/directoryContinuityService';
import { lightTheme } from '../../../constants/theme';
import { useTheme } from '../../../contexts/ThemeContext';
import type { ProfessionalSessionDetail } from '../../../services/professionalService';
import { AppointmentDetailSheet } from '../AppointmentDetailSheet';

jest.mock('../../../contexts/ThemeContext', () => ({
  useTheme: jest.fn(),
}));

const mockedUseTheme = jest.mocked(useTheme);
const mockGetPayment = jest.fn<Promise<{ cancellationRefundCents: number }>, [string, boolean]>();
jest.mock('../../../services/directoryContinuityService', () => ({ eligible: jest.fn(), start: jest.fn() }));
jest.mock('../../../utils/secureRandom', () => ({ createSecureRandomUuid: () => 'synthetic-command' }));
jest.mock('../../../services/sessionPaymentService', () => ({
  getPayment: (id: string, guest: boolean) => mockGetPayment(id, guest),
  paymentAmount: (cents: number) => (cents / 100) + ' €',
}));
jest.mock('../../common/AnimatedPressable', () => {
  const ReactModule = jest.requireActual<typeof React>('react');
  const { Pressable } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    AnimatedPressable: ({ focusRef, ...props }: React.ComponentProps<typeof Pressable> & { focusRef?: React.Ref<unknown> }) => {
      ReactModule.useImperativeHandle(focusRef, () => ({
        measureInWindow: (callback: (x: number, y: number, w: number, h: number) => void) => callback(100, 80, 80, 40),
        focus: jest.fn(),
      }));
      return <Pressable {...props} />;
    },
  };
});

const buildProfessionalSession = (
  overrides: Partial<ProfessionalSessionDetail> = {},
): ProfessionalSessionDetail => ({
  id: 'session-1',
  clientId: 'client-1',
  specialistId: 'specialist-1',
  date: '2026-09-01T08:00:00.000Z',
  duration: 60,
  bookedDuration: 60,
  bookedServiceName: null,
  status: 'CONFIRMED',
  type: 'IN_PERSON',
  origin: 'PRIVATE',
  client: {
    id: 'client-1',
    userId: null,
    displayName: 'Lucía Gómez',
    primaryEmail: 'lucia@example.com',
    primaryPhone: '+34600000000',
    user: null,
  },
  price: {
    amount: 70,
    currency: 'EUR',
    tariffName: 'Sesión estándar',
  },
  professional: {
    id: 'specialist-1',
    displayName: 'Dra. Ana Ruiz',
    professionalTitle: 'Psicóloga sanitaria',
  },
  clinicalTarget: null,
  actions: {
    canConfirm: false,
    canCancel: false,
    canComplete: false,
    canModifySchedule: false,
    canJoinVideo: false,
    canOpenClinicalNotes: false,
  },
  ...overrides,
});

describe('AppointmentDetailSheet service and tariff labels', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(cases.eligible).mockResolvedValue({ available: false });
    jest.mocked(cases.start).mockResolvedValue({ id: 'case' });
    mockGetPayment.mockResolvedValue({ cancellationRefundCents: 5000 });
    mockedUseTheme.mockReturnValue({
      theme: lightTheme,
      mode: 'light',
      isDark: false,
      setMode: jest.fn(),
    });
  });

  const directorySession = buildProfessionalSession({
    status: 'PENDING',
    actions: { canCancel: true, canConfirm: true, canComplete: false, canModifySchedule: false, canJoinVideo: false, canOpenClinicalNotes: false },
    paymentBooking: { id: 'payment', status: 'AWAITING_ACCEPTANCE', totalCents: 7000, paidAt: null, acceptanceDeadline: null },
  });
  const openDirectoryReturn = async () => {
    fireEvent.press(await screen.findByLabelText('Más acciones de la cita'));
    await act(async () => {
      fireEvent.press(screen.getByRole('menuitem', { name: 'Devolver al Directorio HERA' }));
    });
  };
  const confirmReturn = () => screen.getByRole('button', { name: 'Cancelar cita y avisar a HERA' });

  it('keeps the first appointment return in More and sends the reviewed refund only on confirmation', async () => {
    jest.mocked(cases.eligible).mockResolvedValue({ available: true, specialistId: 'specialist' });
    const onDirectoryReturned = jest.fn(), onCancel = jest.fn();
    render(<AppointmentDetailSheet visible mode="professional" professionalSession={directorySession}
      onClose={jest.fn()} onCancel={onCancel} onDirectoryReturned={onDirectoryReturned} />);
    await screen.findByLabelText('Más acciones de la cita');
    expect(cases.eligible).toHaveBeenCalledWith('client-1', 'session-1');
    expect(screen.queryByText('Solicitud de cita del Directorio HERA')).toBeNull();
    expect(screen.getByText('Horario')).toBeTruthy();
    expect(mockGetPayment).not.toHaveBeenCalled();
    await openDirectoryReturn();
    await screen.findByText('50 €');
    expect(mockGetPayment).toHaveBeenCalledWith('payment', false);
    expect(screen.queryByText('Fecha de la interrupción')).toBeNull();
    expect(screen.queryByText('Horario')).toBeNull();
    expect(confirmReturn()).toBeDisabled();
    fireEvent.press(screen.getByLabelText('Cerrar'));
    expect(screen.getByText('Horario')).toBeTruthy();
    await openDirectoryReturn();
    await screen.findByText('50 €');
    fireEvent.press(screen.getByLabelText('Motivo para el equipo HERA'));
    fireEvent.press(await screen.findByRole('radio', { name: 'Especialidad' }));
    expect(cases.start).not.toHaveBeenCalled();
    fireEvent.press(confirmReturn());
    await waitFor(() => expect(onDirectoryReturned).toHaveBeenCalledTimes(1));
    expect(cases.start).toHaveBeenCalledWith('client-1', 'specialist', expect.objectContaining({
      kind: 'INITIAL', sessionId: 'session-1', reason: 'SPECIALTY', expectedRefundCents: 5000,
    }), 'synthetic-command');
    expect(onCancel).not.toHaveBeenCalled();
  });

  it('keeps the selected reason and blocks submission until the refund can be checked', async () => {
    jest.mocked(cases.eligible).mockResolvedValue({ available: true, specialistId: 'specialist' });
    mockGetPayment.mockRejectedValueOnce(new Error()).mockResolvedValueOnce({ cancellationRefundCents: 0 });
    render(<AppointmentDetailSheet visible embedded mode="professional" onClose={jest.fn()}
      professionalSession={{ ...directorySession, status: 'CONFIRMED' }} />);
    await openDirectoryReturn();
    await screen.findByText('No se pudo consultar el reembolso.');
    fireEvent.press(screen.getByLabelText('Motivo para el equipo HERA'));
    fireEvent.press(await screen.findByRole('radio', { name: 'Especialidad' }));
    expect(confirmReturn()).toBeDisabled();
    fireEvent.press(screen.getByText('Reintentar'));
    await screen.findByText('0 €');
    expect(confirmReturn()).toBeEnabled();
    expect(cases.start).not.toHaveBeenCalled();
  });

  it('does not request a return for clinic-managed, completed or non-cancellable appointments', () => {
    const props = { visible: true, mode: 'professional' as const, onClose: jest.fn() };
    const view = render(<AppointmentDetailSheet {...props} professionalSession={{ ...directorySession, origin: 'CLINIC' }} />);
    view.rerender(<AppointmentDetailSheet {...props} professionalSession={{ ...directorySession, status: 'COMPLETED' }} />);
    view.rerender(<AppointmentDetailSheet {...props} professionalSession={buildProfessionalSession()} />);
    expect(cases.eligible).not.toHaveBeenCalled();
    expect(screen.queryByLabelText('Más acciones de la cita')).toBeNull();
  });

  it('only offers the return for the eligible appointment and skips refunds without a payment', async () => {
    jest.mocked(cases.eligible).mockResolvedValueOnce({ available: true, specialistId: 'specialist' });
    const session = { ...directorySession, paymentBooking: null };
    const props = { visible: true, mode: 'professional' as const, onClose: jest.fn(), professionalSession: session };
    const view = render(<AppointmentDetailSheet {...props} />);
    await screen.findByLabelText('Más acciones de la cita');
    view.rerender(<AppointmentDetailSheet {...props} processing />);
    expect(screen.queryByLabelText('Más acciones de la cita')).toBeNull();
    view.rerender(<AppointmentDetailSheet {...props} />);
    await openDirectoryReturn();
    expect(mockGetPayment).not.toHaveBeenCalled();
    expect(screen.queryByText('Reembolso previsto')).toBeNull();
    view.rerender(<AppointmentDetailSheet {...props} professionalSession={{ ...session, id: 'other' }} />);
    expect(screen.queryByText('Devolver al Directorio HERA')).toBeNull();
    expect(screen.queryByLabelText('Más acciones de la cita')).toBeNull();
    expect(cases.start).not.toHaveBeenCalled();
  });

  it('shows the booked service snapshot for a clinic-managed appointment', () => {
    render(
      <AppointmentDetailSheet
        visible
        embedded
        mode="professional"
        professionalSession={buildProfessionalSession({
          origin: 'CLINIC',
          bookedServiceName: 'Seguimiento emocional',
          price: {
            amount: 70,
            currency: 'EUR',
            tariffName: null,
          },
        })}
        onClose={jest.fn()}
      />,
    );

    expect(screen.getByText('Servicio')).toBeTruthy();
    expect(screen.getByText('Seguimiento emocional')).toBeTruthy();
    expect(screen.queryByText('Sin tarifa')).toBeNull();
  });

  it('keeps the tariff label for a private appointment', () => {
    render(
      <AppointmentDetailSheet
        visible
        embedded
        mode="professional"
        professionalSession={buildProfessionalSession()}
        onClose={jest.fn()}
      />,
    );

    expect(screen.getByText('Tarifa')).toBeTruthy();
    expect(screen.getByText('Sesión estándar')).toBeTruthy();
    expect(screen.queryByText('Servicio')).toBeNull();
  });
  it('shows missing patient fiscal data before completion and opens the scoped billing editor', () => {
    const onClose = jest.fn();
    const issue = 'Faltan datos fiscales del paciente: NIF, Dirección fiscal.';
    render(<AppointmentDetailSheet visible embedded mode="professional" onClose={onClose}
      professionalSession={buildProfessionalSession({ invoiceCompletionIssue: issue })} />);
    expect(screen.getByText(issue)).toBeTruthy();
    fireEvent.press(screen.getByText('Completar datos'));
    expect(onClose).toHaveBeenCalled();
    expect(mockNavigate).toHaveBeenCalledWith('ClientProfile', { clientId: 'client-1', initialTab: 'summary', focusBillingEditor: true, returnAfterBillingSave: true });
  });

  it('offers professional management actions according to server permissions and blocks them while processing', () => {
    const onConfirm = jest.fn(), onCancel = jest.fn(), onReschedule = jest.fn();
    const session = buildProfessionalSession({ status: 'PENDING', actions: { canConfirm: true, canCancel: true, canComplete: false, canModifySchedule: true, canJoinVideo: false, canOpenClinicalNotes: false } });
    const props = { visible: true, embedded: true, mode: 'professional' as const, professionalSession: session, onClose: jest.fn(), onConfirm, onCancel, onReschedule };
    const view = render(<AppointmentDetailSheet {...props} />);
    fireEvent.press(view.getByText('Confirmar')); fireEvent.press(view.getByText('Rechazar'));
    expect(onConfirm).toHaveBeenCalledTimes(1); expect(onCancel).toHaveBeenCalledTimes(1);
    view.rerender(<AppointmentDetailSheet {...props} processing />);
    fireEvent.press(view.getByText('Confirmar'));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    view.rerender(<AppointmentDetailSheet {...props} professionalSession={{ ...session, status: 'CONFIRMED' }} />);
    fireEvent.press(view.getByText('Modificar horario'));
    expect(onReschedule).toHaveBeenCalledTimes(1);
    expect(view.queryByText('Confirmar')).toBeNull();
    view.rerender(<AppointmentDetailSheet {...props} professionalSession={{ ...session, origin: 'CLINIC' }} />);
    expect(view.queryByText('Confirmar')).toBeNull(); expect(view.queryByText('Rechazar')).toBeNull();
    view.rerender(<AppointmentDetailSheet {...props} professionalSession={buildProfessionalSession()} />);
    expect(view.queryByText('Cancelar cita')).toBeNull(); expect(view.queryByText('Modificar horario')).toBeNull();
  });
});
jest.mock('../../../services/packageService', () => ({ downloadPackageInvoice: jest.fn().mockResolvedValue(undefined) }));
jest.mock('../../common/alert', () => ({ useAppAlert: () => jest.fn(), showAppAlert: jest.fn() }));
