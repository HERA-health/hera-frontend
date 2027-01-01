import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import type { UserType } from '../contexts/AuthContext';

const CAPTURE_KEY = 'hera-private-workspace';
// A sign-out can race a native call. Release the old window before protecting the next.
let changes = Promise.resolve();

// Use the native window, since Android can take its snapshot before AppState changes.
export function useWorkspacePrivacy(role: UserType | undefined) {
  const required = (Platform.OS === 'android' || Platform.OS === 'ios')
    && (role === 'professional' || role === 'clinic');
  const [state, setState] = useState<'pending' | 'ready' | 'failed'>('pending');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!required) {
      setState('pending');
      return;
    }

    let active = true;
    const android = Platform.OS === 'android';
    let enabled = false;
    changes = changes.then(async () => {
      if (!active) return;
      const capture: typeof import('expo-screen-capture') = require('expo-screen-capture');
      if (android) await capture.preventScreenCaptureAsync(CAPTURE_KEY);
      else await capture.enableAppSwitcherProtectionAsync(1);
      enabled = true;
      if (active) setState('ready');
    }).catch(() => { if (active) setState('failed'); });
    return () => {
      active = false;
      changes = changes.then(async () => {
        if (!enabled) return;
        const capture: typeof import('expo-screen-capture') = require('expo-screen-capture');
        if (android) await capture.allowScreenCaptureAsync(CAPTURE_KEY);
        else await capture.disableAppSwitcherProtectionAsync();
      }).catch(() => console.warn('No se pudo desactivar la protección de pantalla.'));
    };
  }, [required, attempt]);

  return {
    state: required ? state : 'ready',
    retry: () => {
      setState('pending');
      setAttempt(n => n + 1);
    },
  };
}
