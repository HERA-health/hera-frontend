import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';
import { WorkflowDate, WorkflowDetailHeader } from '../WorkflowUI';
import { ReferralPreferencesForm } from '../ReferralPreferencesForm';
jest.mock('../../../components/scheduling/SchedulerCalendar', () => ({ SchedulerCalendar: ({ onSelectDate }: { onSelectDate: (date: string) => void }) => { const { Button } = require('react-native'); return <Button title="Elegir fecha de prueba" onPress={() => onSelectDate('2026-10-25')} />; } }));
it('keeps the Madrid date key unchanged on opening/cancelling and returns the selected calendar date', () => {
  const change = jest.fn();
  const view = render(<WorkflowDate label="Inicio" value="2026-09-09" onChangeText={change} />);
  fireEvent.press(view.getByRole('button', { name: 'Inicio' }));
  fireEvent.press(view.getByRole('button', { name: 'Cerrar calendario' }));
  expect(change).not.toHaveBeenCalled();
  fireEvent.press(view.getByRole('button', { name: 'Inicio' }));
  fireEvent.press(view.getByText('Elegir fecha de prueba'));
  expect(change).toHaveBeenCalledWith('2026-10-25');
});
it('selecciona y limpia un mes, navega de año y descarta sin aplicar cambios', () => {
  const change = jest.fn();
  const view = render(<WorkflowDate label="Mes de la sesión" granularity="month" value="2026-12" onChangeText={change}/>);
  const open = () => fireEvent.press(view.getByRole('button',{name:'Mes de la sesión'}));
  open();
  fireEvent.press(view.getByRole('button',{name:'Año siguiente'}));
  fireEvent.press(view.getByRole('button',{name:'Cerrar calendario'}));
  expect(change).not.toHaveBeenCalled();
  open();
  fireEvent.press(view.getByRole('button',{name:'Año anterior'}));
  fireEvent.press(view.getByRole('button',{name:'Noviembre de 2025'}));
  expect(change).toHaveBeenLastCalledWith('2025-11');
  open();
  fireEvent.press(view.getByRole('button',{name:'Todos los meses'}));
  expect(change).toHaveBeenLastCalledWith('');
});
it('saves pending capability text without requiring an extra add click and preserves existing exclusions', () => {
  const save = jest.fn();
  const view = render(<ReferralPreferencesForm initial={{ acceptsReferrals: true, referralCapabilities: ['Adultos'], referralExclusions: ['Criterio declarado'] }} busy={false} onSave={save} onCancel={jest.fn()} />);
  fireEvent.changeText(view.getByLabelText('Capacidades y poblaciones atendidas'), '  Pareja  ');
  fireEvent.press(view.getByRole('button', { name: 'Guardar disponibilidad' }));
  expect(save).toHaveBeenCalledWith({ acceptsReferrals: true, referralCapabilities: ['Adultos', 'Pareja'], referralExclusions: ['Criterio declarado'] });
});
it('removes a declared option and avoids duplicate capabilities', () => {
  const save = jest.fn();
  const view = render(<ReferralPreferencesForm initial={{ acceptsReferrals: true, referralCapabilities: ['Adultos'], referralExclusions: ['Criterio declarado'] }} busy={false} onSave={save} onCancel={jest.fn()} />);
  fireEvent.changeText(view.getByLabelText('Capacidades y poblaciones atendidas'), 'Adultos');
  fireEvent.press(view.getByRole('button', { name: 'Añadir capacidad' }));
  fireEvent.press(view.getByRole('button', { name: 'Quitar exclusión: Criterio declarado' }));
  expect(view.getByText(/Tus colaboradores con un acuerdo vigente/)).toBeTruthy();
  fireEvent.press(view.getByRole('checkbox', { name: 'Estoy disponible para derivaciones desde el Directorio' }));
  fireEvent.press(view.getByRole('button', { name: 'Guardar disponibilidad' }));
  expect(save).toHaveBeenCalledWith({ acceptsReferrals: false, referralCapabilities: ['Adultos'], referralExclusions: [] });
});
it('permite volver mientras se actualiza la ficha y evita una segunda recarga', () => {
  const onBack = jest.fn();
  const onPress = jest.fn();
  const header = (loading: boolean) => (
    <WorkflowDetailHeader title="Colaboración con Sara" backLabel="Volver a colaboradores"
      onBack={onBack} refresh={{ onPress, loading }} />
  );
  const view = render(header(false));
  fireEvent.press(view.getByRole('button', { name: 'Actualizar' }));
  expect(onPress).toHaveBeenCalledTimes(1);
  view.rerender(header(true));
  const updating = view.getByRole('button', { name: 'Actualizar', busy: true });
  expect(updating).toBeDisabled();
  fireEvent.press(updating);
  expect(onPress).toHaveBeenCalledTimes(1);
  fireEvent.press(view.getByRole('button', { name: 'Volver a colaboradores' }));
  expect(onBack).toHaveBeenCalledTimes(1);
});
