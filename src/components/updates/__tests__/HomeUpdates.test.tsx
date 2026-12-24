import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AppState } from 'react-native';
import { fetchUpdates, type Update } from '../../../services/productUpdates';
import { PrivacyControlsVisibleContext } from '../../common/PrivacyPreferences';
import { hasSeenProfessionalTour } from '../../onboarding/professionalTourStorage';
import { HomeUpdates } from '../HomeUpdates';

const workspace = () => ({
  homeData: {},
  homeStatus: 'ready',
  legalNotices: { items: [] as string[] },
  updateCheck: { current: { checked: false, interrupted: false, deadline: Date.now() + 6000 } },
});
let mockWorkspace: ReturnType<typeof workspace>;
let mockFocused: boolean;
let mockAlert: boolean;
let mockTour: string | null;
let mockSession: boolean;

jest.mock('@react-navigation/native', () => ({ useIsFocused: () => mockFocused }));
jest.mock('../../../contexts/ProfessionalWorkspaceContext', () => ({ useProfessionalWorkspace: () => mockWorkspace }));
jest.mock('../../common/alert', () => ({ useAppAlertState: () => ({ isVisible: mockAlert }) }));
jest.mock('../../common/PrivacyPreferences', () => ({ PrivacyControlsVisibleContext: require('react').createContext(false) }));
jest.mock('../../onboarding/professionalTourContext', () => ({ useOptionalProfessionalTour: () => ({ activeTourId: mockTour }) }));
jest.mock('../../onboarding/professionalTourStorage', () => ({ hasSeenProfessionalTour: jest.fn() }));
jest.mock('../../onboarding/professionalTourDefinitions', () => ({ getProfessionalTourDefinition: jest.fn() }));
jest.mock('../../../services/productUpdates', () => ({ fetchUpdates: jest.fn(), hasImminentSession: () => mockSession }));
jest.mock('../../professional/GoogleMeetInvitation', () => ({
  GoogleMeetInvitation: () => require('react').createElement(require('react-native').Text, {}, 'Meet'),
}));
jest.mock('../UpdateDialog', () => ({
  UpdateDialog: ({ items, onClose }: { items: unknown[]; onClose: () => void }) =>
    items.length ? require('react').createElement(require('react-native').Text, { onPress: onClose }, 'Cerrar') : null,
}));

const initialAppState = AppState.currentState;
const offer = jest.mocked(fetchUpdates);
const items = [{ id: 'primera' }, { id: 'segunda' }] as Update[];
const tick = () => act(async () => { jest.advanceTimersByTime(500); });
const home = (privacy = false) => (
  <PrivacyControlsVisibleContext.Provider value={privacy}>
    <HomeUpdates userId="specialist" />
  </PrivacyControlsVisibleContext.Provider>
);

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  Object.assign(AppState, { currentState: 'active' });
  mockWorkspace = workspace();
  mockFocused = true;
  mockAlert = mockSession = false;
  mockTour = null;
  jest.mocked(hasSeenProfessionalTour).mockResolvedValue(true);
  offer.mockResolvedValue(items);
});

afterEach(() => {
  Object.assign(AppState, { currentState: initialAppState });
  jest.useRealTimers();
});

it('closing the first card never chains Meet or restarts the carousel on a return to Home', async () => {
  const view = render(home());
  await tick();
  expect(screen.queryByText('Meet')).toBeNull();
  fireEvent.press(screen.getByText('Cerrar'));
  expect(screen.queryByText('Meet')).toBeNull();
  view.unmount();
  render(home());
  await tick();
  expect(offer).toHaveBeenCalledTimes(1);
  expect(screen.queryByText('Cerrar')).toBeNull();
  expect(screen.queryByText('Meet')).toBeNull();
});

it('leaves room for Meet when no update is pending', async () => {
  offer.mockResolvedValueOnce([]);
  render(home());
  await tick();
  expect(screen.getByText('Meet')).toBeTruthy();
  expect(screen.queryByText('Cerrar')).toBeNull();
});

it.each(['privacy', 'alert', 'tour', 'unseen tour', 'legal', 'session', 'away', 'interrupted', 'expired', 'stale'])(
  'does not consume pending updates during %s', async reason => {
    if (reason === 'alert') mockAlert = true;
    if (reason === 'tour') mockTour = 'professional_home_v1';
    if (reason === 'unseen tour') jest.mocked(hasSeenProfessionalTour).mockResolvedValueOnce(false);
    if (reason === 'legal') mockWorkspace.legalNotices.items.push('notice');
    if (reason === 'session') mockSession = true;
    if (reason === 'away') mockFocused = false;
    if (reason === 'interrupted') mockWorkspace.updateCheck.current.interrupted = true;
    if (reason === 'expired') mockWorkspace.updateCheck.current.deadline = Date.now();
    if (reason === 'stale') mockWorkspace.homeStatus = 'stale';
    render(home(reason === 'privacy'));
    await tick();
    expect(offer).not.toHaveBeenCalled();
    expect(screen.queryByText('Meet')).toBeNull();
  },
);

it('ignores a delayed response once the professional starts working', async () => {
  let finish!: (data: Update[]) => void;
  offer.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
  render(home());
  await tick();
  expect(offer).toHaveBeenCalledWith(true);
  mockWorkspace.updateCheck.current.interrupted = true;
  await act(async () => { finish(items); });
  expect(screen.queryByText('Cerrar')).toBeNull();
  expect(screen.queryByText('Meet')).toBeNull();
});

it('stays quiet on a failed request and does not retry on dashboard refresh', async () => {
  offer.mockRejectedValueOnce(new Error('network'));
  const view = render(home());
  await tick();
  mockWorkspace.homeData = {};
  view.rerender(home());
  await tick();
  expect(offer).toHaveBeenCalledTimes(1);
  expect(screen.queryByText('Cerrar')).toBeNull();
  expect(screen.queryByText('Meet')).toBeNull();
});
