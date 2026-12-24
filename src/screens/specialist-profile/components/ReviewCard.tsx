import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { ReviewCardProps } from '../types';
import { useTheme } from '../../../contexts/ThemeContext';
import { ReviewStars } from '../../../components/reviews/ReviewStars';

export const ReviewCard: React.FC<ReviewCardProps & { compact?: boolean }> = ({ review, compact = false }) => {
  const { theme } = useTheme();
  const date = new Date(review.date).toLocaleDateString('es-ES', {
    month: compact ? 'short' : 'long', year: 'numeric', timeZone: 'Europe/Madrid',
  });

  return (
    <View style={[styles.card, compact && styles.compact, { backgroundColor: theme.bgCard, boxShadow: `0 2px 6px ${theme.shadowNeutral}` }]}>
      <View style={styles.header}>
        <ReviewStars rating={review.rating} />
        <Text style={[styles.byline, compact && styles.shortByline, { fontFamily: theme.fontSans, color: theme.textSecondary }]}>
          <Text style={{ color: theme.textPrimary }}>{review.authorName}</Text>, {date}
        </Text>
      </View>
      <Text style={[styles.review, compact && styles.compactReview, { fontFamily: theme.fontSans, color: theme.textPrimary }]}>{review.text}</Text>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    flexBasis: '47%', flexGrow: 1, minWidth: 276, maxWidth: '100%',
    padding: 20, borderRadius: 18, gap: 12,
  },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 },
  byline: { fontSize: 15, lineHeight: 21, maxWidth: '100%' },
  review: { fontSize: 17, lineHeight: 25 },
  compact: { padding: 16, gap: 8, borderRadius: 14 },
  compactReview: { fontSize: 16, lineHeight: 23 },
  shortByline: { fontSize: 14, lineHeight: 20 },
});

export default ReviewCard;
