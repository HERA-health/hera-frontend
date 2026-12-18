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
jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({ navigate: jest.fn() }) }));
jest.mock('../../../components/common/AnimatedPressable', () => ({ AnimatedPressable: ({ children, onPress, accessibilityLabel, accessibilityRole, accessibilityState, disabled }: { children: React.ReactNode; onPress?: () => void; accessibilityLabel?: string; accessibilityRole?: import('react-native').AccessibilityRole; accessibilityState?: import('react-native').AccessibilityState; disabled?: boolean }) => { const { Pressable } = require('react-native'); return <Pressable onPress={onPress} accessibilityLabel={accessibilityLabel} accessibilityRole={accessibilityRole} accessibilityState={accessibilityState} disabled={disabled}>{children}</Pressable>; } }));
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
  expect(view.getByText(/^19,20\s*€$/)).toBeTruthy();
  expect(view.getByText(/^28,80\s*€$/)).toBeTruthy();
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
