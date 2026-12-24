import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { readUpdatePreference, updateSubscription } from '../../../services/productUpdates';
import { UpdateSubscription } from '../UpdateSubscription';

let mockFocused = true;
jest.mock('@react-navigation/native', () => ({ useIsFocused: () => mockFocused }));
jest.mock('../../../contexts/ThemeContext', () => ({
  useTheme: () => ({ theme: require('../../../constants/theme').lightTheme }),
}));
jest.mock('../../../services/productUpdates', () => ({
  readUpdatePreference: jest.fn(),
  updateSubscription: jest.fn(),
}));
jest.mock('../../common/Button', () => ({ Button: () => null }));
const read = jest.mocked(readUpdatePreference);
const save = jest.mocked(updateSubscription);
const label = 'Recibir novedades de HERA por correo';

beforeEach(() => {
  jest.clearAllMocks();
  mockFocused = true;
});

it('offers a deliberate switch on first use and saves only after an action', async () => {
  read.mockResolvedValue({ subscribed: false, canInvite: true });
  save.mockResolvedValue(true);
  render(<UpdateSubscription placement="offer" />);
  const toggle = await screen.findByLabelText(label);
  expect(toggle.props.value).toBe(false);
  expect(save).not.toHaveBeenCalled();
  fireEvent(toggle, 'valueChange', true);
  await waitFor(() => expect(screen.getByLabelText(label).props.value).toBe(true));
  expect(save).toHaveBeenCalledWith(true);
});

it.each([true, false])('keeps an existing decision out of the popup (%s)', async (subscribed) => {
  read.mockResolvedValue({ subscribed, canInvite: false });
  render(<UpdateSubscription placement="offer" />);
  await waitFor(() => expect(read).toHaveBeenCalled());
  expect(screen.queryByLabelText(label)).toBeNull();
  expect(save).not.toHaveBeenCalled();
});

it('refreshes Account after an opt-out elsewhere', async () => {
  read.mockResolvedValueOnce({ subscribed: true }).mockResolvedValueOnce({ subscribed: false });
  const view = render(<UpdateSubscription />);
  expect((await screen.findByLabelText(label)).props.value).toBe(true);
  mockFocused = false;
  view.rerender(<UpdateSubscription />);
  mockFocused = true;
  view.rerender(<UpdateSubscription />);
  expect((await screen.findByLabelText(label)).props.value).toBe(false);
  expect(save).not.toHaveBeenCalled();
});
