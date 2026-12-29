import { useEffect, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAuth } from '../../contexts/AuthContext';
import { getAssistantLocalOnly, setAssistantLocalOnly } from '../../services/professionalAssistantService';

type Preference = 'automatic' | 'local' | 'unavailable';
// A failed or pending opt-out must survive closing and reopening the modal.
const localInSession = new Set<string>();

async function readPreference(key: string | null, sync = false): Promise<Preference> {
  if (!key) return 'unavailable';
  try {
    const value = await AsyncStorage.getItem(key);
    if (value !== null || localInSession.has(key)) return 'unavailable';
    return sync && await getAssistantLocalOnly() ? 'local' : 'automatic';
  } catch {
    return 'unavailable';
  }
}

// Both entry points remount the assistant when the signed-in account changes.
export function useAssistantPrivacy() {
  const { user } = useAuth();
  const key = user?.type === 'professional' && user.id ? 'hera_assistant_local_' + user.id : null;
  const [preference, setPreference] = useState<Preference | null>(null);
  const [saving, setSaving] = useState(false);
  const opening = useRef<Promise<Preference> | null>(null);

  useEffect(() => {
    let active = true;
    opening.current = readPreference(key, true);
    void opening.current.then(value => { if (active) setPreference(value); });
    return () => { active = false; };
  }, [key]);

  const local = preference === 'local' || preference === 'unavailable';
  async function save(localOnly: boolean) {
    if (!key || !preference || saving) return;
    setSaving(true);
    localInSession.add(key);
    setPreference('local');
    try {
      // Keep a device fallback until HERA confirms the account-wide preference.
      // Start the authenticated write in this session, before waiting for storage.
      const [result] = await Promise.allSettled([
        setAssistantLocalOnly(localOnly),
        localOnly ? AsyncStorage.setItem(key, 'local') : undefined,
      ]);
      if (result.status === 'rejected') throw result.reason;
      await AsyncStorage.removeItem(key);
      localInSession.delete(key);
      setPreference(localOnly ? 'local' : 'automatic');
    } catch {
      setPreference('unavailable');
    } finally {
      setSaving(false);
    }
  }

  async function interpretation(): Promise<'openai-v1' | 'local'> {
    if (local || saving) return 'local';
    // Another tab may have disabled sharing since this chat was opened.
    const current = await (preference === null ? opening.current : readPreference(key));
    if (!current) return 'local';
    if (current !== 'automatic') setPreference(current);
    return current === 'automatic' ? 'openai-v1' : 'local';
  }

  return { local, save, interpretation, disabled: !key || !preference || saving, failed: preference === 'unavailable' };
}
