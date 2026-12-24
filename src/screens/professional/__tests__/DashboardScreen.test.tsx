import React from 'react';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { getNetworkMetrics } from '../../../services/collaborationService';
import { DashboardScreen } from '../DashboardScreen';
import { getStatistics, StatisticsData } from '../../../services/statisticsService';
import { integerChartAxis } from '../../../components/professional/statistics/StatisticsCharts';
import { notifyProfessionalHomeChanged } from '../../../services/dashboardService';

it('uses distinct integer ticks that cover small, fractional and negative monetary values', () => {
  for (const values of [[0, 50], [0, .3], [-25.5, 50.2], [0, 0], [1, 2]]) {
    const axis = integerChartAxis(values);
    expect(axis.min).toBeLessThanOrEqual(Math.min(0, ...values));
    expect(axis.max).toBeGreaterThanOrEqual(Math.max(...values));
    expect(axis.ticks.every(Number.isInteger)).toBe(true);
    expect(new Set(axis.ticks).size).toBe(axis.ticks.length);
  }
  expect(integerChartAxis([0, 50]).ticks).toEqual([0, 20, 40, 60]);
});

jest.mock('../../../services/collaborationService',()=>({getNetworkMetrics:jest.fn()}));
const mockDispatch = jest.fn();
jest.mock('@react-navigation/native', () => ({ CommonActions: { navigate: (payload: unknown) => ({ type: 'NAVIGATE', payload }) },
  useNavigation: () => ({ navigate: jest.fn(), dispatch: mockDispatch }), useFocusEffect: (effect: () => void | (() => void)) => {
  const ReactModule = jest.requireActual<typeof React>('react'); ReactModule.useEffect(effect, [effect]);
} }));
jest.mock('../../../contexts/ThemeContext', () => ({ useTheme: () => ({ theme: jest.requireActual('../../../constants/theme').lightTheme, isDark: false }) }));
jest.mock('../../../components/common/alert', () => ({ useAppAlertState: () => ({ isVisible: false }) }));
jest.mock('../../../components/onboarding/professionalTourContext', () => ({ useProfessionalTourAutoStart: jest.fn(), useProfessionalTourStepPreparation: jest.fn() }));
jest.mock('../../../components/onboarding/TourTarget', () => ({ TourTarget: ({ children }: { children: React.ReactNode }) => <>{children}</> }));
jest.mock('../../../components/onboarding/useProfessionalTourScrollPreparation', () => ({ useProfessionalTourScrollPreparation: () => ({ scrollRef: { current: null }, scrollProps: {}, prepareTarget: jest.fn() }) }));
jest.mock('../../../hooks/useGeneralRateLimit', () => ({ useFocusedRateLimitRecovery: jest.fn() }));
jest.mock('../../../hooks/useBillingRefresh', () => ({ useBillingRefresh: jest.fn() }));
jest.mock('../../../services/dashboardService', () => {
  const listeners = new Set<() => void>();
  return {
    subscribeProfessionalHomeChanges: (listener: () => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    notifyProfessionalHomeChanged: () => listeners.forEach(listener => listener()),
  };
});
jest.mock('../../../services/statisticsService', () => ({ getStatistics: jest.fn(), getOriginBreakdown: jest.fn(async()=>({buckets:[],rows:[]})) }));

const fixture: StatisticsData = {
  period: { period: 'month', year: 2026, month: 10, timeZone: 'Europe/Madrid', start: '2026-09-30T22:00:00Z', end: '2026-10-31T23:00:00Z',
    previousStart: '2026-08-31T22:00:00Z', previousEnd: '2026-09-30T22:00:00Z', inProgress: true, generatedAt: '2026-10-18T12:00:00Z', currentYear: 2026 },
  current: { income: 1240, completed: 18, newPatients: 6, activePatients: 24, attendedPatients: 24 },
  previous: { income: 1000, completed: 15, newPatients: 4, activePatients: 22, attendedPatients: 22 },
  series: [{ key: '2026-10-01', income: 80, completed: 2, newPatients: 1, recurrentPatients: 1 }],
  origins: { directory: 2, own: 2, referrals: 1, other: 1 }, activity: { completed: 18, pending: 4, cancelled: 2, noShow: 1 },
  weekdays: [1, 2, 3, 4, 5, 6, 7].map(day => ({ day, count: day === 7 ? 2 : 0 })),
  reviews: { total: 0, average: 0, breakdown: [5, 4, 3, 2, 1].map(stars => ({ stars, count: 0 })) },
};
beforeEach(() => { jest.mocked(getStatistics).mockReset().mockResolvedValue(fixture); });

it('renders all planned blocks and preserves secondary information', async () => {
  const view = render(<DashboardScreen />);
  await waitFor(() => expect(view.getByText('Ingresos cobrados')).toBeTruthy());
  expect(view.queryByText(/Pacientes activos · últimos 60 días/)).toBeNull();
  expect(view.queryByText('Actualizar actividad')).toBeNull();
  for (const label of ['Pacientes nuevos', 'Pacientes atendidos en el período', 'Ingresos y sesiones', 'Origen de tus pacientes', 'Actividad de sesiones', 'Evolución de pacientes', 'Valoraciones', 'Sesiones por día', 'Domingo', 'No asistidas']) expect(view.getByText(label)).toBeTruthy();
  expect(view.getByText('Sin reseñas en este periodo.')).toBeTruthy();
  fireEvent.press(view.getByText('Ver mis reseñas'));
  expect(mockDispatch).toHaveBeenCalledWith({ type: 'NAVIGATE', payload: {
    name: 'ProfessionalProfile', params: { initialTab: 'reviews' }, pop: true,
  } });
  expect(view.queryByText('↗ +24%')).toBeNull();
  fireEvent.press(view.getByLabelText('1 de octubre: 80,00 € cobrados · 2 sesiones completadas'));
  expect(view.getByText('1 de octubre · 80,00 € cobrados · 2 sesiones completadas')).toBeTruthy();
});

it('only shows changes and the previous period on request, without refetching', async () => {
  jest.mocked(getStatistics).mockResolvedValueOnce({
    ...fixture, current: { ...fixture.current, completed: 0, newPatients: 4 },
    previous: { ...fixture.previous, attendedPatients: 0 },
  });
  const view = render(<DashboardScreen />);
  await view.findByText('Ingresos cobrados');
  expect(view.getByRole('button', { name: 'Período actual', selected: true })).toBeTruthy();
  expect(view.getByText('En curso')).toBeTruthy();
  expect(view.queryByLabelText(/^Período anterior/)).toBeNull();
  expect(view.queryAllByText(/↗|↘|Sin variación|Sin base de comparación/)).toHaveLength(0);

  fireEvent.press(view.getByLabelText('Comparar períodos'));
  expect(view.getByLabelText(/^Período anterior/)).toBeTruthy();
  expect(view.getByText('↗ +24%')).toBeTruthy();
  expect(view.getByText('↘ −100%')).toBeTruthy();
  expect(view.getByText('Sin variación')).toBeTruthy();
  expect(view.getByText('Sin base de comparación')).toBeTruthy();
  expect(getStatistics).toHaveBeenCalledTimes(1);

  fireEvent.press(view.getByLabelText('Vista anual'));
  await view.findByText('Ingresos cobrados');
  const { year } = jest.mocked(getStatistics).mock.calls[1][0];
  expect(view.getByLabelText(`Período anterior, ${year - 1}`)).toBeTruthy();
  fireEvent.press(view.getByLabelText('Período actual'));
  expect(view.queryByLabelText(/^Período anterior/)).toBeNull();
  expect(view.queryAllByText(/↗|↘|Sin variación/)).toHaveLength(0);
});

it('uses the same comparison mode for income and practice activity', async () => {
  const view = render(<DashboardScreen />);
  await view.findByText('Ingresos cobrados');
  fireEvent.press(view.getByLabelText('Origen de ingresos'));
  await view.findByText('Total cobrado');
  expect(view.queryByText('Sin variación')).toBeNull();
  fireEvent.press(view.getByLabelText('Comparar períodos'));
  expect(view.getAllByText('Sin variación').length).toBeGreaterThan(0);
  fireEvent.press(view.getByLabelText('Actividad de la consulta'));
  await view.findByText('Sesiones realizadas');
  expect(view.getByText('+24%')).toBeTruthy();
  fireEvent.press(view.getByLabelText('Período actual'));
  expect(view.queryByText('+24%')).toBeNull();
  expect(view.queryByText('Sin variación')).toBeNull();
});

it('uses calendar quarters, a rolling six-month window and identical network boundaries', async () => {
  jest.mocked(getNetworkMetrics).mockResolvedValue({ partners: [], totals: [], months: [] });
  const view = render(<DashboardScreen />);
  await view.findByText('Ingresos cobrados');
  fireEvent.press(view.getByLabelText('Vista trimestral'));
  await view.findByText('Ingresos cobrados');
  const quarter = jest.mocked(getStatistics).mock.calls[1][0];
  expect(quarter.period).toBe('quarter');
  expect(quarter.period !== 'year' && [1, 4, 7, 10].includes(quarter.month)).toBe(true);
  fireEvent.press(view.getByLabelText('Últimos seis meses'));
  await view.findByText('Ingresos cobrados');
  const rolling = jest.mocked(getStatistics).mock.calls[2][0];
  if (rolling.period !== 'sixMonths') throw Error('Se esperaba un intervalo de seis meses');
  fireEvent.press(view.getByLabelText('Ver estadísticas de la red profesional'));
  await waitFor(() => expect(getNetworkMetrics).toHaveBeenCalledWith(expect.objectContaining({
    from: new Date(Date.UTC(rolling.year,rolling.month - 6,1)).toISOString().slice(0,7),
    until: new Date(Date.UTC(rolling.year,rolling.month - 1,1)).toISOString().slice(0,7),
    comparePartners:'1',
  })));
});

it('opens network statistics for the selected period independently of the general indicators', async () => {
  jest.mocked(getNetworkMetrics).mockResolvedValue({partners:[],totals:[],months:[]});
  const view = render(<DashboardScreen />);
  await view.findByText('Ingresos cobrados');
  fireEvent.press(view.getByLabelText('Ver estadísticas de la red profesional'));
  await view.findByText('Sin actividad para los filtros seleccionados.');
  expect(view.queryByLabelText('Comparar períodos')).toBeNull();
  expect(getNetworkMetrics).toHaveBeenCalledWith(expect.objectContaining({from:expect.stringMatching(/^\d{4}-\d{2}$/)}));
  expect(view.queryByText('Ingresos cobrados')).toBeNull();
  fireEvent.press(view.getByLabelText('Ver estadísticas generales'));
  await view.findByText('Evolución de ingresos por origen');
  expect(view.getByText('Ingresos cobrados')).toBeTruthy();
});

it('keeps filters available on failure and retries the selected period', async () => {
  jest.mocked(getStatistics).mockRejectedValueOnce(new Error('Sin conexión'));
  const view = render(<DashboardScreen />);
  await waitFor(() => expect(view.getByText('Sin conexión')).toBeTruthy());
  expect(view.getByLabelText('Vista anual')).toBeTruthy();
  fireEvent.press(view.getByLabelText('Reintentar estadísticas'));
  await waitFor(() => expect(view.getByText('Ingresos cobrados')).toBeTruthy());
  expect(getStatistics).toHaveBeenCalledTimes(2);
});

it('ignores a late response from the old filter and updates every block together', async () => {
  let resolveOld: (data: StatisticsData) => void = () => {};
  jest.mocked(getStatistics).mockReturnValueOnce(new Promise(resolve => { resolveOld = resolve; }));
  const year = { ...fixture, period: { ...fixture.period, period: 'year' as const }, current: { ...fixture.current, income: 555 }, reviews: { ...fixture.reviews, total: 1, average: 4 } };
  jest.mocked(getStatistics).mockResolvedValueOnce(year);
  const view = render(<DashboardScreen />);
  fireEvent.press(view.getByLabelText('Vista anual'));
  await waitFor(() => expect(view.getByText('555,00 €')).toBeTruthy());
  expect(getStatistics).toHaveBeenLastCalledWith(expect.objectContaining({ period: 'year' }));
  expect(view.getByText('1 reseña')).toBeTruthy();
  await act(async () => resolveOld(fixture));
  expect(view.getByText('555,00 €')).toBeTruthy();
  expect(view.queryByText('Sin reseñas en este periodo.')).toBeNull();
});

it('refreshes the selected period after workspace changes and unsubscribes on unmount', async () => {
  const view = render(<DashboardScreen />);
  await waitFor(() => expect(view.getByText('Ingresos cobrados')).toBeTruthy());
  fireEvent.press(view.getByLabelText('Vista anual'));
  await waitFor(() => expect(getStatistics).toHaveBeenCalledTimes(2));
  const selected = jest.mocked(getStatistics).mock.calls[1][0];
  jest.mocked(getStatistics).mockResolvedValueOnce({ ...fixture, current: { ...fixture.current, income: 777 } });
  await act(async () => { notifyProfessionalHomeChanged(); });
  await waitFor(() => expect(view.getByText('777,00 €')).toBeTruthy());
  expect(getStatistics).toHaveBeenLastCalledWith(selected);
  view.unmount();
  notifyProfessionalHomeChanged();
  expect(getStatistics).toHaveBeenCalledTimes(3);
});
