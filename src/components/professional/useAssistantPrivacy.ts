import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAuth } from '../../contexts/AuthContext';
import { getAssistantLocalOnly } from '../../services/professionalAssistantService';

export function useAssistantPrivacy() {
  const { user } = useAuth();
  const key = user?.type === 'professional' && user.id ? 'hera_assistant_local_' + user.id : null;
  return async function getInterpretation(): Promise<'openai-v2' | 'local'> {
    if (!key) return 'local';
    // Recheck older clients' pending objections as well as the account on every turn.
    try {
      if (await AsyncStorage.getItem(key) !== null || await getAssistantLocalOnly()) return 'local';
      return 'openai-v2';
    } catch {
      return 'local';
    }
  };
}
