import React from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState, Text, View } from 'react-native';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { recordGeneralRateLimit, resetGeneralRateLimit } from '../../services/generalRateLimit';

const homePayload = {
  generatedAt: '2026-08-04T08:00:00.000Z',
  timeZone: 'Europe/Madrid',
  nextSession: null,
  today: { date: '2026-08-04', bookedMinutes: 0, sessions: [] },
  week: {
    startDate: '2026-08-03',
    endDate: '2026-08-09',
    totalSessions: 0,
    bookedMinutes: 0,
    completedSessions: 0,
    pendingSessions: 0,
    days: Array.from({ length: 7 }, (_, index) => ({
      date: `2026-08-${String(index + 3).padStart(2, '0')}`,
      sessions: 0,
      bookedMinutes: 0,
    })),
  },
  availabilityConfiguredDays: 5,
  pendingRequests: { total: 0, items: [] },
  draftInvoices: 0,
  automation: {
    sessionConfirmation: true,
    invoiceGeneration: true,
    invoiceDelivery: true,
  },
} as const;

const mockGetProfessionalHome = jest.fn();
const mockGetCachedProfessionalHome = jest.fn();
const mockGetSpecialistContactSummary = jest.fn();
let mockHomeChangeListener: (() => void) | null = null;
let mockSupportChangeListener: (() => void) | null = null;

const createDeferred = <T,>() => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((promiseResolve) => { resolve = promiseResolve; });
  return { promise, resolve };
};

jest.mock('../AuthContext', () => ({
  useAuth: () => ({ user: { id: 'professional-a', type: 'professional' } }),
}));

jest.mock('../../services/dashboardService', () => ({
  dashboardService: {
    getProfessionalHome: (...args: unknown[]) => mockGetProfessionalHome(...args),
    getCachedProfessionalHome: () => mockGetCachedProfessionalHome(),
  },
  subscribeProfessionalHomeChanges: (listener: () => void) => {
    mockHomeChangeListener = listener;
    return () => { mockHomeChangeListener = null; };
  },
}));

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn().mockResolvedValue(null),
  setItem: jest.fn().mockResolvedValue(undefined),
}));
const mockNetworkAttention = jest.fn().mockResolvedValue([]);
jest.mock('../../services/networkAttention', () => ({
  getNetworkAttention: () => mockNetworkAttention(),
  subscribeNetworkChanges: () => () => {},
}));

jest.mock('../../services/specialistContactService', () => ({
  getSpecialistContactSummary: () => mockGetSpecialistContactSummary(),
  subscribeSpecialistContactSummary: (listener: () => void) => {
    mockSupportChangeListener = listener;
    return () => { mockSupportChangeListener = null; };
  },
}));

import {
  ProfessionalWorkspaceProvider,
  useProfessionalWorkspace,
} from '../ProfessionalWorkspaceContext';

function StatusProbe(): React.ReactElement {
  const workspace = useProfessionalWorkspace();
  return (
    <Text>
      {workspace.homeStatus}:{workspace.supportStatus}:{workspace.homeData?.today.date ?? 'none'}
    </Text>
  );
}

function AttentionProbe(): React.ReactElement {
  const { refreshAttention } = useProfessionalWorkspace();
  return <Text testID="refresh-attention" onPress={() => { void refreshAttention(); }}>Atención</Text>;
}

describe('ProfessionalWorkspaceProvider', () => {
  beforeEach(() => {
    resetGeneralRateLimit();
    jest.clearAllMocks();
    mockHomeChangeListener = null;
    mockSupportChangeListener = null;
    mockGetCachedProfessionalHome.mockReturnValue(null);
    mockGetProfessionalHome.mockResolvedValue(homePayload);
    mockGetSpecialistContactSummary.mockResolvedValue({ unreadHelpRequests: 0 });
  });

  it('remembers the floating button preference for this specialist across screens and reloads', async () => {
    function AssistantPreference() {
      const { floatingAssistantVisible, setFloatingAssistantVisible } = useProfessionalWorkspace();
      if (floatingAssistantVisible === null) return null;
      return <Text onPress={() => setFloatingAssistantVisible(!floatingAssistantVisible)}>
        {floatingAssistantVisible ? 'Ocultar' : 'Mostrar'}
      </Text>;
    }
    const workspace = (route: string) => <ProfessionalWorkspaceProvider currentRoute={route}>
      <AssistantPreference />
    </ProfessionalWorkspaceProvider>;
    const view = render(workspace('ProfessionalHome'));
    fireEvent.press(await view.findByText('Ocultar'));
    const key = 'hera_floating_assistant_professional-a';
    expect(AsyncStorage.setItem).toHaveBeenCalledWith(key, 'hidden');
    view.rerender(workspace('ProfessionalSessions'));
    expect(view.getByText('Mostrar')).toBeTruthy();
    view.unmount();
    jest.mocked(AsyncStorage.getItem).mockImplementation(async name => name === key ? 'hidden' : null);
    const reloaded = render(workspace('ProfessionalHome'));
    fireEvent.press(await reloaded.findByText('Mostrar'));
    expect(reloaded.getByText('Ocultar')).toBeTruthy();
    expect(AsyncStorage.setItem).toHaveBeenCalledWith(key, 'visible');
    jest.mocked(AsyncStorage.getItem).mockResolvedValue(null);
  });

  it('pauses periodic reads during a 429 and recovers once when the pause expires', async () => {
    Object.defineProperty(AppState, 'currentState', { configurable: true, value: 'active' });
    jest.useFakeTimers();
    const view = render(<ProfessionalWorkspaceProvider currentRoute="ProfessionalHome"><StatusProbe /></ProfessionalWorkspaceProvider>);
    await act(async () => { await Promise.resolve(); });
    await act(async () => { recordGeneralRateLimit(90, undefined); });
    await act(async () => { jest.advanceTimersByTime(60_000); });
    expect(mockGetProfessionalHome).toHaveBeenCalledTimes(1);
    expect(mockGetSpecialistContactSummary).toHaveBeenCalledTimes(1);
    await act(async () => { jest.advanceTimersByTime(30_000); });
    expect(mockGetProfessionalHome).toHaveBeenCalledTimes(2);
    expect(mockGetSpecialistContactSummary).toHaveBeenCalledTimes(2);
    view.unmount();
    resetGeneralRateLimit();
    jest.useRealTimers();
  });

  it('uses one timer and refreshes only network alerts outside Home', async () => {
    Object.defineProperty(AppState, 'currentState', { configurable: true, value: 'active' });
    jest.useFakeTimers();
    const content = (currentRoute: string) => <ProfessionalWorkspaceProvider currentRoute={currentRoute}><StatusProbe /></ProfessionalWorkspaceProvider>;
    const view = render(content('ProfessionalHome'));
    await act(async () => { await Promise.resolve(); });
    for (let i = 0; i < 10; i += 1) {
      view.rerender(content('ProfessionalClients'));
      view.rerender(content('ProfessionalSessions'));
      view.rerender(content('ProfessionalHome'));
    }
    await act(async () => { jest.advanceTimersByTime(60_000); });
    expect(mockGetProfessionalHome).toHaveBeenCalledTimes(2);
    expect(mockGetSpecialistContactSummary).toHaveBeenCalledTimes(2);
    view.rerender(content('ProfessionalClients'));
    await act(async () => { jest.advanceTimersByTime(120_000); });
    expect(mockNetworkAttention).toHaveBeenCalledTimes(4);
    expect(mockGetProfessionalHome).toHaveBeenCalledTimes(2);
    view.unmount();
    jest.useRealTimers();
  });

  it('loads each shared source once and does not refetch fresh data on route changes', async () => {
    const view = render(
      <ProfessionalWorkspaceProvider currentRoute="ProfessionalHome">
        <StatusProbe />
      </ProfessionalWorkspaceProvider>,
    );

    await waitFor(() => expect(view.getByText('ready:ready:2026-08-04')).toBeTruthy());
    expect(mockGetProfessionalHome).toHaveBeenCalledTimes(1);
    expect(mockGetSpecialistContactSummary).toHaveBeenCalledTimes(1);

    view.rerender(
      <ProfessionalWorkspaceProvider currentRoute="ProfessionalSessions">
        <StatusProbe />
      </ProfessionalWorkspaceProvider>,
    );

    await waitFor(() => expect(mockGetProfessionalHome).toHaveBeenCalledTimes(1));
    expect(mockGetSpecialistContactSummary).toHaveBeenCalledTimes(1);
  });

  it('preserves cached home data and marks it stale when refresh fails', async () => {
    mockGetCachedProfessionalHome.mockReturnValue(homePayload);
    mockGetProfessionalHome.mockRejectedValue(new Error('network'));

    const view = render(
      <ProfessionalWorkspaceProvider currentRoute="ProfessionalHome">
        <StatusProbe />
      </ProfessionalWorkspaceProvider>,
    );

    await waitFor(() => expect(view.getByText('stale:ready:2026-08-04')).toBeTruthy());
  });

  it('ignores a late response after the user-keyed workspace has been replaced', async () => {
    const previousUserRequest = createDeferred<typeof homePayload>();
    const nextHome = { ...homePayload, today: { ...homePayload.today, date: '2026-09-06' } };
    mockGetProfessionalHome.mockReturnValueOnce(previousUserRequest.promise).mockResolvedValueOnce(nextHome);
    const view = render(<View><ProfessionalWorkspaceProvider key="account-a" currentRoute="ProfessionalHome"><StatusProbe /></ProfessionalWorkspaceProvider></View>);
    view.rerender(<View><ProfessionalWorkspaceProvider key="account-b" currentRoute="ProfessionalHome"><StatusProbe /></ProfessionalWorkspaceProvider></View>);
    await waitFor(() => expect(view.getByText('ready:ready:2026-09-06')).toBeTruthy());
    await act(async () => previousUserRequest.resolve(homePayload));
    expect(view.queryByText('ready:ready:2026-08-04')).toBeNull();
    expect(view.getByText('ready:ready:2026-09-06')).toBeTruthy();
    view.unmount();
  });

  it('reports an unavailable source instead of treating a first-load error as ready', async () => {
    mockGetProfessionalHome.mockRejectedValue(new Error('network'));

    const view = render(
      <ProfessionalWorkspaceProvider currentRoute="ProfessionalHome">
        <StatusProbe />
      </ProfessionalWorkspaceProvider>,
    );

    await waitFor(() => expect(view.getByText('error:ready:none')).toBeTruthy());
  });

  it('subscribes once to domain invalidations and refreshes only the changed source', async () => {
    render(
      <ProfessionalWorkspaceProvider currentRoute="ProfessionalHome">
        <StatusProbe />
      </ProfessionalWorkspaceProvider>,
    );
    await waitFor(() => expect(mockGetProfessionalHome).toHaveBeenCalledTimes(1));

    await act(async () => { mockHomeChangeListener?.(); });
    await waitFor(() => expect(mockGetProfessionalHome).toHaveBeenCalledTimes(2));
    expect(mockGetSpecialistContactSummary).toHaveBeenCalledTimes(1);

    await act(async () => { mockSupportChangeListener?.(); });
    await waitFor(() => expect(mockGetSpecialistContactSummary).toHaveBeenCalledTimes(2));
  });

  it('refreshes both sources every 60 seconds only while Home remains mounted', async () => {
    Object.defineProperty(AppState, 'currentState', { configurable: true, value: 'active' });
    jest.useFakeTimers();
    const view = render(
      <ProfessionalWorkspaceProvider currentRoute="ProfessionalHome">
        <StatusProbe />
      </ProfessionalWorkspaceProvider>,
    );

    await act(async () => { await Promise.resolve(); });
    expect(mockGetProfessionalHome).toHaveBeenCalledTimes(1);
    expect(mockGetSpecialistContactSummary).toHaveBeenCalledTimes(1);

    await act(async () => {
      jest.advanceTimersByTime(60_000);
      await Promise.resolve();
    });
    expect(mockGetProfessionalHome).toHaveBeenCalledTimes(2);
    expect(mockGetSpecialistContactSummary).toHaveBeenCalledTimes(2);

    view.unmount();
    jest.advanceTimersByTime(60_000);
    expect(mockGetProfessionalHome).toHaveBeenCalledTimes(2);
    jest.useRealTimers();
  });

  it('queues one fresh Home request when invalidated during an in-flight load', async () => {
    const first = createDeferred<typeof homePayload>();
    const refreshed = {
      ...homePayload,
      today: { ...homePayload.today, date: '2026-08-05' },
    } as const;
    mockGetProfessionalHome
      .mockReturnValueOnce(first.promise)
      .mockResolvedValueOnce(refreshed);

    const view = render(
      <ProfessionalWorkspaceProvider currentRoute="ProfessionalHome">
        <StatusProbe />
      </ProfessionalWorkspaceProvider>,
    );
    await act(async () => { mockHomeChangeListener?.(); });
    expect(mockGetProfessionalHome).toHaveBeenCalledTimes(1);

    await act(async () => {
      first.resolve(homePayload);
      await first.promise;
      await Promise.resolve();
    });

    await waitFor(() => expect(view.getByText('ready:ready:2026-08-05')).toBeTruthy());
    expect(mockGetProfessionalHome).toHaveBeenCalledTimes(2);
  });

  it('queues one fresh support request when invalidated during an in-flight load', async () => {
    const first = createDeferred<{ unreadHelpRequests: number }>();
    mockGetSpecialistContactSummary
      .mockReturnValueOnce(first.promise)
      .mockResolvedValueOnce({ unreadHelpRequests: 1 });

    render(
      <ProfessionalWorkspaceProvider currentRoute="ProfessionalHome">
        <StatusProbe />
      </ProfessionalWorkspaceProvider>,
    );
    await act(async () => { mockSupportChangeListener?.(); });
    expect(mockGetSpecialistContactSummary).toHaveBeenCalledTimes(1);

    await act(async () => {
      first.resolve({ unreadHelpRequests: 0 });
      await first.promise;
      await Promise.resolve();
    });

    await waitFor(() => expect(mockGetSpecialistContactSummary).toHaveBeenCalledTimes(2));
  });

  it('does not queue a duplicate Home request when Attention opens during a load', async () => {
    const first = createDeferred<typeof homePayload>();
    mockGetProfessionalHome.mockReturnValueOnce(first.promise);

    const view = render(
      <ProfessionalWorkspaceProvider currentRoute="ProfessionalHome">
        <AttentionProbe />
      </ProfessionalWorkspaceProvider>,
    );

    fireEvent.press(view.getByTestId('refresh-attention'));
    expect(mockGetProfessionalHome).toHaveBeenCalledTimes(1);

    await act(async () => {
      first.resolve(homePayload);
      await first.promise;
    });
    await waitFor(() => expect(mockGetProfessionalHome).toHaveBeenCalledTimes(1));
  });
});
