import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { DirectoryCasesPanel } from '../DirectoryContinuity';
import * as cases from '../../../services/directoryContinuityService';

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: mockNavigate }),
  useFocusEffect: (effect: () => void | (() => void)) =>
    jest.requireActual<typeof React>('react').useEffect(effect, [effect]),
}));
jest.mock('../../../contexts/ThemeContext', () => ({
  useTheme: () => ({ theme: jest.requireActual('../../../constants/theme').lightTheme }),
}));
jest.mock('../../../services/directoryContinuityService', () => ({ readCase: jest.fn(), decide: jest.fn() }));
jest.mock('../../../utils/secureRandom', () => ({ createSecureRandomUuid: () => 'synthetic-command' }));
const row: cases.ContinuityCase = {
  id: 'case-one',
  kind: 'INITIAL',
  status: 'OFFERED',
  revision: 2,
  previousName: 'Sara',
  previousId: 'sara',
  createdAt: '2026-12-01T10:00:00Z',
  closedAt: null,
  message: 'Estas son tus opciones.',
  events: [],
  internal: { reason: 'SCHEDULE', notes: 'Observación interna' },
};
beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(cases.readCase).mockResolvedValue(row);
  jest.mocked(cases.decide).mockResolvedValue({ ...row, revision: 3 });
});
it.each([
  ['Hacer el cuestionario', 'QUESTIONNAIRE', 'Questionnaire'],
  ['Explorar el Directorio', 'DIRECTORY', 'SpecialistsDirectory'],
  ['Pedir atención personalizada', 'ADVICE', 'MatchingAdvice'],
])('guarda y abre %s con la referencia del caso', async (label, option, destination) => {
  render(<DirectoryCasesPanel caseId={row.id} />);
  fireEvent.press(await screen.findByText(label));
  await waitFor(() =>
    expect(mockNavigate).toHaveBeenCalledWith(destination, expect.objectContaining({ continuityId: row.id })),
  );
  expect(cases.decide).toHaveBeenCalledWith(false, row, { action: 'CHOOSE', option }, 'synthetic-command');
  expect(screen.queryByText(/Observación interna/)).toBeNull();
});
it('mantiene la elección al retomar y exige confirmación para desistir', async () => {
  jest.mocked(cases.readCase).mockResolvedValue({ ...row, option: 'ADVICE', adviceId: 'advice-one' });
  render(<DirectoryCasesPanel caseId={row.id} />);
  fireEvent.press(await screen.findByText('Pedir atención personalizada'));
  expect(mockNavigate).toHaveBeenCalledWith('MatchingAdvice', { continuityId: row.id, id: 'advice-one' });
  fireEvent.press(screen.getByText('Desistir del cambio'));
  expect(cases.decide).not.toHaveBeenCalled();
  fireEvent.press(screen.getByText('Confirmar desistimiento'));
  await waitFor(() =>
    expect(cases.decide).toHaveBeenCalledWith(
      false,
      expect.objectContaining({ id: row.id }),
      { action: 'WITHDRAW' },
      'synthetic-command',
    ),
  );
});
it('visitar el perfil deja intacto el caso hasta la elección expresa', async () => {
  jest.mocked(cases.readCase).mockResolvedValue({ ...row, option: 'DIRECTORY' });
  render(<DirectoryCasesPanel caseId={row.id} profileId="maria" />);
  const choose = await screen.findByText('Elegir este profesional para mi cambio con Sara');
  expect(cases.decide).not.toHaveBeenCalled();
  fireEvent.press(choose);
  await waitFor(() =>
    expect(cases.decide).toHaveBeenCalledWith(
      false,
      expect.objectContaining({ id: row.id }),
      { action: 'SELECT', specialistId: 'maria' },
      'synthetic-command',
    ),
  );
});
