import { PrivacyControlsContext, PrivacyControlsVisibleContext } from './PrivacyPreferences';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, BackHandler, Linking, Platform, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAuth } from '../../contexts/AuthContext';
import { useTheme } from '../../contexts/ThemeContext';
import api from '../../services/api';
import { configureAnalytics, reset } from '../../services/analyticsService';
import { loadCampaign, pausedCampaign, saveCampaign, stopCampaign, type CampaignSettings } from '../../services/campaignConsent';
import { Switch } from 'react-native';
import { getErrorMessage } from '../../constants/errors';
import { Button } from './Button';
import { AnimatedPressable } from './AnimatedPressable';
import { borderRadius, spacing } from '../../constants/colors';

const VERSION = '2026-09-20';
const STORAGE = 'hera:visitor-analytics-preference';
type Preference = { enabled: boolean; version: string; decidedAt: string | null };
export function PrivacyControls({ children }: { children?: React.ReactNode }) {
  const { user, isInitialized } = useAuth();
  const { theme } = useTheme();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const edgeSpacing = width < 768 ? spacing.sm + spacing.xs : spacing.xl;
  const [preference, setPreference] = useState<Preference | null>(null);
  const [open, setOpen] = useState(false);
  const [campaign, setCampaign] = useState<CampaignSettings>();
  const [ads, setAds] = useState(false);
  const [stats, setStats] = useState(false);
  const [campaignError, setCampaignError] = useState(false);
  const identity = useRef<string | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const generation = useRef(0);
  const saving = useRef(false);
  const editing = useRef(false);
  editing.current = open;
  useEffect(() => {
    if (!open || Platform.OS === 'web') return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!saving.current) setOpen(false);
      return true;
    });
    return () => subscription.remove();
  }, [open]);
  const load = useCallback(async () => {
    const revision = ++generation.current;
    stopCampaign();
    reset();
    try {
      let next: Preference | null = null;
      if (user) next = (await api.get<Preference>('/legal/preferences')).data;
      else {
        const raw = await AsyncStorage.getItem(STORAGE);
        if (raw) {
          const parsed: unknown = JSON.parse(raw);
          if (parsed && typeof parsed === 'object' && 'version' in parsed && parsed.version === VERSION && 'enabled' in parsed && typeof parsed.enabled === 'boolean') next = { enabled: parsed.enabled, version: VERSION, decidedAt: 'local' };
        }
      }
      if (revision !== generation.current) return;
      setPreference(next); setError('');
      setStats(next?.enabled === true && next.version === VERSION);
      configureAnalytics(next?.enabled === true && next.version === VERSION);
      const requested = Platform.OS === 'web' && new URLSearchParams(window.location.search).get('preferencias') === 'cookies';
      if (Platform.OS !== 'web' && !next?.decidedAt) setOpen(true);
      if (requested) {
        const target = new URL(window.location.href);
        target.searchParams.delete('preferencias');
        window.history.replaceState(window.history.state, '', target.href);
      }
      try {
        const settings = await loadCampaign(user);
        if (revision !== generation.current) return;
        setCampaign(settings); setAds(settings?.enabled === true); setCampaignError(false);
        if (!next?.decidedAt || requested || (settings && !settings.decided)) setOpen(true);
      } catch {
        if (revision === generation.current) {
          const paused = pausedCampaign(user);
          setCampaign(paused); setAds(paused?.enabled === true);
          setCampaignError(true);
          if (!next?.decidedAt || requested) setOpen(true);
        }
      }
    } catch (cause) { if (revision === generation.current) setError(getErrorMessage(cause, 'No hemos podido cargar tu elección. Las estadísticas de uso siguen desactivadas.')); }
  }, [user?.id, user?.type]);
  useEffect(() => {
    reset(); setPreference(null); setOpen(false);
    const principal = user?.id ?? 'visitor';
    stopCampaign(isInitialized && identity.current !== undefined && identity.current !== principal);
    if (isInitialized) identity.current = principal;
    setCampaign(undefined); setAds(false); setCampaignError(false);
    if (!isInitialized) return;
    void load();
    const refresh = () => { if (!saving.current && !editing.current) void load(); };
    const sub = AppState.addEventListener('change', state => { if (state === 'active') refresh(); });
    if (Platform.OS === 'web') window.addEventListener('focus', refresh);
    return () => { generation.current++; reset(); sub.remove(); if (Platform.OS === 'web') window.removeEventListener('focus', refresh); };
  }, [load, isInitialized]);
  const save = async (enabled: boolean, measurement = false) => {
    if (saving.current) return;
    saving.current = true; setBusy(true); setError(''); reset();
    const revision = ++generation.current;
    try {
      const next = { enabled, version: VERSION, decidedAt: new Date().toISOString() };
      let failedCampaign = false;
      if (campaign) {
        try {
          await saveCampaign(campaign, measurement);
          if (revision !== generation.current) return;
          setCampaign({...campaign, enabled:measurement, decided:true}); setAds(measurement); setCampaignError(false);
        } catch {
          if (revision !== generation.current) return;
          failedCampaign = true;
          setCampaignError(true);
          setError('No se pudo completar el cambio de medición. Vuelve a intentarlo con conexión.');
        }
      }
      if (user) await api.put('/legal/preferences', { enabled, version: VERSION });
      else await AsyncStorage.setItem(STORAGE, JSON.stringify(next));
      if (revision !== generation.current) return;
      setPreference(next); setStats(enabled); configureAnalytics(enabled);
      if (!failedCampaign) setOpen(false);
    } catch (cause) { if (revision === generation.current) setError(getErrorMessage(cause)); }
    finally { saving.current = false; setBusy(false); }
  };
  return <PrivacyControlsContext.Provider value={() => {setAds(campaign?.enabled === true); setStats(preference?.enabled === true); setOpen(true);}}>
    <PrivacyControlsVisibleContext.Provider value={open}>
    {children}
    {open ? <View style={[styles.overlay, {
      paddingTop: insets.top + edgeSpacing,
      paddingBottom: insets.bottom + edgeSpacing,
      paddingLeft: insets.left + edgeSpacing,
      paddingRight: insets.right + edgeSpacing,
    }]}>
      <View style={[styles.card, { backgroundColor: theme.bgCard, borderColor: theme.border, shadowColor: theme.shadowStrong }]}>
        <ScrollView style={styles.scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.heading}>
            <Text accessibilityRole="header" aria-level={2} style={[styles.title, { color: theme.textPrimary, fontFamily: theme.fontSansSemiBold }]}>Tu privacidad</Text>
            <AnimatedPressable accessibilityRole="button" accessibilityLabel="Cerrar aviso de privacidad" disabled={busy}
              onPress={() => setOpen(false)} hoverLift={false} style={styles.close}>
              <Ionicons name="close-outline" size={20} color={theme.textSecondary} />
            </AnimatedPressable>
          </View>
          <Text style={[styles.description, { color: theme.textSecondary, fontFamily: theme.fontSans }]}>Usamos lo esencial para que HERA funcione con seguridad. Con tu permiso, recogemos estadísticas de uso para mejorarla. Puedes cambiar tu elección cuando quieras y tendrás las mismas funciones.</Text>
          {campaignError && <Button variant="ghost" size="small" disabled={busy} onPress={() => void load()}>Reintentar conexión de campañas</Button>}
          {campaign && <>
            {campaign.paused && <Text style={{color:theme.textSecondary}}>La medición está pausada. Puedes retirar tu permiso anterior.</Text>}
            <View style={styles.option}><Text style={{color:theme.textPrimary}}>Estadísticas de uso</Text><Switch disabled={busy} accessibilityLabel="Estadísticas de uso" value={stats} onValueChange={setStats}/></View>
            <View style={styles.option}><Text style={{color:theme.textPrimary,flex:1}}>Medición de campañas</Text><Switch disabled={busy || (campaign.paused && !campaign.enabled)} accessibilityLabel="Medición de campañas" value={ads} onValueChange={setAds}/></View>
            <Text style={[styles.description,{color:theme.textSecondary}]}>En este navegador, HERA puede recordar el último anuncio durante 30 días y vincularlo a tus reservas, asistencia y pagos de atención psicológica para medir sus resultados. {campaign.send ? 'Con tu permiso explícito, también comunicará a Google Ads el identificador de clic y cuándo confirmas una primera cita o haces un primer pago. Esto puede revelar que has buscado atención psicológica. No se usará para personalizar anuncios.' : 'Esta elección permite la medición interna en HERA.'} Puedes retirar el permiso en Preferencias de privacidad.</Text>
          </>}
          {preference?.decidedAt ? <Text style={[styles.status, { color: theme.textSecondary, fontFamily: theme.fontSans }]}>Estadísticas de uso: {preference.enabled ? 'activadas' : 'desactivadas'}</Text> : null}
          {error ? <Text accessibilityRole="alert" style={[styles.description, { color: theme.warning, fontFamily: theme.fontSans }]}>{error}</Text> : null}
          <View style={styles.actions}>
            <Button size="small" variant="secondary" disabled={busy} style={styles.choice}
              accessibilityLabel={campaign ? 'Guardar selección' : 'Aceptar estadísticas de uso'} onPress={() => void save(campaign ? stats : true, ads)}>{campaign ? 'Guardar selección' : 'Aceptar'}</Button>
            <Button size="small" variant="secondary" disabled={busy} style={styles.choice}
              accessibilityLabel={campaign ? 'Rechazar todo' : 'Rechazar estadísticas de uso'}
              onPress={() => void save(false)}>{campaign ? 'Rechazar todo' : 'Rechazar'}</Button>
          </View>
          <View style={[styles.footer, { borderColor: theme.borderLight }]}>
            <Button size="small" variant="ghost" style={styles.legalLink} textStyle={styles.legalText}
              accessibilityRole="link" accessibilityLabel="Leer política de privacidad"
              onPress={() => void Linking.openURL('https://www.health-hera.com/legal/privacidad')}>Privacidad</Button>
            <Button size="small" variant="ghost" style={styles.legalLink} textStyle={styles.legalText}
              accessibilityRole="link" accessibilityLabel="Leer política de cookies"
              onPress={() => void Linking.openURL('https://www.health-hera.com/legal/cookies')}>Cookies</Button>
          </View>
        </ScrollView>
      </View>
    </View> : null}
    </PrivacyControlsVisibleContext.Provider>
  </PrivacyControlsContext.Provider>;
}

const styles = StyleSheet.create({
  option: { flexDirection: 'row', alignItems:'center', justifyContent:'space-between', gap:spacing.sm },
  overlay: { pointerEvents: 'box-none', position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, zIndex: 1000, justifyContent: 'flex-end', alignItems: 'flex-end' },
  card: {
    width: '100%', maxWidth: 480, maxHeight: '100%', borderWidth: 1, borderRadius: borderRadius.lg,
    shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.5, shadowRadius: 16, elevation: 8,
  },
  scroll: { flexGrow: 0, borderRadius: borderRadius.lg },
  content: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm, paddingBottom: spacing.xs, gap: spacing.sm },
  heading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontSize: 18, lineHeight: 24, flexShrink: 1 },
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginRight: -spacing.sm },
  description: { fontSize: 14, lineHeight: 20 },
  status: { fontSize: 12, lineHeight: 18 },
  actions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.xs, marginBottom: spacing.xs },
  choice: { flex: 1, minHeight: 44, borderRadius: borderRadius.md, shadowOpacity: 0, elevation: 0 },
  footer: { flexDirection: 'row', gap: spacing.sm, borderTopWidth: 1 },
  legalLink: { minHeight: 44, paddingHorizontal: spacing.xs },
  legalText: { fontSize: 12, textDecorationLine: 'underline' },
});
