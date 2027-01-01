import React from 'react';
jest.mock('../../../components/scheduling/SchedulerCalendar', () => ({
  SchedulerCalendar: ({onSelectDate}: {onSelectDate:(day:string)=>void}) => {
    const {Button} = require('react-native');
    return <Button title="Elegir día del movimiento" onPress={() => onSelectDate('2026-09-09')} />;
  },
}));
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { CollaborationSessions } from '../CollaborationSessions';
import type { Collaboration } from '../../../services/collaborationService';
import * as service from '../../../services/collaborationService';
jest.mock('../../../services/collaborationService', () => ({ listSessions: jest.fn(), decideFinance: jest.fn() }));
jest.mock('../../../services/professionalService', () => ({ getProfessionalSessionDetail: jest.fn() }));
const mockNavigate = jest.fn();
let mockPaymentsVisible = true;
jest.mock('../../../config/sessionPayments', () => ({
  get SESSION_PAYMENTS_VISIBLE() { return mockPaymentsVisible; },
}));
afterEach(() => { mockPaymentsVisible = true; });
jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({ navigate: mockNavigate }) }));
jest.mock('../../../components/common/AnimatedPressable', () => ({ AnimatedPressable: ({ children, onPress, accessibilityLabel, accessibilityRole, accessibilityState, disabled }: { children: React.ReactNode; onPress?: () => void; accessibilityLabel?: string; accessibilityRole?: import('react-native').AccessibilityRole; accessibilityState?: import('react-native').AccessibilityState; disabled?: boolean }) => { const { Pressable } = require('react-native'); return <Pressable onPress={onPress} accessibilityLabel={accessibilityLabel} accessibilityRole={accessibilityRole} accessibilityState={accessibilityState} disabled={disabled}>{children}</Pressable>; } }));
it.each([false, true])('adapta el aviso a la visibilidad de Cobros (%s)', async visible => {
  mockPaymentsVisible = visible;
  const collaboration: Collaboration = {
    id: 'agreement', revision: 1, role: 'ORIGIN', origin: { id: 'a', name: 'A' }, recipient: { id: 'b', name: 'B' },
    terminatedAt: null, terminationReason: null, versions: [], deliveries: [],
  };
  jest.mocked(service.listSessions).mockResolvedValue({ items: [], hasMore: false });
  const view = render(<CollaborationSessions collaboration={collaboration} busy={false} run={jest.fn()} />);
  await view.findByText('Aún no hay sesiones');
  const online = 'Los pagos online se registran automáticamente. Registra aquí solo los cobros y devoluciones realizados fuera de HERA.';
  const manual = 'Registra aquí los cobros y devoluciones realizados fuera de HERA.';
  expect(view.getByText(visible ? online : manual)).toBeTruthy();
  expect(view.queryByText(visible ? manual : online)).toBeNull();
});

it.each(['ORIGIN', 'RECIPIENT'] as const)('shows HERA, the net base and both shares to %s', async role => {
  const collaboration: Collaboration = {
    id:'agreement', revision:1, role, origin:{id:'a',name:'A'}, recipient:{id:'b',name:'B'},
    terminatedAt:null, terminationReason:null, versions:[], deliveries:[],
  };
  jest.mocked(service.listSessions).mockResolvedValue({items:[{
    id:'snapshot', sessionId:'s', clientId:'c', referralId:'r', date:'2026-09-01T12:00:00Z', type:'VIDEO_CALL',
    status:'COMPLETED', attendanceOutcome:'ATTENDED', versionNumber:1, originShareBps:4000, bookedPriceCents:6000,
    baseCents:6000, heraCommissionCents:1200, distributableCents:4800, originAmountCents:1920, recipientAmountCents:2880,
    exclusionReason:null, netCollectedCents:6000, movements:[],
  }],hasMore:false});
  const view = render(<CollaborationSessions collaboration={collaboration} busy={false} run={jest.fn()} />);
  expect(await view.findByText(/Comisión de HERA · 12,00\s*€ · Base de reparto · 48,00\s*€/)).toBeTruthy();
  expect(view.getByLabelText(/^Por derivar: 19,20\s*€, A$/)).toBeTruthy();
  expect(view.getByLabelText(/^Por atención: 28,80\s*€, B$/)).toBeTruthy();
});

it('muestra el cobro sin presentar dos importes a cero cuando la agenda es privada y la asistencia está pendiente', async () => {
  const collaboration: Collaboration = {
    id:'agreement', revision:1, role:'ORIGIN', origin:{id:'a',name:'A'}, recipient:{id:'b',name:'B'},
    terminatedAt:null, terminationReason:null, versions:[], deliveries:[],
  };
  jest.mocked(service.listSessions).mockResolvedValue({items:[{
    id:'snapshot', sessionId:'s', clientId:'c', referralId:'r', date:null, attendanceOutcome:null,
    versionNumber:2, collector:'RECIPIENT', issuer:'RECIPIENT', accrualPolicy:'ATTENDANCE_V2',
    exclusionReason:'ATTENDANCE_NOT_CONFIRMED', canRecordAttendance:false, movements:[],
    baseCents:6000, netCollectedCents:4000, originAmountCents:0, recipientAmountCents:0,
  }],hasMore:false});
  const view = render(<CollaborationSessions collaboration={collaboration} busy={false} run={jest.fn()} />);
  expect(await view.findByText(/El reparto se calculará al confirmar la asistencia/)).toBeTruthy();
  expect(view.getByLabelText(/Cobro neto registrado: 40,00/)).toBeTruthy();
  expect(view.getByText('Operación económica · Agenda privada')).toBeTruthy();
  fireEvent.press(view.getByRole('button', { name: 'Ver caso' }));
  expect(mockNavigate).toHaveBeenCalledWith('Referrals', { id: 'r' });
  expect(view.queryByText(/Comisión · A|Por atención · B|Sin cerrar|Registrar cobro|Confirmar asistencia/)).toBeNull();
});

it('keeps the amended price, net collection and estimated split distinct from confirmed earnings', async () => {
  const collaboration: Collaboration = {
    id:'agreement', revision:1, role:'RECIPIENT', origin:{id:'a',name:'Sara'}, recipient:{id:'b',name:'María'},
    terminatedAt:null, terminationReason:null, versions:[], deliveries:[],
  };
  jest.mocked(service.listSessions).mockResolvedValue({items:[{
    id:'snapshot', sessionId:'s', clientId:'c', referralId:'r', date:'2026-09-01T09:00:00Z', type:'VIDEO_CALL',
    sessionNumber:1, patientName:'Ana', bookedPriceCents:6500, currentPriceCents:6000, baseCents:6000,
    versionNumber:2, collector:'RECIPIENT', issuer:'ORIGIN', accrualPolicy:'ATTENDANCE_V2', originShareBps:3000,
    exclusionReason:'ATTENDANCE_NOT_CONFIRMED', canRecordAttendance:false, attendanceOutcome:null,
    netCollectedCents:4000, originAmountCents:0, recipientAmountCents:0, estimatedOriginCents:1800, estimatedRecipientCents:4200,
    movements:[{id:'m',kind:'REFUND',originalId:'p',grossCents:-2000,baseCents:-2000,reference:'Anticipo devuelto',occurredAt:'2026-08-31T12:00:00Z'}],
  }],hasMore:false});
  const view = render(<CollaborationSessions collaboration={collaboration} busy={false} run={jest.fn()} />);
  expect(await view.findByText('Ana')).toBeTruthy();
  expect(view.getByLabelText(/Precio actualizado: 60,00.*Al reservar 65,00/)).toBeTruthy();
  expect(view.getByLabelText(/Cobro neto registrado: 40,00/)).toBeTruthy();
  expect(view.getByLabelText(/Previsto por derivar: 18,00.*Sara/)).toBeTruthy();
  expect(view.getByLabelText(/Previsto por atención: 42,00.*María/)).toBeTruthy();
  expect(view.getByText('Devolución')).toBeTruthy();
  expect(view.getByText(/^-20,00/)).toBeTruthy();
  expect(view.getByText('Cobra María')).toBeTruthy();
  expect(view.getByText('Factura Sara')).toBeTruthy();
  expect(view.queryByText(/Sin cerrar|Confirmar asistencia/)).toBeNull();
});

it('links a refund to the selected original collection and preserves the entered Madrid date and amount', async () => {
  const collaboration: Collaboration = { id:'agreement',revision:1,role:'RECIPIENT',origin:{id:'a',name:'A'},recipient:{id:'b',name:'B'},terminatedAt:null,terminationReason:null,versions:[],deliveries:[] };
  jest.mocked(service.listSessions).mockResolvedValue({ items:[{id:'snapshot',sessionId:'s',clientId:'c',referralId:'r',date:'2026-09-01T12:00:00Z',type:'VIDEO_CALL',status:'COMPLETED',attendanceOutcome:'ATTENDED',versionNumber:1,originShareBps:2000,bookedPriceCents:6000,baseCents:6000,exclusionReason:null,netCollectedCents:6000,originAmountCents:1200,movements:[{id:'collection-original',kind:'COLLECTION',grossCents:6000,baseCents:6000,originalId:null,reference:'Referencia original',occurredAt:'2026-09-01T12:00:00Z'}]}],hasMore:false });
  const run = jest.fn(async (_values: unknown, operation: (key: string) => Promise<unknown>) => { await operation('fixture-command'); return true; });
  const view=render(<CollaborationSessions collaboration={collaboration} busy={false} run={run} />);
  fireEvent.press(await view.findByText('Registrar devolución'));
  fireEvent.changeText(view.getByLabelText('Importe recibido o devuelto, incluidos impuestos (€)'), '12,50');
  fireEvent.press(view.getByRole('button',{name:'Fecha del movimiento'}));
  fireEvent.press(view.getByText('Elegir día del movimiento'));
  fireEvent.press(view.getByLabelText('Hora de Madrid'));
  fireEvent.press(view.getByRole('radio',{name:'14'}));
  fireEvent.press(view.getByLabelText('Minutos'));
  fireEvent.press(view.getByRole('radio',{name:'30'}));
  fireEvent.changeText(view.getByLabelText('Referencia del movimiento'), 'Justificante de prueba');
  fireEvent.press(view.getByLabelText('Cobro original *'));
  fireEvent.press(view.getByRole('radio', { name: /Referencia original/ }));
  fireEvent.press(view.getByText('Guardar registro'));
  await waitFor(() => expect(service.decideFinance).toHaveBeenCalledWith('agreement', {action:'REFUND',snapshotId:'snapshot',originalId:'collection-original',grossCents:1250,reference:'Justificante de prueba',occurredAt:'2026-09-09T12:30:00.000Z'}, 'fixture-command'));
});

it('permite a B revisar su importe sin mostrar la base, el precio ni los controles del cobrador', async () => {
  const collaboration: Collaboration = {
    id:'agreement', revision:1, role:'RECIPIENT', origin:{id:'a',name:'A'}, recipient:{id:'b',name:'B'},
    terminatedAt:null, terminationReason:null, versions:[], deliveries:[],
  };
  jest.mocked(service.listSessions).mockResolvedValue({items:[{
    id:'snapshot', sessionId:'s', clientId:'c', referralId:'r', date:'2026-09-01T12:00:00Z', type:'VIDEO_CALL',
    status:'COMPLETED', attendanceOutcome:'ATTENDED', versionNumber:1, recipientAmountCents:3500,
    exclusionReason:null, totalHidden:true, splitHidden:true, collector:'ORIGIN', issuer:'ORIGIN',
    bookedPriceCents:9800, netCollectedCents:9800, baseCents:9800,
    movements:[{id:'m',kind:'COLLECTION',originalId:null,grossCents:9800,baseCents:9800,reference:'Pago oculto',occurredAt:'2026-08-31T12:00:00Z'}],
    corrections:[{id:'p',kind:'BASE',requestedBy:'a',decidedBy:null,reason:'Revisión de la sesión',decisionReason:null,
      previousBaseCents:null,proposedBaseCents:null,previousRecipientCents:3500,proposedRecipientCents:3000,
      previousOutcome:'ATTENDED',proposedOutcome:null,createdAt:'2026-09-02T12:00:00Z',decidedAt:null,status:'PENDING'}],
  }],hasMore:false});
  const view = render(<CollaborationSessions collaboration={collaboration} busy={false} run={jest.fn()} />);
  expect(await view.findByText(/Tu importe por atención · 35,00.*30,00/)).toBeTruthy();
  expect(view.queryByText(/Base del servicio|Precio al reservar|98,00|Pago oculto|NaN|Registrar cobro|Corregir base/)).toBeNull();
  expect(view.queryByLabelText(/98,00/)).toBeNull();
  expect(view.getByText('Aprobar corrección')).toBeTruthy();
});

it('simplifica el cobro sin impuestos, propone el saldo y acepta un pago parcial', async () => {
  const collaboration: Collaboration = {
    id:'agreement', revision:1, role:'RECIPIENT', origin:{id:'a',name:'A'}, recipient:{id:'b',name:'B'},
    terminatedAt:null, terminationReason:null, versions:[], deliveries:[],
  };
  jest.mocked(service.listSessions).mockResolvedValue({items:[{
    id:'snapshot', sessionId:'s', clientId:'c', referralId:'r', date:'2026-09-01T12:00:00Z', type:'VIDEO_CALL',
    status:'COMPLETED', attendanceOutcome:'ATTENDED', versionNumber:1, recipientAmountCents:2400,
    exclusionReason:null, movements:[], collector:'RECIPIENT', issuer:'ORIGIN', accrualPolicy:'ATTENDANCE_V2',
    baseCents:6000, currentPriceCents:6000, netCollectedCents:2000,
  }],hasMore:false});
  const run = jest.fn(async (_values: unknown, operation: (key:string)=>Promise<unknown>) => {await operation('cash');return true;});
  const view=render(<CollaborationSessions collaboration={collaboration} busy={false} run={run}/>);
  fireEvent.press(await view.findByText('Registrar cobro'));
  expect(view.queryByText('Registrar devolución')).toBeNull();
  expect(view.queryByLabelText(/Parte del cobro/)).toBeNull();
  const amount = view.getByLabelText('Importe recibido o devuelto, incluidos impuestos (€)');
  expect(amount.props.value).toBe('40,00');
  fireEvent.changeText(amount,'15,50');
  fireEvent.changeText(view.getByLabelText('Referencia del movimiento'), 'Transferencia');
  fireEvent.press(view.getByText('Guardar registro'));
  await waitFor(() => expect(service.decideFinance).toHaveBeenCalledWith('agreement',expect.objectContaining({
    action:'COLLECT', grossCents:1550, eligibleBaseCents:1550, serviceBaseCents:6000,
  }),'cash'));
});
