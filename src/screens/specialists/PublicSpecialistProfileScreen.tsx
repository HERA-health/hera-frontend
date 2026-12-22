import { profileMetadata } from '../../seo/publicContent';
import { usePublicHtmlReady } from '../../seo/usePublicHtmlReady';
import { useDiscoveryRevalidation } from '../../hooks/useDiscoveryRevalidation';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React, { useCallback, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Button } from '../../components/common';
import { showAppAlert, useAppAlert } from '../../components/common/alert';
import { spacing } from '../../constants/colors';
import type { AppRouteProp, RootStackParamList } from '../../constants/types';
import type { Theme } from '../../constants/theme';
import { useAuth } from '../../contexts/AuthContext';
import { useTheme } from '../../contexts/ThemeContext';
import { useWebPageMetadata } from '../../hooks/useWebPageMetadata';
import * as specialistsService from '../../services/specialistsService';
import { PublicSpecialistProfileLayout } from '../specialist-profile/public/PublicSpecialistProfileLayout';
import { LandingHeader } from '../landing/components/LandingHeader';
import type { LandingSectionAnchor } from '../landing/types';
import { ProfilePackages } from '../../components/packages/ProfilePackages';
import { PublicProfileSkeleton } from '../specialist-profile/public/PublicProfileSkeleton';
import type {
  CertificateItem,
  Review,
  SelectedProfileSlot,
  Specialist,
} from '../specialist-profile/types';

export const PublicSpecialistProfileScreen: React.FC = () => {
  const route = useRoute<AppRouteProp<'PublicSpecialistProfile'>>();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList, 'PublicSpecialistProfile'>>();
  const appAlert = useAppAlert();
  const {
    isAuthenticated,
    user,
    verificationSubmitted,
  } = useAuth();
  const { theme, isDark } = useTheme();
  const { profileRef } = route.params ?? {};
  const styles = createStyles(theme, isDark);
  const [headerScrolled, setHeaderScrolled] = useState(false);
  const profileRequestRef = useRef(0);
  const loadedProfileRef = useRef<string | null>(null);
  const [specialist, setSpecialist] = useState<Specialist | null>(null);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [reviewsVisible, setReviewsVisible] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const [refreshError, setRefreshError] = useState<string | null>(null);
  const canBook = specialist
    ? specialist.offersOnline !== false || specialist.offersInPerson === true || specialist.offersPhone === true
    : false;
  const hasIndexableProfile = Boolean(
    !loading
    && !error
    && specialist?.isPubliclyListed === true
    && specialist.avatar
    && specialist.pricePerSession > 0,
  );
  // Crawlers must not observe a transient noindex while public data is still resolving.
  const shouldIndexProfilePage = loading || hasIndexableProfile;
  const canonicalProfileRef = specialist?.publicSlug ?? profileRef;

  usePublicHtmlReady(!loading);
  useWebPageMetadata({
    title: specialist ? profileMetadata(specialist).title : 'Hera | Perfil público',
    description: specialist
      ? profileMetadata(specialist).description
      : 'Consulta perfiles públicos de especialistas verificados en HERA.',
    canonicalPath: canonicalProfileRef
      ? `/especialista/${encodeURIComponent(canonicalProfileRef)}`
      : '/especialista',
    indexable: shouldIndexProfilePage,
    followLinks: true,
    openGraphType: 'profile',
    profileName: hasIndexableProfile ? specialist?.name : undefined,
    jobTitle: specialist?.professionalTypeLabel,
  });

  const loadSpecialistDetails = useCallback(async () => {
    const requestId = profileRequestRef.current + 1;
    profileRequestRef.current = requestId;
    const refreshing = loadedProfileRef.current === profileRef;
    try {
      if (!refreshing) {
        setLoading(true);
        setReviews([]);
        setReviewsVisible(false);
      }
      setError(null);
      setUnavailable(false);
      setRefreshError(null);
      if (!profileRef) throw new Error('No specialist profile reference provided');

      const data = await specialistsService.getPublicSpecialistDetails(profileRef);
      if (profileRequestRef.current !== requestId) return;
      loadedProfileRef.current = profileRef;
      setSpecialist(specialistsService.mapPublicSpecialistToProfile(data));
      setReviewsVisible(data.reviewCount !== null);
      setReviews(data.reviewCount !== null && data.reviewCount > 0 ? data.reviews : []);
    } catch (loadError: unknown) {
      if (profileRequestRef.current !== requestId) return;
      const unavailable = loadError instanceof specialistsService.PublicSpecialistProfileError
        && (loadError.status === 403 || loadError.status === 404 || loadError.status === 410);
      if (refreshing && !unavailable) {
        setRefreshError(loadError instanceof Error ? loadError.message : 'No se pudo actualizar el perfil.');
        // Do not retain an optional sensitive declaration after a failed revalidation.
        setSpecialist(current => current ? { ...current, reviewSources: [], combinedReviews: undefined, religionCode: null, religionOtherText: null } : null);
      } else {
        loadedProfileRef.current = null;
        setSpecialist(null);
        setReviews([]);
        setError(loadError instanceof Error ? loadError.message : 'Inténtalo de nuevo en unos segundos.');
        setUnavailable(unavailable || !profileRef);
      }
    } finally {
      if (profileRequestRef.current === requestId) setLoading(false);
    }
  }, [profileRef]);

  const handleBrowseSpecialists = useCallback(() => {
    // popTo preserves the directory's filters/scroll and replaces a direct-link profile
    // with the directory when it isn't already in the navigation stack.
    navigation.popTo('PublicSpecialists', undefined, { merge: true });
  }, [navigation]);

  useDiscoveryRevalidation(loadSpecialistDetails, false);

  useFocusEffect(useCallback(() => {
    void loadSpecialistDetails();
    return () => { profileRequestRef.current += 1; };
  }, [loadSpecialistDetails]));

  const handleBookSession = useCallback((selectedSlot?: SelectedProfileSlot, optionId?: string, initialVisitSchedule?: RootStackParamList['Booking']['initialVisitSchedule']) => {
    if (!specialist) return;
    if (!canBook) {
      showAppAlert(
        appAlert,
        'Reserva no disponible',
        'Este especialista no tiene modalidades de reserva activas en este momento.',
      );
      return;
    }
    if (isAuthenticated && user?.type !== 'client') {
      showAppAlert(appAlert, 'Información', 'No puedes reservar sesiones desde esta cuenta.');
      return;
    }
    const availableRoutes = navigation.getState().routeNames;
    if (isAuthenticated && availableRoutes.includes('RequiredLegalAcceptance')) {
      navigation.navigate('RequiredLegalAcceptance');
      return;
    }
    if (!availableRoutes.includes('Booking')) {
      showAppAlert(appAlert, 'Reserva no disponible', 'No se puede abrir la reserva en este momento. Vuelve a intentarlo desde tu espacio.');
      return;
    }

    const params: RootStackParamList['Booking'] = {
      specialistId: specialist.id,
      optionId,
      initialVisitSchedule,
      intentToken: route.params?.intentToken,
      ...(selectedSlot ? {
        initialDate: selectedSlot.date,
        initialSlotStartTime: selectedSlot.slot.startTime,
        initialSlotEndTime: selectedSlot.slot.endTime,
      } : {}),
    };
    navigation.navigate('Booking', params);
  }, [
    appAlert,
    canBook,
    isAuthenticated,
    navigation,
    specialist,
    user?.type,
    route.params?.intentToken,
  ]);

  const handleOpenCertificate = useCallback(async (certificate: CertificateItem) => {
    if (!specialist) return;
    try {
      await specialistsService.openPublicCertificateDocument(
        specialist.id,
        certificate.id,
        certificate.mimeType,
        certificate.documentUrl,
      );
    } catch (certificateError: unknown) {
      const message = certificateError instanceof Error
        ? certificateError.message
        : 'No se pudo abrir el certificado.';
      showAppAlert(appAlert, 'Error', message);
    }
  }, [appAlert, specialist]);

  const handleGoHome = useCallback(() => {
    if (!isAuthenticated) {
      navigation.reset({ index: 0, routes: [{ name: 'Landing' }] });
      return;
    }
    const workspaceRoute = navigation.getState().routeNames.includes('RequiredLegalAcceptance')
      ? 'RequiredLegalAcceptance'
      : user?.type === 'professional'
        ? (verificationSubmitted === false ? 'ProfessionalVerification' : 'ProfessionalHome')
        : user?.type === 'clinic'
          ? 'ClinicDashboard'
          : 'Home';
    navigation.reset({ index: 0, routes: [{ name: workspaceRoute }] });
  }, [
    isAuthenticated,
    navigation,
    user?.type,
    verificationSubmitted,
  ]);

  const navigateToSection = (section: LandingSectionAnchor) => navigation.navigate('Landing', { section });
  const canVisitLanding = navigation.getState().routeNames.includes('Landing');
  const renderHeader = () => (
    <LandingHeader
      onViewPlans={() => navigation.navigate('Pricing')}
      context="directory"
      surface="profile"
      isScrolled={headerScrolled}
      accessLabel={isAuthenticated ? 'Mi espacio' : 'Acceder'}
      onLogoPress={handleGoHome}
      onFindSpecialist={handleBrowseSpecialists}
      onExploreProfessionals={canVisitLanding ? () => navigation.navigate('ProfessionalSoftware') : undefined}
      onScrollToSection={canVisitLanding ? navigateToSection : undefined}
      onAccess={() => isAuthenticated ? handleGoHome() : navigation.navigate('Login', { userType: 'CLIENT' })}
    />
  );

  const professionalBanner = isAuthenticated && user?.type === 'professional' ? (
    <View style={styles.professionalBanner}>
      <Ionicons name="information-circle" size={20} color={theme.info} />
      <Text style={styles.professionalBannerText}>
        Estás viendo este perfil como profesional. Los pacientes pueden reservar sesiones desde esta página.
      </Text>
    </View>
  ) : null;

  if (loading) {
    return (
      <View style={styles.screen}>
        {renderHeader()}
        <PublicProfileSkeleton />
      </View>
    );
  }

  if (error || !specialist) {
    return (
      <View style={styles.screen}>
        {renderHeader()}
        <View style={styles.errorContainer}>
          <Ionicons name="alert-circle" size={64} color={theme.warning} />
          <Text style={styles.errorTitle}>{unavailable ? 'Perfil no disponible' : 'No hemos podido cargar el perfil'}</Text>
          <Text style={styles.errorText}>
            {unavailable ? 'Este perfil no existe o no está disponible en este momento.' : error}
          </Text>
          {!unavailable ? <Button fullWidth={false} style={styles.errorButton} onPress={() => void loadSpecialistDetails()}>Reintentar</Button> : null}
          <Button variant="outline" style={styles.errorButton} onPress={handleBrowseSpecialists}>Todos los especialistas</Button>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <PublicSpecialistProfileLayout
        header={renderHeader()}
        notice={<>{professionalBanner}{refreshError ? (
        <View style={{ padding: spacing.md, backgroundColor: theme.bgCard }} accessibilityRole="alert">
          <Text style={{ color: theme.textSecondary, fontFamily: theme.fontSans }}>
            No hemos podido actualizar el perfil. Mostramos la última información disponible.
          </Text>
          <Button variant="outline" size="small" onPress={() => void loadSpecialistDetails()}>Reintentar</Button>
        </View>
      ) : null}</>}
        onScrollChange={setHeaderScrolled}
        renderPackageAction={onModalVisibilityChange => <ProfilePackages presentation="dialog" specialistId={specialist.id} intentToken={route.params?.intentToken} onModalVisibilityChange={onModalVisibilityChange} />}
        initialOptionId={route.params?.optionId}
        specialist={specialist}
        reviews={reviews}
        reviewsVisible={reviewsVisible}
        canBook={canBook}
        isAuthenticated={isAuthenticated}
        isClient={user?.type === 'client'}
        onBrowseSpecialists={handleBrowseSpecialists}
        onBookSession={handleBookSession}
        onOpenCertificate={(certificate) => void handleOpenCertificate(certificate)}
        onReviewSubmitted={() => void loadSpecialistDetails()}
      />
    </View>
  );
};

const createStyles = (
  theme: Theme,
  isDark: boolean,
) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.bgMuted },
  professionalBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: theme.borderLight,
    backgroundColor: isDark ? theme.bgElevated : theme.bgCard,
  },
  professionalBannerText: {
    flex: 1,
    fontSize: 14,
    lineHeight: 20,
    color: theme.textSecondary,
  },
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.xl,
  },
  errorTitle: {
    marginTop: spacing.md,
    fontSize: 20,
    fontFamily: theme.fontHeading,
    color: theme.textPrimary,
  },
  errorText: {
    maxWidth: 320,
    marginTop: spacing.sm,
    fontSize: 15,
    lineHeight: 21,
    color: theme.textSecondary,
    textAlign: 'center',
  },
  errorButton: { minWidth: 220, marginTop: spacing.lg },
});

export default PublicSpecialistProfileScreen;
