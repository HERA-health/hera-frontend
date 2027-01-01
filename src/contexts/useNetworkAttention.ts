import { useCallback, useEffect, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getNetworkAttention, subscribeNetworkChanges, type NetworkNotice } from '../services/networkAttention';
import { isGeneralRateLimited } from '../services/generalRateLimit';

export function useNetworkAttention(userId?: string) {
  const [result, setResult] = useState<{owner?: string; items: NetworkNotice[]; failed: boolean}>({items:[], failed:false});
  const [seen, setSeen] = useState('');
  const key = 'network-attention-seen-' + userId;
  const sequence = useRef(0);
  const refresh = useCallback(async () => {
    if (!userId || isGeneralRateLimited()) return;
    const request = ++sequence.current;
    try {
      const items = await getNetworkAttention();
      if (sequence.current === request) setResult({owner:userId, items, failed:false});
    } catch {
      if (sequence.current === request) setResult(old => ({owner:userId, items:old.owner === userId ? old.items : [], failed:true}));
    }
  }, [userId]);

  useEffect(() => {
    if (!userId) return;
    let active = true;
    setSeen('');
    void AsyncStorage.getItem(key).then(date => {
      if (active && date) setSeen(old => old || date);
    }).catch(() => { /* Keep notices marked as new if storage is unavailable. */ });
    void refresh();
    const unsubscribe = subscribeNetworkChanges(refresh);
    return () => { active = false; sequence.current++; unsubscribe(); };
  }, [refresh, key, userId]);

  const items = result.owner === userId ? result.items : [];
  const markSeen = useCallback((date:string) => {
    setSeen(date);
    // Persist only the latest timestamp. Tasks remain visible until resolved.
    void AsyncStorage.setItem(key, date).catch(() => { /* Session-only read state. */ });
  }, [key]);
  const current = !!userId && result.owner === userId;
  return { items, ready: current && !result.failed, failed: current && result.failed, refresh, seen, markSeen };
}
