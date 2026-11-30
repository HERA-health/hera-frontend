import React, { useContext, useEffect, useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { NavigationContext } from '@react-navigation/native';
import { useTheme } from '../../contexts/ThemeContext';
import type { GoogleReviewSource } from '../../services/googleReviewSourceService';
import { Button } from '../common/Button';
import { GoogleMapsLink } from './GoogleMapsLink';
import { GooglePlaceWidget, googleWidgetAvailable } from './GooglePlaceWidget';

export function GoogleReviewsBlock({ source, specialistId }: { source: GoogleReviewSource; specialistId: string }) {
  const { theme } = useTheme();
  const navigation = useContext(NavigationContext);
  const [state, setState] = useState<'idle' | 'loading' | 'visible' | 'error'>('idle');
  useEffect(() => navigation?.addListener('blur', () => setState('idle')), [navigation]);
  const available = source.widgetEnabled && googleWidgetAvailable;
  const failed = !available || state === 'error';
  const showWidget = available && (state === 'loading' || state === 'visible');
  const body = { color: theme.textSecondary, fontFamily: theme.fontSans, fontSize: 14, lineHeight: 21 };
  return <View style={[styles.panel, { backgroundColor: theme.bgCard, borderColor: theme.borderLight }]}>
    <View style={styles.intro}>
      <View style={styles.source}>
        <Image accessible={false} source={require('../../../assets/google-maps.png')} style={styles.mark} />
        <Text accessibilityRole="header" aria-level={3} style={[styles.title, { color: theme.textPrimary, fontFamily: theme.fontSansSemiBold }]}>Opiniones en Google</Text>
      </View>
      {failed && <Text accessibilityLiveRegion="polite" style={body}>Ahora mismo no se pueden cargar aquí. Puedes consultarlas en Google Maps.</Text>}
    </View>
    {showWidget && <View style={styles.widget}>
      {state === 'loading' && <Text accessibilityLiveRegion="polite" style={body}>Cargando opiniones de Google…</Text>}
      <GooglePlaceWidget mode="reviews" value={source.placeId} publicSpecialistId={specialistId} onReady={() => setState('visible')} onError={() => setState('error')} />
    </View>}
    <View style={styles.actions}>
      {available && !showWidget && <Button variant="primary" size="small" style={styles.showButton} onPress={() => setState('loading')}>
        {state === 'error' ? 'Volver a intentar' : 'Mostrar reseñas de Google'}
      </Button>}
      <GoogleMapsLink placeId={source.placeId} label="Ver todas en Google" />
    </View>
  </View>;
}

const styles = StyleSheet.create({
  panel: {
    gap: 12, padding: 16, borderRadius: 16, borderWidth: 1,
  },
  intro: { gap: 6 },
  source: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  mark: { width: 26, height: 26 },
  title: { flexShrink: 1, fontSize: 18, lineHeight: 25 },
  widget: { minWidth: 0, gap: 8 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 16 },
  showButton: { minHeight: 44, shadowOpacity: 0, elevation: 0 },
});
