import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { ReviewSourcesEditor } from '../ReviewSourcesEditor';
import { SimpleDropdown } from '../../common/SimpleDropdown';
import { listReviewSources, saveReviewSource, deleteReviewSource } from '../../../services/reviewSourceService';
import type { ReviewSource } from '../../../utils/reviewSources';

jest.mock('../../../contexts/ThemeContext', () => ({
  useTheme: () => ({ theme: require('../../../constants/theme').lightTheme }),
}));
jest.mock('../../../services/reviewSourceService');
jest.mock('../ReceivedReviews', () => ({ ReceivedReviews: () => null }));

const empty = { rating: 0, reviewCount: 0 };
const google: ReviewSource = {
  provider: 'GOOGLE', url: 'https://maps.app.goo.gl/example', rating: null, reviewCount: null, declaredAt: null,
};
const saved = { ...google, rating: 4.8, reviewCount: 8, declaredAt: '2021-01-01T10:00:00Z' };
const custom: ReviewSource = {
  provider: 'CUSTOM_46e64fdf-f405-4432-9338-2763661aa082', customName: 'Unobravo',
  url: 'https://www.unobravo.com/es/ana-garcia', rating: 4.8, reviewCount: 37, declaredAt: '2026-12-20T13:00:00Z',
};
const customSources: ReviewSource[] = [
  custom,
  { ...custom, provider: 'CUSTOM_8139add6-8886-47e0-8d0b-aaf2955e01e1', customName: 'Portal', url: 'https://portal.es/ana' },
  { ...custom, provider: 'CUSTOM_63f35278-665f-4752-bdeb-85f02827e668', customName: 'Tres', url: 'https://tres.es/ana' },
];

beforeEach(() => { jest.resetAllMocks(); });

test('an existing Google link can be completed and removed, including recovery after a failed save', async () => {
  jest.mocked(listReviewSources).mockResolvedValue([google]);
  jest.mocked(saveReviewSource).mockRejectedValueOnce(new Error('Error de prueba')).mockResolvedValue(saved);
  jest.mocked(deleteReviewSource).mockResolvedValue(undefined);
  render(<ReviewSourcesEditor hera={empty} wide />);
  fireEvent.press(await screen.findByLabelText('Completar Google'));
  expect(screen.getByDisplayValue(google.url)).toBeTruthy();
  expect(screen.getByText('Aún sin valoraciones')).toBeTruthy();
  fireEvent.changeText(screen.getByLabelText('Número de valoraciones'), '8');
  fireEvent.changeText(screen.getByLabelText('Nota media sobre 5'), '4,8');
  const save = () => fireEvent.press(screen.getByText('Guardar valoraciones'));
  save();
  expect(saveReviewSource).not.toHaveBeenCalled();
  fireEvent.press(screen.getByRole('checkbox'));
  save();
  await screen.findByRole('alert');
  expect(screen.getByDisplayValue('4,8')).toBeTruthy();
  expect(saveReviewSource).toHaveBeenCalledWith('GOOGLE', { url: google.url, rating: 4.8, reviewCount: 8, confirmed: true });
  save();
  expect(await screen.findByText(/Han pasado 90 días/)).toBeTruthy();
  fireEvent.press(screen.getByLabelText('Eliminar Google'));
  expect(deleteReviewSource).not.toHaveBeenCalled();
  fireEvent.press(screen.getByText('Confirmar eliminación'));
  await waitFor(() => expect(screen.queryByText('Confirmar eliminación')).toBeNull());
  expect(deleteReviewSource).toHaveBeenCalledWith('GOOGLE');
  expect(screen.queryByText('Google')).toBeNull();
});

test('retry, add a new source and reject invalid numbers before sending', async () => {
  jest.mocked(listReviewSources).mockRejectedValueOnce(new Error()).mockResolvedValue([]);
  jest.mocked(saveReviewSource).mockResolvedValue({ ...saved, declaredAt: new Date().toISOString() });
  render(<ReviewSourcesEditor hera={empty} wide={false} />);
  fireEvent.press(await screen.findByText('Volver a cargar'));
  fireEvent.press(await screen.findByText('Añadir plataforma'));
  fireEvent.changeText(screen.getByLabelText('Enlace a tu perfil individual'), google.url);
  fireEvent.changeText(screen.getByLabelText('Número de valoraciones'), '0');
  fireEvent.changeText(screen.getByLabelText('Nota media sobre 5'), '4.8');
  fireEvent.press(screen.getByRole('checkbox'));
  fireEvent.press(screen.getByText('Guardar valoraciones'));
  expect(saveReviewSource).not.toHaveBeenCalled();
  expect(screen.getByRole('alert')).toBeTruthy();
  fireEvent.changeText(screen.getByLabelText('Número de valoraciones'), '8');
  expect(screen.queryByRole('alert')).toBeNull();
  expect(screen.getByRole('checkbox').props.accessibilityState.checked).toBe(false);
  fireEvent.press(screen.getByRole('checkbox'));
  fireEvent.press(screen.getByText('Guardar valoraciones'));
  fireEvent.press(await screen.findByLabelText('Editar Google'));
  expect(screen.getByDisplayValue('8')).toBeTruthy();
  expect(screen.getByDisplayValue('4,8')).toBeTruthy();
  expect(screen.getByRole('checkbox').props.accessibilityState.checked).toBe(false);
});

test('adding a source rejects non-numeric typing and paste without turning decimals into review counts', async () => {
  jest.mocked(listReviewSources).mockResolvedValue([]);
  render(<ReviewSourcesEditor hera={empty} wide />);
  fireEvent.press(await screen.findByText('Añadir plataforma'));
  const count = screen.getByLabelText('Número de valoraciones');
  const rating = screen.getByLabelText('Nota media sobre 5');
  fireEvent.changeText(count, 'asdsf');
  fireEvent.changeText(rating, 'abc');
  expect(count.props.value).toBe('');
  expect(rating.props.value).toBe('');

  fireEvent.changeText(count, '38');
  fireEvent.changeText(rating, '4,8');
  fireEvent.press(screen.getByRole('checkbox'));
  for (const value of ['38a', '12 reseñas', '4.8', '4,8', '1e2', '-3', '2 3', '2147483648']) {
    fireEvent.changeText(count, value);
    expect(count.props.value).toBe('38');
  }
  for (const value of ['4a', '4,8abc', '4,,8', '4.8,', '4,89', '48', '0', '6', '5,1', '-4']) {
    fireEvent.changeText(rating, value);
    expect(rating.props.value).toBe('4,8');
  }
  expect(screen.getByRole('checkbox').props.accessibilityState.checked).toBe(true);
  expect(screen.getByText('38 valoraciones')).toBeTruthy();
  expect(screen.getByLabelText('4,8 sobre 5')).toBeTruthy();
});

test('editing permits deletion and intermediate decimal separators without saving partial ratings', async () => {
  jest.mocked(listReviewSources).mockResolvedValue([saved]);
  render(<ReviewSourcesEditor hera={empty} wide={false} />);
  fireEvent.press(await screen.findByLabelText('Editar Google'));
  const count = screen.getByLabelText('Número de valoraciones');
  const rating = screen.getByLabelText('Nota media sobre 5');
  fireEvent.changeText(count, '');
  expect(count.props.value).toBe('');
  fireEvent.changeText(count, '16');
  for (const value of ['4,', '4', '', '5', '5.', '5.0', '4.9', '4,']) {
    fireEvent.changeText(rating, value);
    expect(rating.props.value).toBe(value);
  }
  fireEvent.press(screen.getByRole('checkbox'));
  fireEvent.press(screen.getByText('Guardar valoraciones'));
  expect(saveReviewSource).not.toHaveBeenCalled();
  expect(screen.getByRole('alert')).toBeTruthy();
  fireEvent.changeText(rating, '4,7');
  expect(screen.getByRole('checkbox').props.accessibilityState.checked).toBe(false);
  expect(screen.getByLabelText('4,7 sobre 5')).toBeTruthy();
});

test('switching platform clears the other profile, figures and confirmation', async () => {
  jest.mocked(listReviewSources).mockResolvedValue([]);
  render(<ReviewSourcesEditor hera={empty} wide />);
  fireEvent.press(await screen.findByText('Añadir plataforma'));
  fireEvent.changeText(screen.getByLabelText('Enlace a tu perfil individual'), google.url);
  fireEvent.changeText(screen.getByLabelText('Número de valoraciones'), '8');
  fireEvent.changeText(screen.getByLabelText('Nota media sobre 5'), '4,8');
  fireEvent.press(screen.getByRole('checkbox'));
  fireEvent(screen.UNSAFE_getByType(SimpleDropdown), 'select', 'DOCTORALIA');
  expect(screen.getByText('Doctoralia')).toBeTruthy();
  expect(screen.getByLabelText('Enlace a tu perfil individual').props.value).toBe('');
  expect(screen.getByLabelText('Número de valoraciones').props.value).toBe('');
  expect(screen.getByLabelText('Nota media sobre 5').props.value).toBe('');
  expect(screen.getByRole('checkbox').props.accessibilityState.checked).toBe(false);
});

test('failed deletion can be cancelled without losing an existing source', async () => {
  jest.mocked(listReviewSources).mockResolvedValue([saved]);
  jest.mocked(deleteReviewSource).mockRejectedValue(new Error('Error de prueba'));
  render(<ReviewSourcesEditor hera={empty} wide={false} />);
  fireEvent.press(await screen.findByLabelText('Eliminar Google'));
  fireEvent.press(screen.getByText('Confirmar eliminación'));
  await screen.findByRole('alert');
  fireEvent.press(screen.getByText('Cancelar'));
  expect(screen.getByLabelText('Editar Google')).toBeTruthy();
  expect(screen.queryByRole('alert')).toBeNull();
});

test('hidden profiles explain visibility and identify the only remaining platform', async () => {
  jest.mocked(listReviewSources).mockResolvedValue([saved, { ...saved, provider: 'DOCTORALIA' }, ...customSources]);
  render(<ReviewSourcesEditor hera={empty} wide reviewsVisible={false} />);
  expect(screen.getByText(/Tus valoraciones están ocultas/)).toBeTruthy();
  fireEvent.press(await screen.findByText('Añadir MundoPsicologos'));
  expect(screen.getByText('MundoPsicologos')).toBeTruthy();
  expect(screen.queryByText('Tu perfil actual')).toBeNull();
  expect(screen.queryByLabelText('4,8 sobre 5')).toBeNull();
  expect(screen.queryByLabelText('Plataforma')).toBeNull();
});

test('custom sources can be added, renamed, scored and removed independently of the other platforms', async () => {
  jest.mocked(listReviewSources).mockResolvedValue([saved]);
  jest.mocked(saveReviewSource).mockResolvedValueOnce(custom).mockResolvedValueOnce({ ...custom, customName: 'Uno Bravo', reviewCount: 42 });
  jest.mocked(deleteReviewSource).mockResolvedValue(undefined);
  render(<ReviewSourcesEditor wide={false} hera={{ rating: 5, reviewCount: 2 }} />);
  fireEvent.press(await screen.findByText('Añadir plataforma'));
  fireEvent(screen.UNSAFE_getByType(SimpleDropdown), 'select', 'CUSTOM');
  fireEvent.changeText(screen.getByLabelText('Enlace a tu perfil individual'), custom.url);
  fireEvent.changeText(screen.getByLabelText('Número de valoraciones'), '37');
  fireEvent.changeText(screen.getByLabelText('Nota media sobre 5'), '4,8');
  fireEvent.press(screen.getByText('Guardar valoraciones'));
  expect(screen.getByText('Escribe el nombre de la plataforma.')).toBeTruthy();
  expect(saveReviewSource).not.toHaveBeenCalled();
  fireEvent.changeText(screen.getByLabelText('Nombre de la plataforma'), ' Unobravo ');
  expect(screen.getByText('47 valoraciones')).toBeTruthy();
  fireEvent.press(screen.getByRole('checkbox'));
  fireEvent.press(screen.getByText('Guardar valoraciones'));
  expect(await screen.findByText('www.unobravo.com')).toBeTruthy();
  expect(saveReviewSource).toHaveBeenCalledWith('CUSTOM', {
    customName: 'Unobravo', url: custom.url, rating: 4.8, reviewCount: 37, confirmed: true,
  });
  fireEvent.press(screen.getByLabelText('Editar Unobravo'));
  expect(screen.queryByLabelText('Enlace a tu perfil individual')).toBeNull();
  fireEvent.changeText(screen.getByLabelText('Número de valoraciones'), '42');
  fireEvent.press(screen.getByRole('checkbox'));
  fireEvent.changeText(screen.getByLabelText('Nombre de la plataforma'), 'Uno Bravo');
  expect(screen.getByRole('checkbox').props.accessibilityState.checked).toBe(false);
  expect(screen.getByText('52 valoraciones')).toBeTruthy();
  fireEvent.press(screen.getByRole('checkbox'));
  fireEvent.press(screen.getByText('Guardar valoraciones'));
  fireEvent.press(await screen.findByLabelText('Eliminar Uno Bravo'));
  expect(saveReviewSource).toHaveBeenLastCalledWith(custom.provider, expect.objectContaining({ customName: 'Uno Bravo', reviewCount: 42 }));
  expect(screen.getByText('10 valoraciones')).toBeTruthy();
  fireEvent.press(screen.getByText('Confirmar eliminación'));
  expect(await screen.findByLabelText('Editar Google')).toBeTruthy();
  expect(deleteReviewSource).toHaveBeenCalledWith(custom.provider);
});

test('the three custom places are independent from the standard choices and are reusable after deletion', async () => {
  jest.mocked(listReviewSources).mockResolvedValue([saved, { ...saved, provider: 'DOCTORALIA' },
    { ...saved, provider: 'MUNDOPSICOLOGOS' }, ...customSources]);
  jest.mocked(deleteReviewSource).mockResolvedValue(undefined);
  render(<ReviewSourcesEditor wide hera={empty} />);
  fireEvent.press(await screen.findByLabelText('Editar Unobravo'));
  expect(screen.getByDisplayValue('Unobravo')).toBeTruthy();
  fireEvent.press(screen.getByText('Cancelar'));
  expect(screen.queryByText(/Añadir/)).toBeNull();
  fireEvent.press(screen.getByLabelText('Eliminar Portal'));
  fireEvent.press(screen.getByText('Confirmar eliminación'));
  fireEvent.press(await screen.findByText('Añadir otra plataforma'));
  expect(screen.getByLabelText('Nombre de la plataforma').props.value).toBe('');
  expect(screen.queryByLabelText('Plataforma')).toBeNull();
});

test('a live preview replaces one platform, ignores invalid edits and restores totals on cancel', async () => {
  const doctoralia = { ...saved, provider: 'DOCTORALIA' as const, rating: 4.9, reviewCount: 24 };
  jest.mocked(listReviewSources).mockResolvedValue([saved, doctoralia]);
  render(<ReviewSourcesEditor wide hera={{ rating: 5, reviewCount: 4 }} />);
  fireEvent.press(await screen.findByLabelText('Editar Google'));
  expect(screen.queryByLabelText('Enlace a tu perfil individual')).toBeNull();
  expect(screen.getByText('36 valoraciones')).toBeTruthy();
  fireEvent.changeText(screen.getByLabelText('Número de valoraciones'), '38');
  expect(screen.getByText('Tu perfil al guardar')).toBeTruthy();
  expect(screen.getByText('66 valoraciones')).toBeTruthy();
  expect(screen.getByLabelText('4,8 sobre 5')).toBeTruthy();
  expect(screen.getByText('4 en HERA y 62 en otras plataformas')).toBeTruthy();
  fireEvent.changeText(screen.getByLabelText('Nota media sobre 5'), '5,');
  expect(screen.getByText('Tu perfil actual')).toBeTruthy();
  expect(screen.getByText('36 valoraciones')).toBeTruthy();
  fireEvent.changeText(screen.getByLabelText('Nota media sobre 5'), '5');
  fireEvent.press(screen.getByText('Cancelar'));
  expect(screen.getByText('36 valoraciones')).toBeTruthy();
  expect(screen.getByLabelText('4,9 sobre 5')).toBeTruthy();
  fireEvent.press(screen.getByLabelText('Eliminar Google'));
  expect(screen.getByText('Tu perfil al eliminar')).toBeTruthy();
  expect(screen.getByText('28 valoraciones')).toBeTruthy();
  fireEvent.press(screen.getByText('Cancelar'));
  expect(screen.getByText('36 valoraciones')).toBeTruthy();
  expect(saveReviewSource).not.toHaveBeenCalled();
  expect(deleteReviewSource).not.toHaveBeenCalled();
});

test('editing the link is optional and reverting it preserves the new figures and requires confirmation again', async () => {
  jest.mocked(listReviewSources).mockResolvedValue([saved]);
  jest.mocked(saveReviewSource).mockResolvedValue({ ...saved, reviewCount: 10 });
  render(<ReviewSourcesEditor wide={false} hera={empty} />);
  fireEvent.press(await screen.findByLabelText('Editar Google'));
  fireEvent.changeText(screen.getByLabelText('Número de valoraciones'), '10');
  fireEvent.press(screen.getByText('Cambiar enlace'));
  fireEvent.changeText(screen.getByDisplayValue(saved.url), 'https://maps.app.goo.gl/otra');
  fireEvent.press(screen.getByRole('checkbox'));
  fireEvent.press(screen.getByText('Mantener enlace actual'));
  expect(screen.getByRole('checkbox').props.accessibilityState.checked).toBe(false);
  expect(screen.queryByLabelText('Enlace a tu perfil individual')).toBeNull();
  fireEvent.press(screen.getByRole('checkbox'));
  fireEvent.press(screen.getByText('Guardar valoraciones'));
  await screen.findByLabelText('Editar Google');
  expect(saveReviewSource).toHaveBeenCalledWith('GOOGLE', { url: saved.url, rating: 4.8, reviewCount: 10, confirmed: true });
  expect(screen.getByText('10 valoraciones')).toBeTruthy();
});

test('adding a platform rounds a half tenth like the public score and accepts a decimal point', async () => {
  jest.mocked(listReviewSources).mockResolvedValue([]);
  render(<ReviewSourcesEditor wide={false} hera={{ rating: 4.8, reviewCount: 1 }} />);
  fireEvent.press(await screen.findByText('Añadir plataforma'));
  expect(screen.getByText('1 valoración')).toBeTruthy();
  fireEvent.changeText(screen.getByLabelText('Número de valoraciones'), '1');
  fireEvent.changeText(screen.getByLabelText('Nota media sobre 5'), '4.9');
  expect(screen.getByText('2 valoraciones')).toBeTruthy();
  expect(screen.getByLabelText('4,9 sobre 5')).toBeTruthy();
});

test('a blank replacement link must be corrected and the saved link is used on the next edit', async () => {
  const updated = { ...saved, url: 'https://maps.app.goo.gl/nueva' };
  jest.mocked(listReviewSources).mockResolvedValue([saved]);
  jest.mocked(saveReviewSource).mockResolvedValue(updated);
  render(<ReviewSourcesEditor wide hera={empty} />);
  fireEvent.press(await screen.findByLabelText('Editar Google'));
  fireEvent.press(screen.getByText('Cambiar enlace'));
  const link = screen.getByLabelText('Enlace a tu perfil individual');
  fireEvent.changeText(link, ' ');
  fireEvent.press(screen.getByRole('checkbox'));
  fireEvent.press(screen.getByText('Guardar valoraciones'));
  expect(screen.getByRole('alert')).toBeTruthy();
  expect(saveReviewSource).not.toHaveBeenCalled();
  fireEvent.changeText(link, updated.url);
  fireEvent.press(screen.getByRole('checkbox'));
  fireEvent.press(screen.getByText('Guardar valoraciones'));
  fireEvent.press(await screen.findByLabelText('Editar Google'));
  expect(saveReviewSource).toHaveBeenCalledWith('GOOGLE', { url: updated.url, rating: 4.8, reviewCount: 8, confirmed: true });
  fireEvent.press(screen.getByText('Cambiar enlace'));
  expect(screen.getByDisplayValue(updated.url)).toBeTruthy();
});
