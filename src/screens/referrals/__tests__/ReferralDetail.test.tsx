import React from 'react';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { ReferralDetailView } from '../ReferralDetail';
import * as service from '../../../services/referralService';
jest.mock('../../../components/common/AnimatedPressable', () => {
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
jest.mock('../../../services/referralService', () => ({ getReferral: jest.fn(), decideReferral: jest.fn(), downloadReferralDocument: jest.fn(), uploadReferralDocument: jest.fn(), removeReferralDocument: jest.fn(), retryReferralNotifications: jest.fn(), closePrivateCare: jest.fn() }));
jest.mock('../../../services/professionalService', () => ({ getProfessionalSessionDetail: jest.fn() }));
jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({ navigate: jest.fn() }) }));
jest.mock('../../../contexts/ThemeContext', () => ({ useTheme: () => ({ theme: require('../../../constants/theme').lightTheme }) }));
jest.mock('expo-crypto', () => ({ randomUUID: () => '5f4ad245-35b1-4315-aad1-bbd149d53d50' }));
jest.mock('expo-document-picker', () => ({ getDocumentAsync: jest.fn() }));
jest.mock('../../booking/BookingScreen', () => ({ BookingScreen: () => null }));
jest.mock('../ReferralComposer', () => ({ ReferralComposer: () => null }));
const detail: service.ReferralDetail = {
  id: 'referral-1', revision: 2, purpose: 'COMPLEMENTARY', status: 'PENDING_PATIENT', role: 'PATIENT', origin: { id: 'a', name: 'Profesional A' }, recipientId: null,
  client: { id: 'patient-1', name: 'Paciente fixture' }, content: { reason: 'PREFERENCE', explanation: 'Una alternativa para ti', summary: 'Resumen exacto', needs: '', transition: '' }, documents: [],
  candidates: [{ id: 'b', publicSlug: 'profesional-b', professionalType: null, specialization: 'Psicología', pricePerSession: 80, priceCents: 8000, languagesSpoken: ['Español'], verificationStatus: 'VERIFIED', referralCapabilities: [], referralExclusions: [], user: { name: 'Profesional B' } }],
  authorizedAt: null, withdrawnAt: null, acceptedAt: null, expiresAt: '2026-09-15T12:00:00Z', careContextId: null, agreementVersionId: null, previousId: null,
  milestones: { visible: false, booked: false, attended: false }, events: [], deliveries: [],
};
describe('decisión de paciente en derivación', () => {
  beforeEach(() => { jest.resetAllMocks(); jest.mocked(service.getReferral).mockResolvedValue(detail); });
  it('separa la finalización de la derivación del cierre asistencial y permite reintentar', async () => {
    jest.mocked(service.getReferral).mockResolvedValue({...detail, role:'ORIGIN', purpose:'TRANSFER', status:'ACCEPTED'});
    jest.mocked(service.decideReferral).mockRejectedValueOnce(new Error('Error al finalizar'));
    const view = render(<ReferralDetailView id={detail.id} access={{clinicalToken:'fixture'}} onBack={jest.fn()} />);
    const menu = await view.findByLabelText('Más acciones de la derivación');
    expect(view.queryByText('Motivo de finalización')).toBeNull();
    fireEvent.press(menu);
    fireEvent.press(view.getByRole('menuitem', {name:'Cerrar mi relación asistencial'}));
    expect(view.getByText(/Cierra tu relación solo/)).toBeTruthy();
    fireEvent.press(view.getByLabelText('Cerrar'));
    expect(service.closePrivateCare).not.toHaveBeenCalled();
    fireEvent.press(menu);
    fireEvent.press(view.getByRole('menuitem', {name:'Finalizar derivación'}));
    const submit = () => view.getByRole('button', {name:'Finalizar el caso'});
    expect(submit()).toBeDisabled();
    fireEvent.press(view.getByLabelText('Motivo de finalización'));
    fireEvent.press(await view.findByText('Disponibilidad'));
    fireEvent.press(submit());
    await view.findByText('Error al finalizar');
    await act(async () => { fireEvent.press(submit()); });
    expect(view.queryByText('Motivo de finalización')).toBeNull();
    expect(service.decideReferral).toHaveBeenCalledTimes(2);
    expect(service.decideReferral).toHaveBeenLastCalledWith(detail.id,
      expect.objectContaining({ action:'FINISH', revision:2, reasonCode:'CAPACITY' }), {clinicalToken:'fixture'});
    expect(service.closePrivateCare).not.toHaveBeenCalled();
  });

  it('muestra en la cabecera los datos de recepción sin duplicarlos ni ofrecer el cierre de origen', async () => {
    jest.mocked(service.getReferral).mockResolvedValue({...detail, role:'RECIPIENT', purpose:'TRANSFER', status:'ACCEPTED',
      createdAt:'2026-10-12T10:00:00.000Z'});
    const view = render(<ReferralDetailView id={detail.id} access={{clinicalToken:'fixture'}} onBack={jest.fn()} />);
    await view.findByText(/Paciente fixture · Deriva Profesional A · 12/);
    expect(view.queryByText('Profesional que deriva')).toBeNull();
    fireEvent.press(view.getByLabelText('Más acciones de la derivación'));
    expect(view.getByRole('menuitem', {name:'Finalizar derivación'})).toBeTruthy();
    expect(view.queryByRole('menuitem', {name:'Cerrar mi relación asistencial'})).toBeNull();
  });

  it('no ofrece los cierres profesionales al paciente en una derivación aceptada', async () => {
    jest.mocked(service.getReferral).mockResolvedValue({...detail, purpose:'TRANSFER', status:'ACCEPTED'});
    const view = render(<ReferralDetailView id={detail.id} access={{}} onBack={jest.fn()} />);
    await view.findByText('Relación asistencial aceptada');
    expect(view.queryByLabelText('Más acciones de la derivación')).toBeNull();
  });

  it('registra la información al paciente antes de enviar una derivación con reparto por asistencia', async () => {
    jest.mocked(service.getReferral).mockResolvedValue({...detail,role:'ORIGIN',status:'DRAFT',economicInterest:{accrualPolicy:'ATTENDANCE_V2',originShareBps:4000,billingProfessional:'RECIPIENT'}});
    const view=render(<ReferralDetailView id="referral-1" access={{}} onBack={jest.fn()}/>);
    const send=await view.findByRole('button',{name:'Enviar al paciente'});
    expect(send.props.accessibilityState.disabled).toBe(true);
    fireEvent.press(view.getByRole('checkbox',{name:/He informado al paciente/}));
    fireEvent.press(send);
    await waitFor(()=>expect(service.decideReferral).toHaveBeenCalledWith('referral-1',expect.objectContaining({action:'SEND',patientInformed:true}),{}));
  });
  it('requires explicit adult and sharing decisions before sending the chosen recipient and revision', async () => {
    const view = render(<ReferralDetailView id="referral-1" access={{}} onBack={jest.fn()} />);
    await view.findByText('Resumen exacto');
    const authorize = view.getByRole('button', { name: 'Autorizar y enviar al elegido' });
    expect(authorize.props.accessibilityState.disabled).toBe(true);
    fireEvent.press(view.getByRole('checkbox', { name: 'Soy mayor de edad y decido por mí mismo, sin representación' }));
    fireEvent.press(view.getByRole('checkbox', { name: 'Autorizo enviar al profesional elegido la explicación, el resumen y los documentos que acabo de revisar' }));
    fireEvent.press(view.getByRole('button', { name: 'Autorizar y enviar al elegido' }));
    await waitFor(() => expect(service.decideReferral).toHaveBeenCalledWith('referral-1', expect.objectContaining({ action: 'AUTHORIZE', recipientId: 'b', revision: 2, adultAndSelfDeciding: true, coordinationAuthorized: false }), {}));
  });
  it('retains the reviewed content and choices after a recoverable mutation failure', async () => {
    jest.mocked(service.decideReferral).mockRejectedValue(new Error('Fallo recuperable'));
    const view = render(<ReferralDetailView id="referral-1" access={{}} onBack={jest.fn()} />);
    await view.findByText('Resumen exacto');
    fireEvent.press(view.getByRole('button', { name: 'Rechazar la propuesta' }));
    await view.findByText('Fallo recuperable');
    expect(view.getByText('Resumen exacto')).toBeTruthy();
    fireEvent.press(view.getByRole('button', { name: 'Rechazar la propuesta' }));
    await waitFor(() => expect(service.decideReferral).toHaveBeenCalledTimes(2));
    expect(jest.mocked(service.decideReferral).mock.calls[0][1].commandKey).toEqual(jest.mocked(service.decideReferral).mock.calls[1][1].commandKey);
  });
});
