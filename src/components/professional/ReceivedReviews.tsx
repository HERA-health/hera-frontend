import React, { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useTheme } from '../../contexts/ThemeContext';
import { getMyReviews } from '../../services/reviewsService';
import { ReviewCard } from '../../screens/specialist-profile/components/ReviewCard';
import type { Review } from '../../screens/specialist-profile/types';
import { Button } from '../common/Button';

const previewSize = 2;

export function ReceivedReviews({ hidden }: { hidden: boolean }) {
  const { theme } = useTheme();
  const [reviews, setReviews] = useState<Review[]>();
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const [expanded, setExpanded] = useState(false);

  useFocusEffect(useCallback(() => {
    let active = true;
    setFailed(false);
    setReviews(undefined);
    setExpanded(false);
    void getMyReviews().then(items => {
      if (active) setReviews(items);
    }).catch(() => {
      if (active) setFailed(true);
    });
    return () => { active = false; };
  }, [retry]));

  if (hidden) return null;
  const body = { fontFamily: theme.fontSans, color: theme.textSecondary, fontSize: 15, lineHeight: 22 };
  return (
    <View style={styles.section}>
      <Text accessibilityRole="header" style={{ fontFamily: theme.fontSansBold, color: theme.textPrimary, fontSize: 18 }}>
        Opiniones recibidas en HERA{reviews?.length ? ' (' + reviews.length + ')' : ''}
      </Text>
      {failed ? (
        <View style={styles.retry}>
          <Text accessibilityRole="alert" style={body}>No hemos podido cargar tus opiniones.</Text>
          <Button size="small" variant="outline" onPress={() => setRetry(value => value + 1)}>Reintentar</Button>
        </View>
      ) : !reviews ? (
        <Text style={body} accessibilityLiveRegion="polite">Cargando opiniones…</Text>
      ) : reviews.length === 0 ? (
        <Text style={body}>Cuando tus pacientes compartan su experiencia después de una sesión, podrás leer sus opiniones aquí.</Text>
      ) : (
        <>
          <View style={styles.grid}>
            {(expanded ? reviews : reviews.slice(0, previewSize)).map(review => <ReviewCard key={review.id} review={review} compact />)}
          </View>
          {reviews.length > previewSize && (
            <Button style={styles.toggle} size="small" variant="outline" accessibilityState={{ expanded }}
              onPress={() => setExpanded(open => !open)}>
              {expanded ? 'Ver menos opiniones' : 'Ver todas las opiniones'}
            </Button>
          )}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 14 },
  retry: { alignItems: 'flex-start', gap: 8 },
  toggle: { alignSelf: 'center' },
});
