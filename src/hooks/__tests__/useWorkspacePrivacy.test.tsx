import { act, renderHook, waitFor } from '@testing-library/react-native';
import { Platform } from 'react-native';
import * as capture from 'expo-screen-capture';
import { useWorkspacePrivacy } from '../useWorkspacePrivacy';

jest.mock('expo-screen-capture', () => ({
  preventScreenCaptureAsync: jest.fn(), allowScreenCaptureAsync: jest.fn(),
  enableAppSwitcherProtectionAsync: jest.fn(), disableAppSwitcherProtectionAsync: jest.fn(),
}));
const original = Platform.OS;
afterEach(() => { Platform.OS = original; jest.clearAllMocks(); });

it('waits for Android protection and removes it on sign-out', async () => {
  Platform.OS = 'android';
  const hook = renderHook((props: { logged: boolean }) => useWorkspacePrivacy(props.logged ? 'professional' : undefined),
    { initialProps: { logged: true } });
  expect(hook.result.current.state).toBe('pending');
  await waitFor(() => expect(hook.result.current.state).toBe('ready'));
  expect(capture.preventScreenCaptureAsync).toHaveBeenCalledWith('hera-private-workspace');
  hook.rerender({ logged: false });
  await waitFor(() => expect(capture.allowScreenCaptureAsync).toHaveBeenCalledWith('hera-private-workspace'));
});

it('releases a late Android activation before opening a second workspace', async () => {
  Platform.OS = 'android';
  let finish: (() => void) | undefined;
  const pending = new Promise<void>(resolve => { finish = resolve; });
  jest.mocked(capture.preventScreenCaptureAsync).mockReturnValueOnce(pending);
  const first = renderHook(() => useWorkspacePrivacy('professional'));
  await waitFor(() => expect(capture.preventScreenCaptureAsync).toHaveBeenCalledTimes(1));
  first.unmount();
  const second = renderHook(() => useWorkspacePrivacy('clinic'));
  expect(second.result.current.state).toBe('pending');
  await act(async () => { finish?.(); await pending; });
  await waitFor(() => expect(second.result.current.state).toBe('ready'));
  expect(capture.preventScreenCaptureAsync).toHaveBeenCalledTimes(2);
  expect(capture.allowScreenCaptureAsync).toHaveBeenCalledTimes(1);
  expect(jest.mocked(capture.allowScreenCaptureAsync).mock.invocationCallOrder[0])
    .toBeLessThan(jest.mocked(capture.preventScreenCaptureAsync).mock.invocationCallOrder[1]);
});

it('uses the iOS app switcher overlay for clinic accounts', async () => {
  Platform.OS = 'ios';
  const hook = renderHook(() => useWorkspacePrivacy('clinic'));
  await waitFor(() => expect(hook.result.current.state).toBe('ready'));
  expect(capture.enableAppSwitcherProtectionAsync).toHaveBeenCalledWith(1);
  hook.unmount();
  await waitFor(() => expect(capture.disableAppSwitcherProtectionAsync).toHaveBeenCalledTimes(1));
});

it('does not open a private screen on a native failure and allows retry', async () => {
  Platform.OS = 'android';
  jest.mocked(capture.preventScreenCaptureAsync).mockRejectedValueOnce(new Error('no activity'));
  const hook = renderHook(() => useWorkspacePrivacy('professional'));
  await waitFor(() => expect(hook.result.current.state).toBe('failed'));
  await act(async () => hook.result.current.retry());
  await waitFor(() => expect(hook.result.current.state).toBe('ready'));
});

it('leaves web and patient screens alone', () => {
  Platform.OS = 'web';
  expect(renderHook(() => useWorkspacePrivacy('professional')).result.current.state).toBe('ready');
  Platform.OS = 'android';
  expect(renderHook(() => useWorkspacePrivacy('client')).result.current.state).toBe('ready');
  expect(capture.preventScreenCaptureAsync).not.toHaveBeenCalled();
});
