import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useTheme } from '../../contexts/ThemeContext';
import { formatRating, providerNames, sourceDate, type ReviewScore, type ReviewSource } from '../../utils/reviewSources';
import { ReviewSourceLink } from './ReviewSourceLink';
import { ReviewStars } from './ReviewStars';

type Props = {
  hera: ReviewScore;
  combined?: ReviewScore;
  sources: ReviewSource[];
};

export function ReviewBreakdown({ hera, combined, sources }: Props) {
  const { theme } = useTheme();
  const { width, fontScale } = useWindowDimensions();
  const compact = width / fontScale < 360;
  const stackScore = width / fontScale < 410;
  const [expanded, setExpanded] = useState(false);
  const [showCriteria, setShowCriteria] = useState(false);
  const total = combined ?? hera;
  const externalCount = total.reviewCount - hera.reviewCount;
  const totalLabel = total.reviewCount + (total.reviewCount === 1 ? ' valoración' : ' valoraciones');
  const origin = !externalCount ? ' en HERA' : !hera.reviewCount ? ' de otras plataformas'
    : `, ${hera.reviewCount} en HERA y ${externalCount} en otras plataformas`;
  const externalLabel = externalCount + (externalCount === 1 ? ' reseña' : ' reseñas') + ' en otras plataformas';
  const text = { fontFamily: theme.fontSans, color: theme.textPrimary };
  const muted = { fontFamily: theme.fontSans, color: theme.textSecondary };
  const largestCount = Math.max(0, ...sources.map(source => source.reviewCount ?? 0));
  const countWidth = 61 + String(largestCount).length * 9;

  return (
    <View style={styles.section}>
      <View style={styles.heading}>
        <Text accessibilityRole="header" aria-level={2}
          style={[styles.title, compact && styles.compactTitle, { fontFamily: theme.fontDisplay, color: theme.textPrimary }]}>
          Valoraciones
        </Text>
        {hera.reviewCount > 0 && (
          <Pressable accessibilityRole="button" accessibilityLabel="Cómo se revisan" accessibilityState={{ expanded: showCriteria }} hitSlop={2}
            onPress={() => setShowCriteria(open => !open)}
            style={[styles.criteriaButton, compact && styles.compactCriteria, { backgroundColor: theme.successBg }]}>
            <Ionicons name="checkmark-circle-outline" size={17} color={theme.success} />
            <Text style={[text, styles.caption, compact && styles.compactCaption]}>Cómo se revisan</Text>
          </Pressable>
        )}
      </View>
      {showCriteria && hera.reviewCount > 0 && (
        <Text style={[muted, styles.explanation]}>
          Solo pueden opinar en HERA quienes han completado una sesión con este profesional.
          {externalCount > 0 && ` La media en HERA es de ${formatRating(hera.rating)} sobre 5. Para calcular la media global, cada valoración tiene el mismo peso. El profesional declara las cifras externas y HERA no las verifica.`}
        </Text>
      )}
      {total.reviewCount > 0 && (
        <View style={styles.summary}>
          <Text style={[styles.average, { fontFamily: theme.fontSansBold, color: theme.textPrimary }]}>
            {formatRating(total.rating)}
          </Text>
          <View style={styles.summaryLine}>
            <ReviewStars rating={total.rating} />
            <Text style={[muted, styles.summaryText]}>{totalLabel}{origin}</Text>
          </View>
        </View>
      )}
      {externalCount > 0 && (
        <View style={[styles.panel, { backgroundColor: theme.bgCard, boxShadow: `0 7px 16px ${theme.shadowNeutral}` }]}>
          <Pressable accessibilityRole="button" accessibilityLabel={externalLabel}
            accessibilityState={{ expanded }} onPress={() => setExpanded(open => !open)}
            style={styles.toggle}>
            <Text style={[text, styles.toggleText]}>{externalLabel}</Text>
            <Ionicons name={expanded ? 'close' : 'add'} size={21} color={theme.textSecondary} />
          </Pressable>
          {expanded && (
            <View style={[styles.details, stackScore && styles.compactDetails, { borderTopColor: theme.borderLight }]}>
              {sources.map(({ provider, url, declaredAt, rating, reviewCount }) => {
                if (rating === null || reviewCount === null) return null;
                return (
                  <View key={provider} style={styles.row}>
                    <View style={styles.source}>
                      <ReviewSourceLink url={url} label={providerNames[provider]} profile />
                      {declaredAt && <Text style={[muted, styles.date]}>Declaradas el {sourceDate(declaredAt)}</Text>}
                    </View>
                    <View style={stackScore ? styles.compactScore : styles.score}>
                      <View style={styles.score} accessible accessibilityLabel={formatRating(rating) + ' sobre 5'}>
                        <Ionicons name="star" color={theme.warningAmber} size={15} />
                        <Text style={[text, styles.rating]}>{formatRating(rating)}</Text>
                      </View>
                      <Text style={[muted, styles.count, !stackScore && { minWidth: countWidth }]}>
                        ({reviewCount} {reviewCount === 1 ? 'reseña' : 'reseñas'})
                      </Text>
                    </View>
                  </View>
                );
              })}
              <Text style={[muted, styles.caption, styles.note]}>
                El profesional declara estas cifras y HERA no las verifica.
              </Text>
            </View>
          )}
        </View>
      )}
      {sources.map(source => source.rating === null &&
        <ReviewSourceLink key={source.provider} url={source.url} label={'Ver opiniones en ' + providerNames[source.provider]} />)}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 18 },
  heading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 },
  title: { fontSize: 26, lineHeight: 34 },
  compactTitle: { fontSize: 23 },
  compactCriteria: { paddingHorizontal: 8, gap: 3 },
  compactCaption: { fontSize: 13 },
  criteriaButton: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 12, minHeight: 40, borderRadius: 24 },
  caption: { fontSize: 14, lineHeight: 20 },
  explanation: { fontSize: 15, lineHeight: 22, maxWidth: 630 },
  summary: { gap: 4, paddingBottom: 4 },
  average: { fontSize: 64, lineHeight: 68 },
  summaryLine: { flexDirection: 'row', alignItems: 'flex-start', gap: 7, maxWidth: 318 },
  summaryText: { flex: 1, fontSize: 16, lineHeight: 22 },
  panel: { borderRadius: 18 },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, paddingHorizontal: 20, paddingVertical: 14 },
  toggleText: { flex: 1, fontSize: 18, lineHeight: 24 },
  details: { borderTopWidth: 1, paddingHorizontal: 20, paddingVertical: 8, gap: 6 },
  compactDetails: { paddingHorizontal: 14 },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, paddingBottom: 8 },
  source: { flex: 1, minWidth: 112 },
  date: { fontSize: 14, lineHeight: 20, marginTop: -6 },
  score: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  compactScore: { alignItems: 'flex-end', gap: 3, paddingTop: 6 },
  rating: { fontSize: 18, lineHeight: 24, minWidth: 25, fontVariant: ['tabular-nums'] },
  count: { fontSize: 15, lineHeight: 22, textAlign: 'right', fontVariant: ['tabular-nums'] },
  note: { paddingVertical: 10 },
});
