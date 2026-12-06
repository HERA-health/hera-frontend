import React from 'react';
import { Text } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { lightTheme } from '../../../../constants/theme';
import { useTheme } from '../../../../contexts/ThemeContext';
import { useDiscoveryRevalidation } from '../../../../hooks/useDiscoveryRevalidation';
import { getConsultationPoints } from '../../../../services/consultationMapService';
import { PublicDiscoveryRateLimitError } from '../../../../services/generalRateLimit';
import { ConsultationMapSection } from '../ConsultationMapSection';
import { loadConsultationMap } from '../loadConsultationMap';

jest.mock('../../../../contexts/ThemeContext', () => ({ useTheme: jest.fn() }));
jest.mock('../../../../hooks/useDiscoveryRevalidation', () => ({ useDiscoveryRevalidation: jest.fn() }));
jest.mock('../../../../services/consultationMapService', () => ({ getConsultationPoints: jest.fn() }));
jest.mock('../loadConsultationMap', () => ({ loadConsultationMap: jest.fn() }));

const load = jest.mocked(getConsultationPoints);
const point = { profileRef: 'ejemplo', name: 'Profesional de ejemplo', profession: '', city: 'León',
  country: 'España', latitude: 42.6, longitude: -5.57 };
const renderMap = () => render(<ConsultationMapSection onOpenSpecialist={jest.fn()} onViewAll={jest.fn()} />);

beforeEach(() => {
  jest.clearAllMocks();
  load.mockReset();
  jest.mocked(loadConsultationMap).mockReset().mockResolvedValue({
    default: ({ points }) => <Text>{points.map(entry => entry.name).join(', ')}</Text>,
  });
  jest.mocked(useTheme).mockReturnValue({ theme: lightTheme, isDark: false, mode: 'light', setMode: jest.fn() });
});

it('removes the map when the last consultation is withdrawn', async () => {
  load.mockResolvedValueOnce([point]).mockResolvedValueOnce([]);
  renderMap();
  expect(await screen.findByText(point.name)).toBeTruthy();
  const [refresh] = jest.mocked(useDiscoveryRevalidation).mock.calls[0];
  await act(async () => { await refresh(); });
  expect(screen.queryByText(point.name)).toBeNull();
  expect(screen.queryByText('Encuentra consulta presencial')).toBeNull();
});

it('shows the public retry time and recovers when the user retries', async () => {
  const limited = new PublicDiscoveryRateLimitError(30, undefined);
  load.mockRejectedValueOnce(limited).mockResolvedValueOnce([point]);
  renderMap();
  expect(await screen.findByText(limited.message)).toBeTruthy();
  fireEvent.press(screen.getByText('Reintentar'));
  expect(await screen.findByText(point.name)).toBeTruthy();
  expect(load).toHaveBeenCalledTimes(2);
});

it('retries a failed map download independently of a successful directory response', async () => {
  jest.mocked(loadConsultationMap).mockRejectedValueOnce(new Error('Network error'));
  load.mockResolvedValue([point]);
  renderMap();
  expect(await screen.findByText('No se ha podido cargar el mapa de consultas.')).toBeTruthy();
  fireEvent.press(screen.getByText('Reintentar'));
  expect(await screen.findByText(point.name)).toBeTruthy();
  expect(loadConsultationMap).toHaveBeenCalledTimes(2);
});
