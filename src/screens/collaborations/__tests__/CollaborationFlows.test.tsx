import React from 'react';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { CollaborationAgreement, CollaborationTermsForm } from '../CollaborationAgreement';
import { ResumeAgreement, SuspendAgreementDialog } from '../AgreementPause';
import { NetworkInvitationForm } from '../NetworkInvitationForm';
import { NetworkPayments } from '../NetworkPayments';
import { NetworkStatistics } from '../NetworkStatistics';
import { CollaborationPeriods } from '../CollaborationPeriods';
import { CollaborationInvoiceForm } from '../CollaborationInvoiceForm';
import * as service from '../../../services/collaborationService';
import { openPrivateDocument } from '../../../utils/openPrivateDocument';
jest.mock('../../../contexts/AuthContext', () => ({ useAuth: () => ({ user: { name: 'Sara Martín' } }) }));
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
jest.mock('../../../components/scheduling/SchedulerCalendar', () => ({
  SchedulerCalendar: ({onSelectDate}: {onSelectDate:(day:string)=>void}) => {
    const {Button} = require('react-native');
    return <Button title="Elegir día de vigencia" onPress={() => onSelectDate('2099-01-01')} />;
  },
}));
jest.mock('../../../utils/openPrivateDocument', () => ({ openPrivateDocument: jest.fn() }));

jest.mock('../../../services/collaborationService', () => ({ getNetworkMetrics: jest.fn(), decideCollaboration: jest.fn(), decideFinance: jest.fn(), listPeriods: jest.fn(), getPeriod: jest.fn(), getConfiguration: jest.fn(), getInvoice: jest.fn(), downloadSettlement: jest.fn(), getInvoiceDefaults: jest.fn(), issueInvoice: jest.fn(), retryIssuedInvoice: jest.fn() }));
jest.mock('../../../contexts/ThemeContext', () => ({ useTheme: () => ({ theme: require('../../../constants/theme').lightTheme }) }));
jest.mock('expo-document-picker', () => ({ getDocumentAsync: jest.fn() }));
it('abre el mes del caso en Facturación con los importes de la red', async () => {
  const values: service.NetworkMetricRow = {role:'ORIGIN',month:null,patients:1,active:1,finished:0,sessions:1,generatedCents:2400,includedCents:0,settledCents:0,recipientCents:3600};
  jest.mocked(service.getNetworkMetrics).mockResolvedValue({partners:[],totals:[values],months:[{...values,month:'2026-12'}]});
  const openMonth=jest.fn();
  const view=render(<NetworkStatistics expanded referralId="case-one" onBillingMonth={openMonth}/>);
  fireEvent.press(await view.findByRole('button',{name:'Ver 2026-12 en Facturación'}));
  expect(service.getNetworkMetrics).toHaveBeenCalledWith(expect.objectContaining({referralId:'case-one'}));
  expect(openMonth).toHaveBeenCalledWith('2026-12');
});

it('conserva el signo de un ajuste y permite consultar ambos meses del gráfico', async () => {
  const values: service.NetworkMetricRow = {role:'ORIGIN',month:null,patients:1,active:1,finished:0,sessions:0,generatedCents:-400,includedCents:0,settledCents:0,recipientCents:-600};
  jest.mocked(service.getNetworkMetrics).mockResolvedValue({
    partners:[], totals:[values], months:[{...values,month:'2027-01'}, {...values,month:'2026-12',generatedCents:2400,settledCents:2400,sessions:1}]
  });
  const openMonth = jest.fn();
  const view = render(<NetworkStatistics expanded accounting onBillingMonth={openMonth}/>);
  expect(await view.findByText('Este periodo incluye ajustes negativos.')).toBeTruthy();
  expect(view.getByText(/2027-01 · 0 sesiones · -4,00/)).toBeTruthy();
  fireEvent.press(view.getByRole('button',{name:'Ver 2027-01 en Facturación'}));
  expect(openMonth).toHaveBeenCalledWith('2027-01');
  expect(view.getByRole('button',{name:'Ver 2026-12 en Facturación'})).toBeTruthy();
});

const collaboration: service.Collaboration = { id: 'agreement', revision: 1, origin: { id: 'a', name: 'Profesional A' }, recipient: { id: 'b', name: 'Profesional B' }, role: 'RECIPIENT', terminatedAt: null, terminationReason: null, deliveries: [], versions: [{ id: 'v1', number: 1, status: 'PROPOSED', templateId: 'fixture', contractText: 'Texto contractual exacto de la versión propuesta', territory: 'ES', object: 'Objeto fixture', scope: 'Servicios fixture', terminationClause: 'Fin prospectivo', sessionTypes: ['VIDEO_CALL'], originShareBps: 2000, validFrom: '2026-09-01T00:00:00Z', validUntil: null, originAcceptedAt: '2026-09-01T00:00:00Z', recipientAcceptedAt: null, responseReason: null, originIdentity: { name: 'A fixture', taxId: 'FA', address: 'A' }, recipientIdentity: null }] };
const run = jest.fn(async (_values: unknown, operation: (key: string) => Promise<unknown>) => { await operation('command-fixture'); return true; });

beforeEach(() => { jest.clearAllMocks(); });

it('abre la suspensión desde Más, separa los motivos y mantiene la revisión del acuerdo', async () => {
  const active: service.Collaboration = {...collaboration, versions:[{...collaboration.versions[0],status:'ACCEPTED'}]};
  const view = render(<CollaborationAgreement collaboration={active} busy={false} run={run} />);
  const menu = view.getByLabelText('Más acciones del acuerdo');
  expect(view.queryByLabelText('Motivo de suspensión')).toBeNull();
  fireEvent.press(menu);
  expect(view.queryByText('Proponer nueva versión')).toBeNull();
  fireEvent.press(view.getByRole('menuitem', { name:'Finalizar colaboración económica' }));
  fireEvent.changeText(view.getByLabelText('Motivo y cumplimiento de la cláusula aceptada'), 'Cierre');
  fireEvent.press(view.getByLabelText('Cerrar'));
  expect(service.decideCollaboration).not.toHaveBeenCalled();
  fireEvent.press(menu);
  fireEvent.press(view.getByRole('menuitem', { name:'Suspender nuevas derivaciones' }));
  const submit = view.getByRole('button', { name:'Suspender nuevas derivaciones' });
  expect(submit).toBeDisabled();
  fireEvent.changeText(view.getByLabelText('Motivo de suspensión'), 'Pausa');
  await act(async () => { fireEvent.press(submit); });
  expect(view.queryByLabelText('Motivo de suspensión')).toBeNull();
  expect(service.decideCollaboration).toHaveBeenCalledWith('agreement', {action:'SUSPEND',revision:1,reason:'Pausa'}, 'command-fixture');
});

it('exige elegir el sentido y conserva el acuerdo seleccionado si se actualiza la ficha', async () => {
  const options = [{ id: 'out', revision: 3, outgoing: true }, { id: 'in', revision: 9, outgoing: false }];
  const props = { partner: 'María', busy: false, run, onClose: jest.fn() };
  const screen = render(<SuspendAgreementDialog {...props} agreements={options} />);
  const submit = () => screen.getByRole('button', { name: 'Suspender nuevas derivaciones' });
  fireEvent.changeText(screen.getByLabelText('Motivo de suspensión'), 'Agenda completa');
  expect(submit()).toBeDisabled();
  fireEvent.press(screen.getByRole('radio', { name: 'María te deriva pacientes' }));
  screen.rerender(<SuspendAgreementDialog {...props} agreements={[options[0]]} />);
  await act(async () => { fireEvent.press(submit()); });
  expect(service.decideCollaboration).toHaveBeenCalledWith('in', { action: 'SUSPEND', revision: 9, reason: 'Agenda completa' }, 'command-fixture');
  expect(props.onClose).toHaveBeenCalledTimes(1);
});

it('muestra la espera al solicitante y reserva la confirmación a la otra parte', async () => {
  const props = { id: 'out', revision: 5, partner: 'María', busy: false, run };
  const screen = render(<ResumeAgreement {...props} request="SELF" />);
  expect(screen.getByText(/Pendiente de la respuesta de María/)).toBeTruthy();
  expect(screen.queryByRole('button')).toBeNull();
  screen.rerender(<ResumeAgreement {...props} request="PARTNER" />);
  await act(async () => { fireEvent.press(screen.getByRole('button', { name: 'Confirmar reactivación' })); });
  expect(service.decideCollaboration).toHaveBeenCalledWith('out', { action: 'RESUME', revision: 5 }, 'command-fixture');
});

it('shows scheduled termination and lets its initiator cancel with the current cutoff', async () => {
  const cutoff = '2099-10-01T00:00:00Z';
  const view = render(<CollaborationAgreement collaboration={{ ...collaboration, role: 'ORIGIN', terminatedAt: cutoff, terminatedBy: 'a' }} busy={false} run={run} />);
  expect(view.getByText('Finalización programada')).toBeTruthy();
  expect(view.queryByText('Colaboración finalizada')).toBeNull();
  fireEvent.press(view.getByRole('button', { name: 'Cambiar o cancelar finalización' }));
  fireEvent.changeText(view.getByLabelText('Motivo del cambio'), 'Continuamos con el acuerdo');
  fireEvent.press(view.getByRole('button', { name: 'Cancelar finalización programada' }));
  await waitFor(() => expect(service.decideCollaboration).toHaveBeenCalledWith('agreement', { action: 'CANCEL_TERMINATION', expectedCutOff: cutoff, reason: 'Continuamos con el acuerdo' }, 'command-fixture'));
});

it('does not offer changing the other professional’s cutoff', () => {
  const view = render(<CollaborationAgreement collaboration={{ ...collaboration, terminatedAt: '2099-10-01T00:00:00Z', terminatedBy: 'a' }} busy={false} run={run} />);
  expect(view.queryByRole('button', { name: 'Cambiar o cancelar finalización' })).toBeNull();
  expect(view.getByText(/fue comunicada por tu colaborador/)).toBeTruthy();
});

it('updates a scheduled termination to finalized when the cutoff arrives', () => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date('2026-09-09T10:00:00Z'));
  const view = render(<CollaborationAgreement collaboration={{ ...collaboration, terminatedAt: '2026-09-09T10:00:01Z', terminatedBy: 'a' }} busy={false} run={run} />);
  expect(view.getByText('Finalización programada')).toBeTruthy();
  act(() => { jest.advanceTimersByTime(1100); });
  expect(view.getByText('Colaboración finalizada')).toBeTruthy();
  view.unmount();
  jest.useRealTimers();
});

it('offers a new agreement after termination and reopens an existing successor', () => {
  const onOpen = jest.fn();
  const ended = { ...collaboration, role: 'ORIGIN' as const, terminatedAt: '2020-10-01T00:00:00Z', terminatedBy: 'a' };
  const view = render(<CollaborationAgreement collaboration={ended} busy={false} run={run} onOpen={onOpen} />);
  expect(view.getByRole('button', { name: 'Volver a colaborar' })).toBeTruthy();
  expect(view.queryByRole('button', { name: 'Cambiar o cancelar finalización' })).toBeNull();
  view.rerender(<CollaborationAgreement collaboration={{ ...ended, successorId: 'new-agreement' }} busy={false} run={run} onOpen={onOpen} />);
  fireEvent.press(view.getByRole('button', { name: 'Abrir nuevo acuerdo' }));
  expect(onOpen).toHaveBeenCalledWith('new-agreement');
});

it('generates an invoice without uploading a PDF after fiscal review', async () => {
  jest.mocked(service.getInvoiceDefaults).mockResolvedValue({ issuerName: 'A fiscal', issuerTaxId: 'A', issuerAddress: 'Dirección A', recipientName: 'B fiscal', recipientTaxId: 'B', recipientAddress: 'Dirección B', vatRate: 21 });
  const onDone = jest.fn();
  const view = render(<CollaborationInvoiceForm generate collaboration={{ ...collaboration, role: 'ORIGIN' }} period={periodWithInvoice(null)} busy={false} run={run} onDone={onDone} onCancel={jest.fn()} />);
  await view.findByDisplayValue('A fiscal');
  expect(view.queryByLabelText('Número de factura')).toBeNull();
  expect(view.queryByRole('button', { name: 'Seleccionar PDF privado' })).toBeNull();
  const button = () => view.getByRole('button', { name: 'Emitir factura y generar PDF' });
  expect(button().props.accessibilityState.disabled).toBe(true);
  fireEvent.changeText(view.getByLabelText('Retención según la factura, o motivo por el que no procede'), 'Sin retención para este ejemplo');
  fireEvent.press(view.getByRole('checkbox', { name: 'He revisado los datos, impuestos y retenciones y quiero emitir esta factura' }));
  fireEvent.press(button());
  await waitFor(() => expect(service.issueInvoice).toHaveBeenCalledWith('agreement', expect.objectContaining({ baseCents: 800, taxCents: 168, payableCents: 968, issuerName: 'A fiscal', recipientName: 'B fiscal' }), 'command-fixture'));
  expect(onDone).toHaveBeenCalled();
});

const payable = {
  balanceCents: 2400, confirmedReceivedCents: 0, pendingDeclaredCents: 0, blockedReason: null,
  invoices: [{ invoiceId: 'inv-1', invoiceNumber: 'RED-101', periodId: 'p1', month: '2026-12', availableCents: 2400, pendingCents: 0 }],
};
const profileProps = {
  collaborationId: 'agreement', isOrigin: true, payments: payable, busy: false, run,
  onReview: jest.fn(), onRefresh: jest.fn(async () => {}),
};

it.each([true, false])('registra el pago externo desde la ficha según la parte del acuerdo (origen %s)', async isOrigin => {
  const view = render(<NetworkPayments {...profileProps} isOrigin={isOrigin} />);
  const open = isOrigin ? 'Registrar cobro recibido' : 'Declarar transferencia realizada';
  fireEvent.press(view.getByRole('button', { name: open }));
  fireEvent.changeText(view.getByLabelText(isOrigin ? 'Importe cobrado (€)' : 'Importe de la transferencia externa (€)'), '10,50');
  fireEvent.changeText(view.getByLabelText('Referencia de la transferencia'), 'Bizum 001');
  fireEvent.press(view.getByRole('button', { name: isOrigin ? 'Guardar cobro' : 'Guardar pago' }));
  await waitFor(() => expect(profileProps.onRefresh).toHaveBeenCalledTimes(1));
  expect(service.decideFinance).toHaveBeenCalledWith('agreement', expect.objectContaining({
    action: isOrigin ? 'RECORD_RECEIPT' : 'DECLARE_TRANSFER', invoiceId: 'inv-1', expectedAvailableCents: 2400, amountCents: 1050, reference: 'Bizum 001',
  }), 'command-fixture');
  expect(view.queryByLabelText('Referencia de la transferencia')).toBeNull();
});

it('impide reenviar un parcial si el saldo ha cambiado mientras se editaba', () => {
  const view = render(<NetworkPayments {...profileProps} />);
  fireEvent.press(view.getByRole('button', { name: 'Registrar cobro recibido' }));
  fireEvent.changeText(view.getByLabelText('Importe cobrado (€)'), '10');
  fireEvent.changeText(view.getByLabelText('Referencia de la transferencia'), 'Bizum');
  const payments = { ...payable, pendingDeclaredCents: 1000, balanceCents: 1400,
    invoices: [{ ...payable.invoices[0], availableCents: 1400, pendingCents: 1000 }] };
  view.rerender(<NetworkPayments {...profileProps} payments={payments} />);
  expect(view.getByText(/El saldo ha cambiado/)).toBeTruthy();
  expect(view.getByRole('button', { name: 'Guardar cobro' }).props.accessibilityState.disabled).toBe(true);
  expect(service.decideFinance).not.toHaveBeenCalled();
  fireEvent.changeText(view.getByLabelText('Importe cobrado (€)'), '14');
  expect(view.queryByText(/El saldo ha cambiado/)).toBeNull();
  expect(view.getByRole('button', { name: 'Guardar cobro' }).props.accessibilityState.disabled).toBe(false);
});

it('abre el período de un pago declarado sin ofrecer un segundo cobro', () => {
  const payments = { ...payable, pendingDeclaredCents: 2400, balanceCents: 0,
    invoices: [{ ...payable.invoices[0], availableCents: 0, pendingCents: 2400 }] };
  const view = render(<NetworkPayments {...profileProps} payments={payments} />);
  expect(view.queryByRole('button', { name: 'Registrar cobro recibido' })).toBeNull();
  fireEvent.press(view.getByRole('button', { name: 'Revisar pago recibido' }));
  expect(profileProps.onReview).toHaveBeenCalledWith('p1');
  expect(service.decideFinance).not.toHaveBeenCalled();
});

it('remite a la liquidación bloqueada para que se revise antes de registrar un pago', () => {
  const view = render(<NetworkPayments {...profileProps}
    payments={{ ...payable, invoices: [], blockedReason: 'PENDING_ADJUSTMENTS', reviewPeriodId: 'adjustment' }} />);
  expect(view.queryByRole('button', { name: 'Registrar cobro recibido' })).toBeNull();
  fireEvent.press(view.getByRole('button', { name: 'Revisar liquidación' }));
  expect(profileProps.onReview).toHaveBeenCalledWith('adjustment');
});

it('al cancelar o cambiar la factura no reutiliza los datos de otro cobro', () => {
  const view = render(<NetworkPayments {...profileProps} />);
  const open = () => fireEvent.press(view.getByRole('button', { name: 'Registrar cobro recibido' }));
  open();
  fireEvent.changeText(view.getByLabelText('Referencia de la transferencia'), 'Referencia A');
  fireEvent.press(view.getByRole('button', { name: 'Cancelar' }));
  open();
  expect(view.queryByDisplayValue('Referencia A')).toBeNull();
  const next = { ...payable.invoices[0], invoiceId: 'inv-2', invoiceNumber: 'RED-102' };
  view.rerender(<NetworkPayments {...profileProps} payments={{ ...payable, invoices: [next] }} />);
  expect(view.queryByLabelText('Referencia de la transferencia')).toBeNull();
  expect(service.decideFinance).not.toHaveBeenCalled();
});

it('allows A to record a manual receipt and shows the paid state after refresh', async () => {
  const detail = periodWithInvoice(null);
  jest.mocked(service.listPeriods).mockResolvedValue({ items: [detail], hasMore: false });
  jest.mocked(service.getPeriod).mockResolvedValue(detail);
  const view = render(<CollaborationPeriods collaboration={{ ...collaboration, role: 'ORIGIN' }} busy={false} run={run} />);
  fireEvent.press(await view.findByRole('button', { name: 'Revisar liquidación y documentos' }));
  await view.findByRole('button', { name: 'Registrar cobro recibido' });
  fireEvent.changeText(view.getByLabelText('Importe cobrado (€)'), '16');
  fireEvent.changeText(view.getByLabelText('Referencia de la transferencia'), 'Cobro recibido por transferencia');
  jest.mocked(service.getPeriod).mockResolvedValue({ ...detail, invoices: [{ ...detail.invoices[0], transfers: [{ id: 'transfer', amountCents: 1600, status: 'CONFIRMED', reference: 'Cobro recibido por transferencia', transferredAt: '2026-09-09T00:00:00Z', confirmedAt: '2026-09-09T00:00:00Z', responseReason: null }] }], transferBalance: { ...detail.transferBalance!, availableToDeclareCents: 0 } });
  fireEvent.press(view.getByRole('button', { name: 'Registrar cobro recibido' }));
  await waitFor(() => expect(service.decideFinance).toHaveBeenCalledWith('agreement', expect.objectContaining({ action: 'RECORD_RECEIPT', amountCents: 1600 }), 'command-fixture'));
  expect(await view.findByText('Pagada')).toBeTruthy();
});

it('recovers a failed generated PDF from the period after reloading', async () => {
  const detail = periodWithInvoice(null);
  const failed = { ...detail, invoices: [{ ...detail.invoices[0], generatedInHera: true, status: 'FAILED' as const }] };
  jest.mocked(service.listPeriods).mockResolvedValue({ items: [failed], hasMore: false });
  jest.mocked(service.getPeriod).mockResolvedValue(failed);
  const view = render(<CollaborationPeriods collaboration={{ ...collaboration, role: 'ORIGIN' }} busy={false} run={run} />);
  fireEvent.press(await view.findByRole('button', { name: 'Revisar liquidación y documentos' }));
  fireEvent.press(await view.findByRole('button', { name: 'Reintentar generación del PDF' }));
  await waitFor(() => expect(service.retryIssuedInvoice).toHaveBeenCalledWith('agreement', 'invoice'));
});

it.each(['ORIGIN', 'RECIPIENT'] as const)('downloads the generated settlement for %s', async role => {
  const detail = periodWithInvoice(null);
  jest.mocked(service.listPeriods).mockResolvedValue({ items: [detail], hasMore: false });
  jest.mocked(service.getPeriod).mockResolvedValue(detail);
  const bytes = new ArrayBuffer(8);
  jest.mocked(service.downloadSettlement).mockResolvedValue(bytes);
  const view = render(<CollaborationPeriods collaboration={{ ...collaboration, role }} busy={false} run={run} />);
  fireEvent.press(await view.findByRole('button', { name: 'Revisar liquidación y documentos' }));
  fireEvent.press(await view.findByRole('button', { name: 'Descargar liquidación PDF' }));
  await waitFor(() => expect(service.downloadSettlement).toHaveBeenCalledWith('agreement', 'period'));
  await waitFor(() => expect(openPrivateDocument).toHaveBeenCalledWith(bytes, 'settlement-period', 'liquidacion-2026-09.pdf', 'application/pdf'));
});

it('envía una propuesta completa en tres pasos y conserva las condiciones al corregir el correo', async () => {
  jest.mocked(service.getConfiguration).mockResolvedValue([{territory:'ES', professions:['PSYCHOLOGIST_HEALTH'],templateId:'ES-V1',flexibleTerms:true,contractText:'Texto contractual que deben aceptar ambos profesionales.'}]);
  const send = jest.fn().mockResolvedValue(undefined);
  const view = render(<NetworkInvitationForm onInvite={send} onCancel={jest.fn()} busy={false} notice={null} />);
  const next = () => view.getByRole('button',{name:'Definir acuerdo de colaboración →'});
  const fill = (label:string,value:string) => fireEvent.changeText(view.getByLabelText(label),value);
  expect(next().props.accessibilityState.disabled).toBe(true);
  fill('Nombre','Nora');
  fill('Apellidos','Soto');
  fill('Correo profesional','correo no válido');
  expect(next().props.accessibilityState.disabled).toBe(true);
  fill('Correo profesional','nora@example.invalid');
  expect(view.queryByText(/invitación|condiciones opcionales|orientativas|completar su perfil/i)).toBeNull();
  fireEvent.press(next());
  await view.findByText('Tipo de colaboración');
  expect(view.queryByText(/También me interesa recibir|Revisar invitación/)).toBeNull();
  const review = () => fireEvent.press(view.getByRole('button',{name:'Revisar acuerdo'}));
  const confirm = () => fireEvent.press(view.getByRole('checkbox',{name:/Actúo como profesional/}));
  const submit = () => view.getByRole('button',{name:'Enviar propuesta'});
  review();
  expect(view.queryByText('Enviar propuesta')).toBeNull();
  expect(send).not.toHaveBeenCalled();
  fill('Mi comisión por derivación (%)','0');
  expect(view.getByLabelText('Su parte por atención (%)').props.value).toBe('100');
  fill('Objeto real de la colaboración','Atención por disponibilidad');
  fill('Alcance de los servicios','Consultas individuales');
  fireEvent.press(view.getByRole('button',{name:'Volver'}));
  fill('Correo profesional','nora.soto@example.invalid');
  fireEvent.press(next());
  await view.findByText('Tipo de colaboración');
  expect(view.getByLabelText('Mi comisión por derivación (%)').props.value).toBe('0');
  fill('Condiciones adicionales (opcional)','Pago en 15 días naturales.');
  review();
  expect(view.getByText('Acuerdo privado entre Sara Martín y Nora Soto')).toBeTruthy();
  expect(view.getByText(/Solo los dos profesionales son parte del acuerdo/)).toBeTruthy();
  expect(view.getByText('Pago en 15 días naturales.')).toBeTruthy();
  expect(view.getByText(/Al enviar la propuesta aceptas sus condiciones/)).toBeTruthy();
  expect(submit().props.accessibilityState.disabled).toBe(true);
  confirm();
  fireEvent.press(submit());
  await waitFor(()=>expect(send).toHaveBeenCalledWith(
    expect.objectContaining({email:'nora.soto@example.invalid'}),
    expect.objectContaining({originShareBps:0, autonomousAndAuthorized:true, scope:'Consultas individuales', additionalConditions:'Pago en 15 días naturales.'}),
  ));
  expect(send).toHaveBeenCalledTimes(1);
});

it.each(['Recibir pacientes','Bidireccional'])('revisa el fijo sin enviar una propuesta incompleta · %s', async label => {
  jest.mocked(service.getConfiguration).mockResolvedValue([{territory:'ES', professions:['PSYCHOLOGIST_HEALTH'],
    flexibleTerms:true, templateId:'ES-V6', contractText:'Contrato vigente', accrualPolicy:'ATTENDANCE_V2'}]);
  const send = jest.fn().mockResolvedValue(undefined);
  const view = render(<NetworkInvitationForm onInvite={send} onCancel={jest.fn()} busy={false} notice={null} />);
  const fill = (name:string, value:string) => fireEvent.changeText(view.getByLabelText(name),value);
  const button = (name:string) => fireEvent.press(view.getByRole('button',{name}));
  fill('Nombre','Nora'); fill('Apellidos','Soto'); fill('Correo profesional','nora@example.invalid');
  button('Definir acuerdo de colaboración →');
  fireEvent.press(await view.findByRole('radio',{name:label}));
  fireEvent.press(view.getByRole('radio',{name:'Importe fijo por sesión'}));
  fill('Objeto real de la colaboración','Atención por disponibilidad');
  fill('Alcance de los servicios','Consultas individuales');
  const field = 'Importe por sesión para quien atiende (€)';
  for(const amount of ['0','-1','40,005','1000001']) {
    fill(field,amount);
    button('Revisar acuerdo');
    expect(view.getByText(/Indica un importe fijo positivo/)).toBeTruthy();
    expect(send).not.toHaveBeenCalled();
  }
  fill(field,'40,25');
  button('Revisar acuerdo');
  expect(view.getByText(/Quien deriva no aporta la diferencia/)).toBeTruthy();
  const confirm = () => fireEvent.press(view.getByRole('checkbox',{name:/Actúo como profesional/}));
  confirm();
  button('Volver');
  expect(view.getByLabelText(field).props.value).toBe('40,25');
  button('Revisar acuerdo');
  expect(view.getByRole('button',{name:'Enviar propuesta'}).props.accessibilityState.disabled).toBe(true);
  confirm();
  button('Enviar propuesta');
  await waitFor(()=>expect(send).toHaveBeenCalledWith(expect.anything(),expect.objectContaining({
    fixedFeeCents:4025, originShareBps:0, proposalDirection:label==='Bidireccional'?'BOTH':'RECEIVE',
  })));
});

it('uses Spain and the current exact contract, and requires renewed acceptance after changing the percentage', async () => {
  const template = { territory: 'ES', professions: ['PSYCHOLOGIST_HEALTH'], templateId: 'ES-V1', contractText: 'Contrato completo vigente de la colaboración en España para esta prueba.' };
  jest.mocked(service.getConfiguration).mockResolvedValue([template]);
  const submit = jest.fn().mockResolvedValue(undefined);
  const view = render(<CollaborationTermsForm busy={false} onSubmit={submit} onCancel={jest.fn()} />);
  await view.findByText('Acuerdo entre profesionales');
  expect(view.queryByLabelText('Territorio (código de país)')).toBeNull();
  fireEvent.press(view.getByRole('button', { name: 'Leer contrato completo' }));
  expect(view.getByText(template.contractText)).toBeTruthy();
  fireEvent.changeText(view.getByLabelText('Objeto real de la colaboración'), 'Continuidad de la atención');
  fireEvent.changeText(view.getByLabelText('Alcance de los servicios'), 'Consultas individuales online');
  fireEvent.press(view.getByRole('radio',{name:'Por periodo'}));
  fireEvent.press(view.getByRole('button',{name:'Último día de vigencia'}));
  fireEvent.press(view.getByText('Elegir día de vigencia'));
  const accept = () => fireEvent.press(view.getByRole('checkbox', { name: 'Actúo como profesional autónomo habilitado en el territorio indicado y acepto el texto contractual y estas condiciones' }));
  fireEvent.changeText(view.getByLabelText('Mi comisión por derivación (%)'), '20');
  expect(view.queryByText('Continuar a revisión')).toBeNull();
  accept();
  fireEvent.changeText(view.getByLabelText('Mi comisión por derivación (%)'), '15');
  expect(view.getByRole('button', { name: 'Proponer estas condiciones' }).props.accessibilityState.disabled).toBe(true);
  accept();
  fireEvent.press(view.getByRole('button', { name: 'Proponer estas condiciones' }));
  await waitFor(() => expect(submit).toHaveBeenCalledWith(expect.objectContaining({ territory: 'ES', templateId: template.templateId, contractText: template.contractText, originShareBps: 1500, autonomousAndAuthorized: true })));
});

it('keeps submission unavailable after contract loading fails and recovers on retry', async () => {
  jest.mocked(service.getConfiguration).mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce([{ territory: 'ES', professions: ['PSYCHOLOGIST_HEALTH'], templateId: 'recovered', contractText: 'Contrato recuperado' }]);
  const view = render(<CollaborationTermsForm busy={false} onSubmit={jest.fn()} onCancel={jest.fn()} />);
  await view.findByText('No se pudo cargar el texto contractual vigente. Reintenta la consulta.');
  expect(view.getByRole('button', { name: 'Proponer estas condiciones' }).props.accessibilityState.disabled).toBe(true);
  fireEvent.press(view.getByRole('button', { name: 'Reintentar consulta del texto' }));
  await view.findByRole('button', { name: 'Leer contrato completo' });
  expect(view.queryByText('No se pudo cargar el texto contractual vigente. Reintenta la consulta.')).toBeNull();
});

const periodWithInvoice = (blockedReason: service.CollaborationTransferBalance['blockedReason']): service.CollaborationPeriodDetail => ({
  id: 'period', month: '2026-09', status: 'CLOSED', revision: 7, amountCents: 1600, discrepancy: null,
  entries: [], hasMore: false, documentable: { baseCents: 800, offsetCents: 800, totalClosedCents: 800, documentedElsewhereCents: 0 },
  invoices: [{ id: 'invoice', number: 1, status: 'ACCEPTED', originalId: null, invoiceNumber: 'Fixture-1', issuedAt: '2026-09-01T00:00:00Z', baseCents: 1600, taxCents: 0, withholdingCents: 0, payableCents: 1600, fileName: 'fixture.pdf', responseReason: null, transfers: [] }],
  transferBalance: { closedBaseCents: 800, documentedBaseCents: 1600, pendingNegativeBaseCents: 0, documentedPayableCents: 1600, confirmedReceivedCents: 0, pendingDeclaredCents: 0, balanceCents: 1600, availableToDeclareCents: blockedReason ? 0 : 1600, blockedReason, reviewPeriods: [{ id: 'adjustment', month: '2026-10' }] },
});

it.each(['PENDING_ADJUSTMENTS', 'INVOICE_CORRECTION_REQUIRED', 'INVOICE_REVIEW_PENDING'] as const)('explains %s and prevents transfer entry without hiding historical invoice totals', async blockedReason => {
  const detail = periodWithInvoice(blockedReason);
  jest.mocked(service.listPeriods).mockResolvedValue({ items: [detail], hasMore: false });
  jest.mocked(service.getPeriod).mockResolvedValue(detail);
  const view = render(<CollaborationPeriods collaboration={collaboration} busy={false} run={run} />);
  fireEvent.press(await view.findByRole('button', { name: 'Revisar liquidación y documentos' }));
  expect(await view.findByText('Revisa los ajustes antes de registrar otro pago')).toBeTruthy();
  expect(view.queryByRole('button', { name: 'Declarar transferencia realizada' })).toBeNull();
  expect(view.getByText(/Total del documento/)).toBeTruthy();
  fireEvent.press(view.getByRole('button', { name: 'Revisar periodo 2026-10' }));
  await waitFor(() => expect(service.getPeriod).toHaveBeenCalledWith('agreement', 'adjustment', 0));
});

it('offers the existing correction upload to A and restores B transfer entry after refresh', async () => {
  const detail = periodWithInvoice('INVOICE_CORRECTION_REQUIRED');
  jest.mocked(service.listPeriods).mockResolvedValue({ items: [detail], hasMore: false });
  jest.mocked(service.getPeriod).mockResolvedValue(detail);
  const origin = render(<CollaborationPeriods collaboration={{ ...collaboration, role: 'ORIGIN' }} busy={false} run={run} />);
  fireEvent.press(await origin.findByRole('button', { name: 'Revisar liquidación y documentos' }));
  expect(await origin.findByRole('button', { name: 'Adjuntar factura externa o nueva versión' })).toBeTruthy();
  origin.unmount();
  const view = render(<CollaborationPeriods collaboration={collaboration} busy={false} run={run} />);
  fireEvent.press(await view.findByRole('button', { name: 'Revisar liquidación y documentos' }));
  await view.findByText('Revisa los ajustes antes de registrar otro pago');
  jest.mocked(service.getPeriod).mockResolvedValue(periodWithInvoice(null));
  fireEvent.press(view.getByRole('button', { name: 'Actualizar' }));
  expect(await view.findByRole('button', { name: 'Declarar transferencia realizada' })).toBeTruthy();
  expect(view.queryByText('Revisa los ajustes antes de registrar otro pago')).toBeNull();
});

it('refreshes a concurrent transfer rejection and retains the entered reference and amount for recovery', async () => {
  jest.mocked(service.listPeriods).mockResolvedValue({ items: [periodWithInvoice(null)], hasMore: false });
  jest.mocked(service.getPeriod).mockResolvedValue(periodWithInvoice(null));
  const view = render(<CollaborationPeriods collaboration={collaboration} busy={false} run={run} />);
  fireEvent.press(await view.findByRole('button', { name: 'Revisar liquidación y documentos' }));
  await view.findByRole('button', { name: 'Declarar transferencia realizada' });
  fireEvent.changeText(view.getByLabelText('Importe de la transferencia externa (€)'), '8');
  fireEvent.changeText(view.getByLabelText('Referencia de la transferencia'), 'Referencia conservada');
  jest.mocked(service.decideFinance).mockRejectedValueOnce(new Error('TRANSFER_DOCUMENTS_OUTDATED'));
  run.mockImplementationOnce(async (_values, operation) => { try { await operation('command-fixture'); return true; } catch { return false; } });
  jest.mocked(service.getPeriod).mockResolvedValue(periodWithInvoice('INVOICE_CORRECTION_REQUIRED'));
  fireEvent.press(view.getByRole('button', { name: 'Declarar transferencia realizada' }));
  await view.findByText('Revisa los ajustes antes de registrar otro pago');
  expect(service.decideFinance).toHaveBeenCalledWith('agreement', expect.objectContaining({ action: 'DECLARE_TRANSFER', amountCents: 800, reference: 'Referencia conservada' }), 'command-fixture');
  jest.mocked(service.getPeriod).mockResolvedValue(periodWithInvoice(null));
  fireEvent.press(view.getByRole('button', { name: 'Actualizar' }));
  await view.findByRole('button', { name: 'Declarar transferencia realizada' });
  expect(view.getByDisplayValue('Referencia conservada')).toBeTruthy();
  expect(view.getByDisplayValue('8')).toBeTruthy();
});
it('lets the recipient ask for changes without rejecting or signing and shows the request to the origin', async () => {
  const view = render(<CollaborationAgreement collaboration={collaboration} busy={false} run={run} />);
  fireEvent.press(view.getByText('Solicitar modificaciones'));
  expect(view.queryByText('Aceptar acuerdo')).toBeNull();
  fireEvent.changeText(view.getByLabelText(/Qué quieres que revise/), 'Revisar el reparto');
  fireEvent.press(view.getByText('Enviar solicitud'));
  await waitFor(() => expect(service.decideCollaboration).toHaveBeenCalledWith('agreement', {
    action:'REQUEST_CHANGES', versionId:'v1', revision:1, reason:'Revisar el reparto',
  }, 'command-fixture'));
  view.rerender(<CollaborationAgreement collaboration={{...collaboration, role:'ORIGIN', revision:2,
    changeRequest:{versionId:'v1',kept:false,reason:'Revisar el reparto'}}} busy={false} run={run} />);
  expect(view.getByText('Revisar el reparto')).toBeTruthy();
  fireEvent.press(view.getByText('Mantener condiciones'));
  await waitFor(() => expect(service.decideCollaboration).toHaveBeenCalledWith('agreement', {
    action:'KEEP_TERMS', versionId:'v1', revision:2,
  }, 'command-fixture'));
});
it('removes both responses when an open proposal expires', () => {
  jest.useFakeTimers();
  try {
    const v = {...collaboration.versions[0], validUntil:new Date(Date.now()+1000).toISOString()};
    const view = render(<CollaborationAgreement collaboration={{ ...collaboration, versions:[v] }} busy={false} run={run} />);
    expect(view.getByText('Aceptar acuerdo')).toBeTruthy();
    act(() => { jest.advanceTimersByTime(1200); });
    expect(view.getByText('Propuesta caducada')).toBeTruthy();
    expect(view.queryByText('Aceptar acuerdo')).toBeNull();
    expect(view.queryByText('Rechazar acuerdo')).toBeNull();
    expect(view.queryByText('Solicitar modificaciones')).toBeNull();
  } finally { jest.useRealTimers(); }
});
it('signs the first agreement with one explicit decision and no separate network action', async () => {
  const view = render(<CollaborationAgreement collaboration={{...collaboration,proposalLink:'first-offer'}} busy={false} run={run}/>);
  expect(view.getByText('Acuerdo privado entre A fixture y Profesional B')).toBeTruthy();
  expect(view.getByText(/sin negociar ni aprobar las condiciones/)).toBeTruthy();
  expect(view.getByText(/firmas el acuerdo con A fixture/)).toBeTruthy();
  fireEvent.press(view.getByRole('button',{name:'Mostrar contrato completo'}));
  expect(view.getByText(collaboration.versions[0].contractText).props.selectable).toBe(true);
  expect(view.queryByText(/Unirme|Aceptar incorporación/)).toBeNull();
  expect(view.getByText('Solicitar modificaciones')).toBeTruthy();
  expect(view.getByText('Rechazar acuerdo')).toBeTruthy();
  expect(view.getByRole('button',{name:'Aceptar acuerdo'}).props.accessibilityState.disabled).toBe(true);
  fireEvent.press(view.getByRole('checkbox',{name:/Soy autónomo habilitado/}));
  expect(service.decideCollaboration).not.toHaveBeenCalled();
  fireEvent.press(view.getByRole('button',{name:'Aceptar acuerdo'}));
  await waitFor(()=>expect(service.decideCollaboration).toHaveBeenCalledWith('agreement',{action:'ACCEPT_VERSION',versionId:'v1',autonomousAndAuthorized:true},'command-fixture'));
  expect(service.decideCollaboration).toHaveBeenCalledTimes(1);
});

it('muestra las dos identidades y el texto que se aceptaron aunque cambie el perfil', () => {
  const signed: service.CollaborationVersion = {
    ...collaboration.versions[0], status:'ACCEPTED', recipientAcceptedAt:'2026-09-02T00:00:00Z',
    recipientIdentity:{name:'B al firmar',taxId:'FB',address:'B'}, contractText:'Contrato histórico de ambos',
  };
  const view = render(<CollaborationAgreement collaboration={{...collaboration,versions:[signed]}} busy={false} run={run}/>);
  expect(view.getByText('Acuerdo privado entre A fixture y B al firmar')).toBeTruthy();
  fireEvent.press(view.getByRole('button',{name:'Mostrar contrato completo'}));
  expect(view.getByText(signed.contractText)).toBeTruthy();
  expect(view.queryByText('Aceptar acuerdo')).toBeNull();
});

it('confirma el fijo y el sentido que el especialista ha revisado al firmar', async () => {
  const version = {...collaboration.versions[0], proposalDirection:'BOTH' as const, originShareBps:0, fixedFeeCents:4025};
  const view = render(<CollaborationAgreement collaboration={{...collaboration,proposalLink:'first-offer',versions:[version]}} busy={false} run={run}/>);
  expect(view.getByText('Hasta 40,25 €')).toBeTruthy();
  fireEvent.press(view.getByRole('checkbox',{name:/Soy autónomo habilitado/}));
  fireEvent.press(view.getByRole('button',{name:'Aceptar acuerdo'}));
  await waitFor(() => expect(service.decideCollaboration).toHaveBeenCalledWith('agreement', {
    action:'ACCEPT_VERSION',versionId:'v1',autonomousAndAuthorized:true,proposalDirection:'BOTH',fixedFeeCents:4025,
  }, 'command-fixture'));
});

it('requires B to accept the exact visible contract version explicitly', async () => {
  const view = render(<CollaborationAgreement collaboration={collaboration} busy={false} run={run} />);
  expect(view.getByText('Texto contractual exacto de la versión propuesta')).toBeTruthy();
  expect(view.getByRole('button', { name: 'Aceptar acuerdo' }).props.accessibilityState.disabled).toBe(true);
  fireEvent.press(view.getByRole('checkbox', { name: 'Soy autónomo habilitado en este territorio y acepto el texto y las condiciones de esta versión' }));
  fireEvent.press(view.getByRole('button', { name: 'Aceptar acuerdo' }));
  await waitFor(() => expect(service.decideCollaboration).toHaveBeenCalledWith('agreement', { action: 'ACCEPT_VERSION', versionId: 'v1', autonomousAndAuthorized: true }, 'command-fixture'));
});
it('sends the exact amount and revision shown to A when closing a presented period', async () => {
  jest.mocked(service.listPeriods).mockResolvedValue({ items: [{ id: 'period', month: '2026-09', status: 'SUBMITTED', revision: 7, amountCents: 1600, discrepancy: null }], hasMore: false });
  jest.mocked(service.getPeriod).mockResolvedValue({ id: 'period', month: '2026-09', status: 'SUBMITTED', revision: 7, amountCents: 1600, discrepancy: null, entries: [], invoices: [], documentable: null, hasMore: false });
  const view = render(<CollaborationPeriods collaboration={{ ...collaboration, role: 'ORIGIN' }} busy={false} run={run} />);
  fireEvent.press(await view.findByRole('button', { name: 'Revisar liquidación y documentos' }));
  fireEvent.press(await view.findByRole('button', { name: /Aceptar y cerrar/ }));
  await waitFor(() => expect(service.decideFinance).toHaveBeenCalledWith('agreement', { action: 'ACCEPT_PERIOD', periodId: 'period', revision: 7, amountCents: 1600 }, 'command-fixture'));
});
