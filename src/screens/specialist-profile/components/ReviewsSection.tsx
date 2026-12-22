import React, { useMemo, useState } from 'react';
import { ActivityIndicator, View, Text, StyleSheet, TextInput } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { ReviewsSectionProps } from '../types';
import { ReviewCard } from './ReviewCard';
import { spacing, borderRadius } from '../../../constants/colors';
import { useTheme } from '../../../contexts/ThemeContext';
import type { Theme } from '../../../constants/theme';
import { AnimatedPressable, Button } from '../../../components/common';
import {
  canReviewSpecialist,
  requestPublicReviewLink,
  type CanReviewSpecialistReason,
} from '../../../services/reviewsService';
import ReviewModal from '../../sessions/components/ReviewModal';
import { ProfileDisclosureSection } from './ProfileDisclosureSection';
import { ReviewBreakdown } from '../../../components/reviews/ReviewBreakdown';
import { formatRating } from '../../../utils/reviewSources';

const STRINGS = {
  title: 'Reseñas de clientes',
  reviews: 'reseñas',
  emptyTitle: 'Sin reseñas todavía',
  seeAll: 'Ver todas las reseñas',
};

const isValidEmail = (email: string): boolean =>
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());

const getDirectReviewBlockedMessage = (
  reason?: CanReviewSpecialistReason
): string => {
  if (reason === 'CLIENT_EMAIL_REQUIRED') {
    return 'Necesitamos un email asociado a tu cuenta para poder verificar y publicar tu reseña.';
  }

  if (reason === 'SPECIALIST_NOT_FOUND') {
    return 'No se pudo validar este perfil de especialista.';
  }

  return 'Para dejar una reseña necesitas haber completado una sesión HERA con este especialista.';
};

export const ReviewsSection: React.FC<ReviewsSectionProps> = ({
  editorial = false,
  reviewSources = [],
  combinedReviews,
  specialistId,
  specialistName = 'tu especialista',
  specialistAvatar,
  reviews,
  rating,
  reviewCount,
  onSeeAllPress,
  onReviewSubmitted,
  isAuthenticated = false,
  isClient = false,
}) => {
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [requestOpen, setRequestOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [requesting, setRequesting] = useState(false);
  const [requestSent, setRequestSent] = useState(false);
  const [requestError, setRequestError] = useState<string | null>(null);
  const [directReviewSessionId, setDirectReviewSessionId] = useState<string | null>(null);
  const [directReviewLoading, setDirectReviewLoading] = useState(false);
  const [directReviewMessage, setDirectReviewMessage] = useState<string | null>(null);

  const hasReviews = reviewCount > 0 && reviews.length > 0;
  const [expandedList, setExpandedList] = useState(false);
  const previewSize = editorial ? 2 : 3;
  const displayedReviews = expandedList ? reviews : reviews.slice(0, previewSize);
  const remaining = reviews.length - previewSize;
  const reviewCountLabel = reviewCount === 1 ? 'reseña' : STRINGS.reviews;
  const disclosureSummary = reviewCount > 0
    ? `${formatRating(rating)} · ${reviewCount} ${reviewCountLabel} ${reviewCount === 1 ? 'verificada' : 'verificadas'}`
    : STRINGS.emptyTitle;

  const canUseDirectReview = Boolean(isAuthenticated && isClient && specialistId);
  const showAddReviewCta = Boolean(specialistId && (!isAuthenticated || isClient));

  const handleDirectReview = async () => {
    if (!specialistId) {
      return;
    }

    try {
      setDirectReviewLoading(true);
      setDirectReviewMessage(null);
      setRequestOpen(false);

      const result = await canReviewSpecialist(specialistId);

      if (result.canReview && result.sessionId) {
        setDirectReviewSessionId(result.sessionId);
        return;
      }

      setDirectReviewMessage(getDirectReviewBlockedMessage(result.reason));
    } catch {
      setDirectReviewMessage('No se pudo comprobar si puedes dejar una reseña ahora mismo.');
    } finally {
      setDirectReviewLoading(false);
    }
  };

  const handleAddReviewPress = () => {
    setRequestError(null);
    setDirectReviewMessage(null);

    if (canUseDirectReview) {
      void handleDirectReview();
      return;
    }

    setRequestOpen((open) => {
      const nextOpen = !open;
      if (nextOpen) {
        setRequestSent(false);
      }
      return nextOpen;
    });
  };

  const handleReviewSuccess = () => {
    setDirectReviewSessionId(null);
    onReviewSubmitted?.();
  };

  const handleRequestLink = async () => {
    const trimmedEmail = email.trim();

    if (!specialistId) {
      return;
    }

    if (!isValidEmail(trimmedEmail)) {
      setRequestError('Introduce un email válido.');
      return;
    }

    try {
      setRequesting(true);
      setRequestError(null);
      await requestPublicReviewLink(specialistId, trimmedEmail);
      setRequestSent(true);
    } catch {
      setRequestSent(true);
    } finally {
      setRequesting(false);
    }
  };

  const hasSources = reviewSources.length > 0;
  const showSummary = hasSources || (editorial && reviewCount > 0);
  const moreLabel = expandedList ? 'Ver menos opiniones' : editorial ? `Cargar más opiniones (${remaining})` : STRINGS.seeAll;
  const content = (
    <View testID={showSummary ? 'reviews-disclosure' : undefined} style={editorial ? styles.editorialBody : styles.body}>
      {showSummary && (
        <ReviewBreakdown hera={{ rating, reviewCount }} combined={combinedReviews} sources={reviewSources} />
      )}
      {hasReviews && (
        <>
          <View style={styles.grid}>
            {displayedReviews.map(review => <ReviewCard key={review.id} review={review} />)}
          </View>
          {remaining > 0 && (
            <AnimatedPressable accessibilityRole="button" style={[styles.outlineButton, styles.moreButton]}
              onPress={onSeeAllPress ?? (() => setExpandedList(open => !open))} hoverLift={false} pressScale={0.98}>
              <Text style={styles.buttonText}>{moreLabel}</Text>
            </AnimatedPressable>
          )}
        </>
      )}

      {!editorial && hasReviews && <Text style={styles.emptyText}>{reviewCount === 1 ? 'Sesión verificada' : 'Sesiones verificadas'}</Text>}
      {showAddReviewCta && (
        <AnimatedPressable
          style={[styles.outlineButton, editorial && hasReviews && styles.inlineButton]}
          onPress={handleAddReviewPress}
          disabled={directReviewLoading}
          hoverLift={false}
          pressScale={0.98}
          accessibilityRole="button"
          accessibilityLabel={editorial ? 'Deja tu opinión' : 'Añadir tu opinión'}
          accessibilityState={{ disabled: directReviewLoading, expanded: canUseDirectReview ? undefined : requestOpen }}
        >
          {directReviewLoading && <ActivityIndicator size="small" color={theme.primary} />}
          <Text style={styles.buttonText}>
            {editorial ? <>¿Has tenido una sesión con {specialistName}? <Text style={styles.action}>Deja tu opinión</Text></> : 'Añadir tu opinión'}
          </Text>
        </AnimatedPressable>
      )}
      {directReviewMessage ? (
        <View style={styles.directReviewMessage}>
          <Ionicons name="information-circle-outline" size={18} color={theme.primary} />
          <Text style={styles.directReviewMessageText}>{directReviewMessage}</Text>
        </View>
      ) : null}

      {requestOpen && specialistId && !canUseDirectReview ? (
        <View style={styles.requestBox}>
          {requestSent ? (
            <View style={styles.requestConfirmation}>
              <Ionicons name="mail-outline" size={20} color={theme.primary} />
              <Text style={styles.requestConfirmationText}>
                Revisa tu correo. Si este email está asociado a una sesión HERA completada con este especialista, recibirás un enlace para dejar o editar tu opinión.
              </Text>
            </View>
          ) : (
            <>
              <Text style={styles.requestLabel}>Recibe tu enlace verificado</Text>
              <View style={styles.requestControls}>
                <TextInput
                  value={email}
                  onChangeText={setEmail}
                  placeholder="tu@email.com"
                  placeholderTextColor={theme.textMuted}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  editable={!requesting}
                  style={styles.emailInput}
                />
                <Button
                  variant="primary"
                  size="medium"
                  onPress={() => void handleRequestLink()}
                  disabled={requesting}
                  loading={requesting}
                  icon={<Ionicons name="mail-outline" size={16} color={theme.actionPrimaryText} />}
                >
                  Enviar enlace
                </Button>
              </View>
              {requestError ? (
                <Text style={styles.requestError}>{requestError}</Text>
              ) : (
                <Text style={styles.requestHelp}>
                  Solo se enviará si este email corresponde a una sesión privada HERA completada con este especialista.
                </Text>
              )}
            </>
          )}
        </View>
      ) : null}
      {!hasReviews && !hasSources && (
        <Text style={styles.emptyText}>Los pacientes ya pueden añadir opiniones verificadas después de completar su sesión.</Text>
      )}
    </View>
  );

  return (
    <View style={editorial ? styles.editorialContainer : styles.container}>
      {showSummary ? content : (
        <ProfileDisclosureSection
          editorial={editorial}
          title={editorial ? 'Valoraciones' : STRINGS.title}
          iconName={editorial ? undefined : 'star-outline'}
          summary={disclosureSummary}
          defaultExpanded={!editorial}
          testID="reviews-disclosure"
          variant={editorial ? 'section' : 'surface'}
        >
          {content}
        </ProfileDisclosureSection>
      )}

      <ReviewModal
        visible={Boolean(directReviewSessionId)}
        sessionId={directReviewSessionId ?? ''}
        specialistName={specialistName}
        specialistAvatar={specialistAvatar}
        onClose={() => setDirectReviewSessionId(null)}
        onSuccess={handleReviewSuccess}
      />
    </View>
  );
};

const createStyles = (theme: Theme) => StyleSheet.create({
  container: {
    backgroundColor: theme.bgCard,
    borderRadius: borderRadius.lg,
    borderWidth: 1,
    borderColor: theme.borderLight,
  },
  body: { gap: spacing.md, paddingHorizontal: spacing.xl, paddingBottom: spacing.xl },
  editorialContainer: { borderTopWidth: 1, borderTopColor: theme.borderLight },
  editorialBody: { gap: 20, paddingTop: spacing.md, paddingBottom: spacing.sm },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 14 },
  outlineButton: {
    alignSelf: 'flex-start', maxWidth: '100%', minHeight: 46, paddingVertical: 11,
    paddingHorizontal: 18, borderRadius: borderRadius.full,
    flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderColor: theme.borderStrong, backgroundColor: theme.bgCard,
  },
  moreButton: { alignSelf: 'center' },
  inlineButton: { alignSelf: 'center', borderWidth: 0, backgroundColor: 'transparent', paddingHorizontal: 0 },
  action: { fontFamily: theme.fontSansSemiBold },
  buttonText: {
    flexShrink: 1, textAlign: 'center', color: theme.textPrimary,
    fontSize: 16, lineHeight: 22, fontFamily: theme.fontSans,
  },
  requestBox: {
    gap: spacing.sm,
    padding: spacing.md,
    marginBottom: spacing.md,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: theme.borderLight,
    backgroundColor: theme.bgElevated,
  },
  requestLabel: {
    color: theme.textPrimary,
    fontSize: 14,
    lineHeight: 20,
    fontFamily: theme.fontSansSemiBold,
  },
  requestControls: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    alignItems: 'center',
  },
  emailInput: {
    flex: 1,
    minWidth: 220,
    minHeight: 44,
    borderWidth: 1,
    borderColor: theme.border,
    borderRadius: borderRadius.md,
    backgroundColor: theme.bgCard,
    color: theme.textPrimary,
    paddingHorizontal: spacing.md,
    fontSize: 14,
    fontFamily: theme.fontSans,
  },
  requestHelp: {
    color: theme.textMuted,
    fontSize: 12,
    lineHeight: 18,
    fontFamily: theme.fontSans,
  },
  requestError: {
    color: theme.error,
    fontSize: 12,
    lineHeight: 18,
    fontFamily: theme.fontSansSemiBold,
  },
  requestConfirmation: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  requestConfirmationText: {
    flex: 1,
    color: theme.textSecondary,
    fontSize: 13,
    lineHeight: 20,
    fontFamily: theme.fontSans,
  },
  directReviewMessage: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    padding: spacing.md,
    marginBottom: spacing.md,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: theme.primaryAlpha20,
    backgroundColor: theme.primaryAlpha12,
  },
  directReviewMessageText: {
    flex: 1,
    color: theme.textSecondary,
    fontSize: 13,
    lineHeight: 20,
    fontFamily: theme.fontSans,
  },
  emptyText: {
    color: theme.textSecondary,
    fontSize: 14,
    lineHeight: 21,
    fontFamily: theme.fontSans,
  },
});

export default ReviewsSection;
