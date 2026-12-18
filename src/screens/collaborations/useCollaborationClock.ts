import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';

// A collaborator can act from another session while this screen stays open.
// Background reads keep the current form mounted and never submit changes.
export function useAgreementRefresh(refresh: () => void, enabled = true) {
  useFocusEffect(useCallback(() => {
    if (!enabled) return;
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') refresh();
    });
    const timer = setInterval(() => {
      if (AppState.currentState === 'active') refresh();
    }, 20000);
    return () => { subscription.remove(); clearInterval(timer); };
  }, [enabled, refresh]));
}

// Refresh labels at the next scheduled cutoff, also when the view stays open.
export function useCollaborationClock(cutOffs: Array<string | null>) {
  const [now, setNow] = useState(Date.now);
  const next = Math.min(...cutOffs.filter((value): value is string => !!value).map(Date.parse).filter(value => value > now));
  useEffect(() => {
    if (!Number.isFinite(next)) return;
    const timer = setTimeout(() => setNow(Date.now()), Math.max(0, Math.min(next - Date.now() + 10, 2_147_483_647)));
    return () => clearTimeout(timer);
  }, [next, now]);
  return Math.max(now, Date.now());
}
