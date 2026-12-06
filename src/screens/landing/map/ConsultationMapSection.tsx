import React, { Component, useCallback, useEffect, useId, useRef, useState } from 'react';
import { ActivityIndicator, Platform, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Button } from '../../../components/common/Button';
import { StyledLogo } from '../../../components/common/StyledLogo';
import { useTheme } from '../../../contexts/ThemeContext';
import { useDiscoveryRevalidation } from '../../../hooks/useDiscoveryRevalidation';
import { getConsultationPoints, type ConsultationPoint } from '../../../services/consultationMapService';
import { PublicDiscoveryRateLimitError } from '../../../services/generalRateLimit';
import type ConsultationMap from './ConsultationMap';
import { loadConsultationMap } from './loadConsultationMap';

const unavailable = 'No se ha podido cargar el mapa de consultas.';

function samePoints(previous: ConsultationPoint[] | undefined, next: ConsultationPoint[]) {
  return previous?.length === next.length && previous.every((point, index) => {
    const updated = next[index];
    return point.profileRef === updated.profileRef && point.name === updated.name &&
      point.city === updated.city && point.country === updated.country && point.profession === updated.profession &&
      point.latitude === updated.latitude && point.longitude === updated.longitude;
  });
}

class MapErrorBoundary extends Component<React.PropsWithChildren<{ fallback: React.ReactNode }>, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? this.props.fallback : this.props.children; }
}

interface Props {
  onOpenSpecialist: (profileRef: string) => void;
  onViewAll: () => void;
}

export function ConsultationMapSection({ onOpenSpecialist, onViewAll }: Props) {
  const { theme, isDark } = useTheme();
  const { width } = useWindowDimensions();
  const compact = width < 720;
  const sideBySide = width >= 960;
  const height = compact ? 360 : 460;
  const id = useId();
  const [near, setNear] = useState(Platform.OS !== 'web');
  const [points, setPoints] = useState<ConsultationPoint[]>();
  const [dataError, setDataError] = useState<string>();
  const [moduleFailed, setModuleFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [MapView, setMapView] = useState<typeof ConsultationMap>();
  const pending = useRef<AbortController | null>(null);

  useEffect(() => {
    if (near) return;
    const element = document.getElementById(id);
    if (!element || typeof IntersectionObserver === 'undefined') {
      setNear(true);
      return;
    }
    // The landing scrolls inside a React Native Web ScrollView. A viewport
    // observer clips its margin at that container and starts only on arrival.
    const root = element.closest('#landing-scroll-view');
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) setNear(true);
    }, { root, rootMargin: '480px 0px' });
    observer.observe(element);
    return () => observer.disconnect();
  }, [near, id]);

  useEffect(() => {
    if (!near || MapView) return;
    let active = true;
    loadConsultationMap().then(module => {
      if (active) setMapView(() => module.default);
    }).catch(() => {
      if (active) setModuleFailed(true);
    });
    return () => { active = false; };
  }, [near, MapView, attempt]);

  const load = useCallback(async () => {
    if (!near) return;
    pending.current?.abort();
    const request = new AbortController();
    pending.current = request;
    setDataError(undefined);
    try {
      const current = await getConsultationPoints(request.signal);
      if (!request.signal.aborted) setPoints(previous => samePoints(previous, current) ? previous : current);
    } catch (error) {
      if (!request.signal.aborted) {
        setDataError(error instanceof PublicDiscoveryRateLimitError ? error.message : unavailable);
        setPoints(undefined);
      }
    }
  }, [near]);
  useEffect(() => {
    void load();
    return () => pending.current?.abort();
  }, [load]);
  useDiscoveryRevalidation(load);
  const open = useCallback(async (profileRef: string) => onOpenSpecialist(profileRef), [onOpenSpecialist]);
  const retry = () => {
    setModuleFailed(false);
    setAttempt(value => value + 1);
    void load();
  };
  if (points?.length === 0) return null;

  const loading = <ActivityIndicator accessibilityLabel="Cargando mapa de consultas" color={theme.primary} />;
  const fallback = <View style={styles.status}>
    <Text accessibilityRole="alert" style={{ fontFamily: theme.fontSans, color: theme.textPrimary }}>{dataError ?? unavailable}</Text>
    <View style={styles.actions}>
      <Button variant="outline" size="small" onPress={retry}>Reintentar</Button>
      <Button variant="ghost" size="small" onPress={onViewAll}>Explorar el directorio</Button>
    </View>
  </View>;

  return <View nativeID={id} style={[styles.section, { backgroundColor: theme.landingCanvas }]}>
    <View style={[styles.content, sideBySide && styles.row, { borderColor: theme.border }]}>
      <View style={[styles.intro, sideBySide && styles.sideIntro, { backgroundColor: theme.landingCta }]}>
        <View pointerEvents="none" aria-hidden importantForAccessibility="no-hide-descendants"
          style={[styles.watermark, !sideBySide && styles.headerWatermark]}>
          <StyledLogo variant="mark" tone="beigeLight" size={sideBySide ? 178 : 130} />
        </View>
        <View style={styles.introCopy}>
          <Text accessibilityRole="header" aria-level={2} style={[styles.title, {
            color: theme.landingCtaText, fontFamily: theme.fontDisplay,
            fontSize: compact ? 32 : 42, lineHeight: compact ? 36 : 46,
          }]}>Encuentra consulta presencial</Text>
          <Text style={{ color: theme.landingCtaMutedText, fontFamily: theme.fontSans, fontSize: 16, lineHeight: 23 }}>
            Selecciona un punto para ver quién atiende en esa zona.
          </Text>
        </View>
        {sideBySide && <View style={[styles.key, { borderColor: isDark ? theme.borderStrong : theme.primaryLight }]}>
          <View style={[styles.keyDot, { borderColor: theme.landingCtaText, backgroundColor: theme.primary }]} />
          <Text style={{ flexShrink: 1, color: theme.landingCtaText, fontFamily: theme.fontSans, fontSize: 14 }}>Ubicación aproximada por localidad</Text>
        </View>}
      </View>
      <View style={[styles.frame, sideBySide && styles.wideFrame, { height, backgroundColor: theme.surfaceWarm }]}>
        {dataError || moduleFailed ? fallback : !points || !MapView ? (near ? loading : null) :
          <MapErrorBoundary key={attempt} fallback={fallback}>
            <MapView points={points} dark={isDark} height={height} onOpenProfile={open}
              dom={{ useExpoDOMWebView: false, scrollEnabled: false, style: { height }, nestedScrollEnabled: true }} />
          </MapErrorBoundary>}
      </View>
    </View>
  </View>;
}

const styles = StyleSheet.create({
  section: { paddingHorizontal: 20, paddingBottom: 28 },
  content: { alignSelf: 'center', width: '100%', maxWidth: 1180, borderRadius: 22, borderWidth: 1, overflow: 'hidden' },
  row: { flexDirection: 'row' },
  intro: { overflow: 'hidden', paddingHorizontal: 22, paddingVertical: 22 },
  sideIntro: { width: '27%', minWidth: 264, maxWidth: 318, paddingHorizontal: 30, paddingTop: 58, paddingBottom: 28, justifyContent: 'space-between' },
  introCopy: { gap: 12, maxWidth: 560 },
  title: { letterSpacing: -1.3 },
  watermark: { position: 'absolute', right: -63, bottom: 42, opacity: .07 },
  headerWatermark: { right: -30, bottom: -34 },
  key: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 14, borderTopWidth: StyleSheet.hairlineWidth },
  keyDot: { width: 10, height: 10, borderRadius: 5, borderWidth: 2 },
  frame: { justifyContent: 'center', overflow: 'hidden' },
  wideFrame: { flex: 1, minWidth: 0 },
  status: { alignItems: 'center', gap: 12, padding: 18 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 10 },
});
