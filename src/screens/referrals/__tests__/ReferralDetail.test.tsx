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
  id: 'referral-1', revision: 2, purpose: 'COMPLEMENTARY', channel: null, status: 'PENDING_PATIENT', role: 'PATIENT', origin: { id: 'a', name: 'Profesional A' }, recipientId: null,
  client: { id: 'patient-1', name: 'Paciente fixture' }, content: { reason: 'PREFERENCE', explanation: 'Una alternativa para ti', summary: 'Resumen exacto', needs: '', transition: '' }, documents: [],
  candidates: [{ id: 'b', publicSlug: 'profesional-b', professionalType: null, specialization: 'Psicología', pricePerSession: 80, priceCents: 8000, languagesSpoken: ['Español'], verificationStatus: 'VERIFIED', referralCapabilities: [], referralExclusions: [], user: { name: 'Profesional B' } }],
  authorizedAt: null, withdrawnAt: null, acceptedAt: null, expiresAt: '2026-09-15T12:00:00Z', careContextId: null, agreementVersionId: null, previousId: null,
  milestones: { visible: false, booked: false, attended: false }, events: [], deliveries: [],
};
describe('decisión de paciente en derivación', () => {
  beforeEach(() => { jest.resetAllMocks(); jest.mocked(service.getReferral).mockResolvedValue(detail); });
  it.each([0, 4000])('oculta el reparto al paciente incluso con respuestas anteriores (%i puntos básicos)', async originShareBps => {
    jest.mocked(service.getReferral).mockResolvedValue({...detail, purpose:'TRANSFER',
      agreementVersionId:'version', collaborationId:'private', patientInformedAt:'2026-09-10T12:00:00Z',
      economicInterest:{originShareBps,number:1,accrualPolicy:'ATTENDANCE_V2',billingProfessional:'RECIPIENT'},
      content:{...detail.content!, reason:'COMPETENCE'},
    });
    const view = render(<ReferralDetailView id={detail.id} access={{}} onBack={jest.fn()} />);
    await view.findByText('Resumen exacto');
    expect(view.queryByText(/reparto|porcentaje|comisión|acuerdo|interés económico|40\s*%|información al paciente registrada|ámbito de competencia/i)).toBeNull();
    expect(view.getByText('Profesional A te propone continuar tu atención con Profesional B.')).toBeTruthy();
    expect(view.getByText('Una alternativa para ti')).toBeTruthy();
    expect(view.getByText(/por sesión/)).toBeTruthy();
  });

  it('muestra la colaboración sin condiciones internas ni una nueva aceptación en cartera propia', async () => {
    jest.mocked(service.getReferral).mockResolvedValue({...detail, channel:'OWN', status:'ACCEPTED', recipientId:'b',
      events:[{action:'REJECT',actorType:'PROFESSIONAL',revision:1,reasonCode:'CAPACITY',reasonNote:'Nota privada',createdAt:'2026-09-10'}],
      economicInterest:{originShareBps:4000,billingProfessional:'RECIPIENT'}});
    const view = render(<ReferralDetailView id={detail.id} access={{guestSession:'guest'}} onBack={jest.fn()} />);
    await view.findByText('Profesional A y Profesional B colaboran en tu atención.');
    expect(view.queryByText(/comisión|acuerdo|económico|Nota privada|Motivo registrado|Aceptar propuesta/)).toBeNull();
    expect(view.getByRole('button',{name:'Retirar futuros intercambios'})).toBeTruthy();
    expect(view.getByRole('button',{name:'Reservar con Profesional B'})).toBeTruthy();
  });

  it('no inventa un motivo cuando no hay explicación dirigida al paciente', async () => {
    jest.mocked(service.getReferral).mockResolvedValue({...detail, content:{reason:null,explanation:'',needs:'',summary:'',transition:''}});
    const view = render(<ReferralDetailView id={detail.id} access={{}} onBack={jest.fn()} />);
    await view.findByText('Profesional A te propone que Profesional B también participe en tu atención.');
    expect(view.queryByText(/Motivo de la propuesta|Otro motivo|No se incluye un resumen clínico/)).toBeNull();
    expect(view.getByRole('button',{name:'Aceptar propuesta'})).toBeDisabled();
  });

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
    jest.mocked(service.getReferral).mockResolvedValue({...detail,role:'ORIGIN',status:'DRAFT',channel:'OWN',agreementVersionId:'version',economicInterest:{accrualPolicy:'ATTENDANCE_V2',originShareBps:4000,billingProfessional:'RECIPIENT'}});
    const view=render(<ReferralDetailView id="referral-1" access={{}} onBack={jest.fn()}/>);
    const send=await view.findByRole('button',{name:'Enviar al colaborador'});
    expect(send.props.accessibilityState.disabled).toBe(true);
    const confirmation = view.getByRole('checkbox',{name:/He informado al paciente.*precio total de la sesión.*autorización/});
    expect(confirmation).not.toHaveTextContent(/porcentaje|reparto|comisión/);
    fireEvent.press(confirmation);
    fireEvent.press(send);
    await waitFor(()=>expect(service.decideReferral).toHaveBeenCalledWith('referral-1',expect.objectContaining({action:'SEND',patientInformed:true,authorizationOnFile:true}),{}));
  });
  it.each([true, false])('bloquea el borrador del Directorio (informar del porcentaje %s)', async requiresShareDisclosure => {
    jest.mocked(service.getReferral).mockResolvedValue({...detail, role:'ORIGIN', status:'DRAFT', channel:'DIRECTORY', agreementVersionId:'version',
      economicInterest:{requiresShareDisclosure, originShareBps:4000, billingProfessional:'RECIPIENT'}});
    const view = render(<ReferralDetailView id={detail.id} access={{}} onBack={jest.fn()} />);
    expect(await view.findByText('Derivación del Directorio')).toBeTruthy();
    expect(view.queryByText('Enviar al colaborador')).toBeNull();
    expect(view.queryByText('Enviar al paciente')).toBeNull();
    expect(service.decideReferral).not.toHaveBeenCalled();
  });

  it('muestra la autorización ya dada y el reparto de la colaboración sin pedir otra aceptación al paciente', async () => {
    jest.mocked(service.getReferral).mockResolvedValue({...detail, role:'ORIGIN', channel:'OWN', status:'PENDING_RECIPIENT',
      authorizedAt:'2026-09-10T12:00:00Z', recipientId:'b', collaborationId:'agreement',
      agreement:{validFrom:'2026-08-01',validUntil:null,renewalMonths:null,reciprocal:false,settlementMode:'MONTHLY'},
      economicInterest:{originShareBps:4000,number:1,accrualPolicy:'ATTENDANCE_V2',billingProfessional:'RECIPIENT'},
    });
    const view = render(<ReferralDetailView id={detail.id} access={{}} onBack={jest.fn()} />);
    expect(await view.findByText(/Cartera propia · Envío directo/)).toBeTruthy();
    expect(view.getByText('Para el origen')).toBeTruthy();
    expect(view.getByText(/Reparto en un sentido/)).toBeTruthy();
    expect(view.queryByText(/comisión de HERA/)).toBeNull();
    expect(view.queryByText(/El paciente debe aceptar/)).toBeNull();
    expect(view.queryByText('Por derivación')).toBeNull();
  });

  it('distingue la colaboración recibida sin ofrecer cerrar el acuerdo al finalizar el caso', async () => {
    jest.mocked(service.getReferral).mockResolvedValue({...detail, role:'RECIPIENT', purpose:'COMPLEMENTARY', status:'ACCEPTED', channel:'OWN'});
    const view = render(<ReferralDetailView id={detail.id} access={{}} onBack={jest.fn()} />);
    fireEvent.press(await view.findByLabelText('Más acciones del caso'));
    expect(view.getByRole('menuitem', {name:'Finalizar caso'})).toBeTruthy();
    expect(view.queryByRole('menuitem', {name:'Cerrar mi relación asistencial'})).toBeNull();
  });

  it('bloquea la cita y el cierre durante una sustitución con devolución pendiente', async () => {
    jest.mocked(service.getReferral).mockResolvedValue({...detail, role:'RECIPIENT', status:'ACCEPTED', channel:'OWN',
      bookingBlocked:true, replacementPending:true});
    const view = render(<ReferralDetailView id={detail.id} access={{}} onBack={jest.fn()} />);
    expect(await view.findByText(/El cambio de profesional está pendiente/)).toBeTruthy();
    expect(view.queryByText('Programar primera cita')).toBeNull();
    expect(view.queryByText('Finalizar caso')).toBeNull();
  });

it('identifica como pausada una derivación aceptada que conserva sus citas', async () => {
  jest.mocked(service.getReferral).mockResolvedValue({...detail, role:'ORIGIN', status:'ACCEPTED', channel:'OWN',
    bookingBlocked:true, pauseDecision:'KEEP'});
  const view = render(<ReferralDetailView id={detail.id} access={{}} onBack={jest.fn()} />);
  expect(await view.findByText('En pausa')).toBeTruthy();
  expect(view.queryByText('Programar primera cita')).toBeNull();
});

  it('ofrece alternativas tras un rechazo sin compartir el caso automáticamente', async () => {
    jest.mocked(service.getReferral).mockResolvedValue({...detail, channel:'DIRECTORY', status:'REJECTED'});
    const view = render(<ReferralDetailView id={detail.id} access={{}} onBack={jest.fn()} />);
    expect(await view.findByRole('button',{name:'Explorar el Directorio'})).toBeTruthy();
    expect(view.queryByRole('button',{name:'Aceptar propuesta'})).toBeNull();
    expect(service.decideReferral).not.toHaveBeenCalled();
  });

  it('separa pedir información de rechazar y exige una nota antes de devolver', async () => {
    jest.mocked(service.getReferral).mockResolvedValue({...detail, role:'RECIPIENT', status:'PENDING_RECIPIENT'});
    const view = render(<ReferralDetailView id={detail.id} access={{clinicalToken:'fixture'}} onBack={jest.fn()} />);
    fireEvent.press(await view.findByRole('button',{name:'Pedir información'}));
    const submit = () => view.getByRole('button',{name:'Devolver para completar'});
    expect(submit()).toBeDisabled();
    expect(view.queryByText('Motivo del rechazo')).toBeNull();
    fireEvent.changeText(view.getByLabelText('¿Qué información necesitas?'), 'Indica la modalidad');
    await act(async () => { fireEvent.press(submit()); });
    expect(service.decideReferral).toHaveBeenCalledWith(detail.id, expect.objectContaining({
      action:'REQUEST_INFORMATION', reasonNote:'Indica la modalidad', revision:detail.revision,
    }), {clinicalToken:'fixture'});
  });

  it('requires explicit adult and sharing decisions before sending the chosen recipient and revision', async () => {
    const view = render(<ReferralDetailView id="referral-1" access={{}} onBack={jest.fn()} />);
    await view.findByText('Resumen exacto');
    expect(view.getByText('Seguimiento opcional')).toBeTruthy();
    const authorize = view.getByRole('button', { name: 'Aceptar propuesta' });
    expect(authorize.props.accessibilityState.disabled).toBe(true);
    fireEvent.press(view.getByRole('checkbox', { name: 'Soy mayor de edad y decido por mí mismo, sin representación' }));
    fireEvent.press(view.getByRole('checkbox', { name: 'Autorizo compartir con este profesional la información de esta propuesta' }));
    fireEvent.press(view.getByRole('button', { name: 'Aceptar propuesta' }));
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
