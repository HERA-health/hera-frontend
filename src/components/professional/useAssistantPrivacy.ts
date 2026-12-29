import { useEffect, useRef } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAuth } from '../../contexts/AuthContext';
import { getAssistantLocalOnly } from '../../services/professionalAssistantService';

// Both entry points remount the assistant when the signed-in account changes.
export function useAssistantPrivacy() {
  const { user } = useAuth();
  const key = user?.type === 'professional' && user.id ? 'hera_assistant_local_' + user.id : null;
  const localOnly = useRef<Promise<boolean> | null>(null);

  useEffect(() => {
    localOnly.current = key ? getAssistantLocalOnly().catch(() => true) : null;
  }, [key]);

  return async function getInterpretation(): Promise<'openai-v1' | 'local'> {
    if (!key || !localOnly.current || await localOnly.current) return 'local';
    // Older clients may have stored an objection that has not reached HERA yet.
    // Check on every send, including when another tab is still on that version.
    try {
      if (await AsyncStorage.getItem(key) === null) return 'openai-v1';
    } catch {
      // If the device preference cannot be checked, keep this chat local.
    }
    localOnly.current = Promise.resolve(true);
    return 'local';
  };
}
