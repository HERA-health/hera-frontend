import type { FooterSectionProps } from './types';
import { usePublicHtmlReady } from '../../seo/usePublicHtmlReady';
/**
 * LandingPage - HERA Mental Health Platform
 *
 * Production-ready landing page combining all sections.
 * Premium healthcare meets modern SaaS design.
 *
 * One public entry point with distinct patient and professional journeys.
 */

import { useDirectoryNavigation } from '../../hooks/useDirectoryNavigation';
import React, { useRef, useCallback, useEffect, useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  View,
  StatusBar,
  NativeSyntheticEvent,
  NativeScrollEvent,
  Platform,
  LayoutChangeEvent,
} from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { AppRouteProp, RootStackParamList } from '../../constants/types';
import { LandingHeader } from './components/LandingHeader';
import { HeroSection } from './components/HeroSection';
import { useTheme } from '../../contexts/ThemeContext';
import { useAuth } from '../../contexts/AuthContext';
import { createWebDeferredComponent } from '../../utils/createDeferredComponent';
import { useWebPageMetadata } from '../../hooks/useWebPageMetadata';
import * as analyticsService from '../../services/analyticsService';
import { trackProfessionalShowcaseEvent } from '../../services/professionalShowcaseAnalytics';
import type { ProfessionalSpecialtyValue } from '../../constants/professionalMatchingOptions';
import { topicForSpecialty } from '../../seo/publicContent';
import {
  LANDING_SECTION_NATIVE_IDS,
  LANDING_SCROLL_CONTENT_TOP_PADDING,
  isLandingSectionAnchor,
  type LandingSectionAnchor,
} from './types';

type NavigationProp = NativeStackNavigationProp<RootStackParamList, 'Landing'>;

type SectionLayout = {
  y: number;
  height: number;
};
type SectionLayouts = Partial<Record<LandingSectionAnchor, SectionLayout>>;
type DeferredSectionProps = Record<string, never>;
type ProfessionalCTASectionProps = {
  primaryActionLabel: string;
  showLoginAction: boolean;
  onProductTour: () => void;
  onViewPlans: () => void;
  onPrimaryAction: () => void;
  onLogin: () => void;
  onClinicAccess: () => void;
};
type FeaturedSpecialistsSectionProps = {
  onOpenSpecialist: (profileRef: string) => void;
  onViewAll: () => void;
  onQuestionnaire: () => void;
};
type SpecializationsSectionProps = {
  onSpecializationPress: (specializationId: ProfessionalSpecialtyValue) => void;
};
type FinalCTASectionProps = {
  onFindSpecialist: () => void;
  professionalActionLabel: string;
  onProfessionalAction: () => void;
};

const HEADER_SCROLL_THRESHOLD = 50;
const SCROLL_INDICATOR_THRESHOLD = 80;
const HEADER_HEIGHT = 80;
const DEFERRED_SECTIONS_DELAY_MS = 180;

const getRequestedLandingSection = (
  routeSection: LandingSectionAnchor | undefined
): LandingSectionAnchor | undefined => {
  if (routeSection) {
    return routeSection;
  }

  if (Platform.OS !== 'web' || typeof window === 'undefined') {
    return undefined;
  }

  const querySection = new URLSearchParams(window.location.search).get('section');

  return isLandingSectionAnchor(querySection) ? querySection : undefined;
};

const HowItWorksSection = createWebDeferredComponent<DeferredSectionProps>(
  () => require('./components/HowItWorksSection'),
  () => import('./components/HowItWorksSection'),
  { displayName: 'DeferredHowItWorksSection', exportName: 'HowItWorksSection' }
);
const FeaturedSpecialistsSection = createWebDeferredComponent<FeaturedSpecialistsSectionProps>(
  () => require('./components/FeaturedSpecialistsSection'),
  () => import('./components/FeaturedSpecialistsSection'),
  {
    displayName: 'DeferredFeaturedSpecialistsSection',
    exportName: 'FeaturedSpecialistsSection',
  }
);
const ConsultationMapSection = createWebDeferredComponent<Pick<FeaturedSpecialistsSectionProps, 'onOpenSpecialist' | 'onViewAll'>>(
  () => require('./map/ConsultationMapSection'),
  () => import('./map/ConsultationMapSection'),
  { displayName: 'DeferredConsultationMapSection', exportName: 'ConsultationMapSection' }
);
const TrustIndicatorsSection = createWebDeferredComponent<DeferredSectionProps>(
  () => require('./components/TrustIndicatorsSection'),
  () => import('./components/TrustIndicatorsSection'),
  {
    displayName: 'DeferredTrustIndicatorsSection',
    exportName: 'TrustIndicatorsSection',
  }
);
const AboutUsSection = createWebDeferredComponent<DeferredSectionProps>(
  () => require('./components/AboutUsSection'),
  () => import('./components/AboutUsSection'),
  { displayName: 'DeferredAboutUsSection', exportName: 'AboutUsSection' }
);
const ForSpecialistsSection = createWebDeferredComponent<ProfessionalCTASectionProps>(
  () => require('./components/ForSpecialistsSection'),
  () => import('./components/ForSpecialistsSection'),
  {
    displayName: 'DeferredForSpecialistsSection',
    exportName: 'ForSpecialistsSection',
  }
);
const SpecializationsSection = createWebDeferredComponent<SpecializationsSectionProps>(
  () => require('./components/SpecializationsSection'),
  () => import('./components/SpecializationsSection'),
  {
    displayName: 'DeferredSpecializationsSection',
    exportName: 'SpecializationsSection',
  }
);
const FAQSection = createWebDeferredComponent<DeferredSectionProps>(
  () => require('./components/FAQSection'),
  () => import('./components/FAQSection'),
  { displayName: 'DeferredFAQSection', exportName: 'FAQSection' }
);
const FinalCTASection = createWebDeferredComponent<FinalCTASectionProps>(
  () => require('./components/FinalCTASection'),
  () => import('./components/FinalCTASection'),
  { displayName: 'DeferredFinalCTASection', exportName: 'FinalCTASection' }
);
const FooterSection = createWebDeferredComponent<FooterSectionProps>(
  () => require('./components/FooterSection'),
  () => import('./components/FooterSection'),
  { displayName: 'DeferredFooterSection', exportName: 'FooterSection' }
);

export const LandingPage: React.FC = () => {
  const navigation = useNavigation<NavigationProp>();
  const {
    isAuthenticated,
    user,
    legalStatusSnapshot,
    verificationSubmitted,
  } = useAuth();
  const route = useRoute<AppRouteProp<'Landing'>>();
  const requestedLandingSection = getRequestedLandingSection(route.params?.section);
  const { theme, isDark } = useTheme();
  const scrollViewRef = useRef<ScrollView>(null);
  const sectionLayouts = useRef<SectionLayouts>({});
  const pendingSectionScroll = useRef<LandingSectionAnchor | null>(null);
  const headerScrolledRef = useRef(false);
  const scrollIndicatorVisibleRef = useRef(true);

  const [headerScrolled, setHeaderScrolled] = useState(false);
  const [showScrollIndicator, setShowScrollIndicator] = useState(true);
  const [showDeferredSections, setShowDeferredSections] = useState(
    Platform.OS !== 'web' || requestedLandingSection !== undefined
  );

  usePublicHtmlReady();
  useWebPageMetadata({
    title: 'Encuentra psicólogo online o presencial · HERA',
    description: 'Compara psicólogos por especialidad, modalidad y precio. Conoce cómo trabaja cada profesional y elige con quién empezar terapia online o presencial.',
    canonicalPath: '/',
  });
  const revealDeferredSections = useCallback(() => {
    setShowDeferredSections(true);
  }, []);

  useEffect(() => {
    if (Platform.OS !== 'web' || showDeferredSections) {
      return;
    }

    const revealTimer = setTimeout(revealDeferredSections, DEFERRED_SECTIONS_DELAY_MS);

    return () => clearTimeout(revealTimer);
  }, [revealDeferredSections, showDeferredSections]);

  const scrollToSection = useCallback((section: LandingSectionAnchor): boolean => {
    let measuredLayout = sectionLayouts.current[section];

    // Web onLayout observes size, not position. Earlier sections can move an
    // anchor after fonts load or the viewport changes without remeasuring it.
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      // Navigation can retain another Landing behind this screen. Resolve both
      // the scroller and its anchors within this instance, never the hidden one.
      const scroller: unknown = scrollViewRef.current?.getScrollableNode();
      if (!(scroller instanceof HTMLElement)) return false;
      const target = scroller.querySelector(`#${LANDING_SECTION_NATIVE_IDS[section]}`);
      if (!target) return false;
      const targetRect = target.getBoundingClientRect();
      measuredLayout = {
        y: targetRect.top - scroller.getBoundingClientRect().top + scroller.scrollTop,
        height: targetRect.height,
      };
    }

    if (!measuredLayout || measuredLayout.height <= 0 || !scrollViewRef.current) {
      return false;
    }

    const adjustedPosition = Math.max(0, measuredLayout.y - HEADER_HEIGHT + LANDING_SCROLL_CONTENT_TOP_PADDING);
    scrollViewRef.current.scrollTo({ y: adjustedPosition, animated: true });
    return true;
  }, []);

  const handleScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const offsetY = event.nativeEvent.contentOffset.y;
      const nextHeaderScrolled = offsetY > HEADER_SCROLL_THRESHOLD;
      const nextShowScrollIndicator = offsetY < SCROLL_INDICATOR_THRESHOLD;

      if (nextHeaderScrolled !== headerScrolledRef.current) {
        headerScrolledRef.current = nextHeaderScrolled;
        setHeaderScrolled(nextHeaderScrolled);
      }

      if (nextShowScrollIndicator !== scrollIndicatorVisibleRef.current) {
        scrollIndicatorVisibleRef.current = nextShowScrollIndicator;
        setShowScrollIndicator(nextShowScrollIndicator);
      }

      if (!showDeferredSections && offsetY > 24) {
        revealDeferredSections();
      }
    },
    [revealDeferredSections, showDeferredSections]
  );

  const handleSectionLayout = useCallback(
    (section: LandingSectionAnchor) => (event: LayoutChangeEvent) => {
      const { y, height } = event.nativeEvent.layout;

      if (height <= 0) {
        delete sectionLayouts.current[section];
        return;
      }

      sectionLayouts.current[section] = { y, height };

      if (
        pendingSectionScroll.current === section
        && scrollToSection(section)
      ) {
        pendingSectionScroll.current = null;
      }
    },
    [scrollToSection]
  );

  const handleScrollToSection = useCallback(
    (section: LandingSectionAnchor) => {
      revealDeferredSections();
      // Hide discovery only after actual scrolling, never merely on a click.
      pendingSectionScroll.current = section;

      if (scrollToSection(section)) {
        pendingSectionScroll.current = null;
      }
    },
    [revealDeferredSections, scrollToSection]
  );

  const handleScrollToContent = useCallback(() => {
    handleScrollToSection('featuredSpecialists');
  }, [handleScrollToSection]);

  useEffect(() => {
    const requestedSection = requestedLandingSection;

    if (!requestedSection) {
      return undefined;
    }

    handleScrollToSection(requestedSection);

    if (route.params?.section !== undefined) {
      navigation.setParams({ section: undefined });
    }

    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      if (url.searchParams.has('section')) {
        url.searchParams.delete('section');
        window.history.replaceState(window.history.state, document.title, `${url.pathname}${url.search}${url.hash}`);
      }
    }
  }, [handleScrollToSection, navigation, requestedLandingSection, route.params?.section]);

  const navigateToAuthenticatedWorkspace = useCallback((): boolean => {
    if (!isAuthenticated || !user) {
      return false;
    }

    const workspaceRoute = user.type === 'professional'
      ? (verificationSubmitted === false ? 'ProfessionalVerification' : 'ProfessionalHome')
      : (user.type === 'clinic' ? 'ClinicDashboard' : 'Home');
    const workspaceIsAvailable = navigation.getState().routeNames.includes(workspaceRoute);

    navigation.navigate(
      legalStatusSnapshot?.requiresAcceptance || !workspaceIsAvailable
        ? 'RequiredLegalAcceptance'
        : workspaceRoute
    );
    return true;
  }, [
    isAuthenticated,
    legalStatusSnapshot?.requiresAcceptance,
    navigation,
    user,
    verificationSubmitted,
  ]);

  const navigateToSpecialists = useCallback(() => {
    navigation.navigate('PublicSpecialists');
  }, [navigation]);

  const handlePatientCTA = useCallback((placement: string) => {
    analyticsService.track('landing_patient_cta_clicked', {
      placement,
      audience: 'patient',
    });
    navigateToSpecialists();
  }, [navigateToSpecialists]);

  const openDirectory = useDirectoryNavigation();
  const handleOpenPublicSpecialist = useCallback((profileRef: string) => {
    void openDirectory(profileRef, true);
  }, [openDirectory]);

  const handleViewAllSpecialists = useCallback(() => {
    handlePatientCTA('featured_specialists');
  }, [handlePatientCTA]);

  const handleProfessionalRegister = useCallback((placement: string) => {
    analyticsService.track('landing_professional_register_clicked', {
      placement,
      audience: 'professional',
    });

    if (navigateToAuthenticatedWorkspace()) {
      return;
    }

    navigation.navigate('Register', { userType: 'PROFESSIONAL' });
  }, [navigateToAuthenticatedWorkspace, navigation]);

  const handleProfessionalShowcase = useCallback(() => {
    trackProfessionalShowcaseEvent({
      event: 'landing_professional_showcase_opened',
      properties: { placement: 'professional_section' },
    });
    navigation.navigate('ProfessionalShowcase');
  }, [navigation]);

  const handleProfessionalLogin = useCallback(() => {
    if (navigateToAuthenticatedWorkspace()) {
      return;
    }

    navigation.navigate('Login', { userType: 'PROFESSIONAL' });
  }, [navigateToAuthenticatedWorkspace, navigation]);

  const handleClinicAccess = useCallback((placement: string) => {
    analyticsService.track('landing_clinic_access_clicked', {
      placement,
      audience: 'clinic',
    });

    if (navigateToAuthenticatedWorkspace()) {
      return;
    }

    navigation.navigate('Login', { userType: 'CLINIC' });
  }, [navigateToAuthenticatedWorkspace, navigation]);

  const handleSpecializationPress = useCallback(
    (specializationId: ProfessionalSpecialtyValue) => {
      const topic = topicForSpecialty(specializationId);
      if (topic) navigation.navigate('PsychologyTopic', { topic });
      else navigation.navigate('PublicSpecialists', { specialty: specializationId });
    },
    [navigation]
  );

  const handleExploreProfessionals = useCallback((placement: string) => {
    analyticsService.track('landing_professional_cta_clicked', {
      placement,
      audience: 'professional',
    });
    navigation.navigate('ProfessionalSoftware');
  }, [navigation]);

  const handleAccess = useCallback(() => {
    if (!navigateToAuthenticatedWorkspace()) {
      navigation.navigate('Welcome');
    }
  }, [navigateToAuthenticatedWorkspace, navigation]);

  const professionalActionLabel = isAuthenticated
    ? 'Ir a mi espacio'
    : 'Crear cuenta profesional';

  return (
    <View style={[styles.container, { backgroundColor: theme.surfaceWarm }]}>
      <StatusBar
        barStyle={isDark ? 'light-content' : 'dark-content'}
        backgroundColor={theme.surfaceWarm}
      />

      <LandingHeader
        onViewPlans={() => navigation.navigate('Pricing')}
        context="landing"
        onProfessionalMenuSelect={route => route === 'ProfessionalSoftware' ? handleExploreProfessionals('header') : navigation.navigate(route)}
        onQuestionnaire={() => navigation.navigate('Questionnaire')}
        isScrolled={headerScrolled}
        accessLabel={isAuthenticated ? 'Mi espacio' : 'Acceder'}
        onFindSpecialist={() => handlePatientCTA('header')}
        onExploreProfessionals={() => handleExploreProfessionals('header')}
        onAccess={handleAccess}
        onScrollToSection={handleScrollToSection}
      />

      <ScrollView
        nativeID="landing-scroll-view"
        ref={scrollViewRef}
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator
        onScroll={handleScroll}
        scrollEventThrottle={24}
      >
        <HeroSection
          onQuestionnaire={() => navigation.navigate('Questionnaire')}
          onFindSpecialist={() => handlePatientCTA('hero')}
          onExploreProfessionals={() => handleExploreProfessionals('hero')}
          onProfessionalAction={() => handleProfessionalRegister('hero')}
          onViewPlans={() => navigation.navigate('Pricing')}
          professionalActionLabel={professionalActionLabel}
          showScrollIndicator={showScrollIndicator}
          onScrollIndicatorPress={handleScrollToContent}
        />

        {showDeferredSections && (
          <>
            <View
              nativeID={LANDING_SECTION_NATIVE_IDS.featuredSpecialists}
              style={styles.sectionAnchor}
              onLayout={handleSectionLayout('featuredSpecialists')}
            >
              <FeaturedSpecialistsSection
                onOpenSpecialist={handleOpenPublicSpecialist}
                onViewAll={handleViewAllSpecialists}
                onQuestionnaire={() => navigation.navigate('Questionnaire')}
              />
            </View>
            <ConsultationMapSection onOpenSpecialist={handleOpenPublicSpecialist} onViewAll={navigateToSpecialists} />

            <View
              nativeID={LANDING_SECTION_NATIVE_IDS.howItWorks}
              style={styles.sectionAnchor}
              onLayout={handleSectionLayout('howItWorks')}
            >
              <HowItWorksSection />
            </View>

            <View
              nativeID={LANDING_SECTION_NATIVE_IDS.forSpecialists}
              style={styles.sectionAnchor}
              onLayout={handleSectionLayout('forSpecialists')}
            >
              <ForSpecialistsSection
                primaryActionLabel={professionalActionLabel}
                showLoginAction={!isAuthenticated}
                onProductTour={handleProfessionalShowcase}
                onViewPlans={() => navigation.navigate('Pricing')}
                onPrimaryAction={() => navigation.navigate('ProfessionalSoftware')}
                onLogin={handleProfessionalLogin}
                onClinicAccess={() => handleClinicAccess('professional_section')}
              />
            </View>

            <View
              nativeID={LANDING_SECTION_NATIVE_IDS.specializations}
              style={styles.sectionAnchor}
              onLayout={handleSectionLayout('specializations')}
            >
              <SpecializationsSection
                onSpecializationPress={handleSpecializationPress}
              />
            </View>

            <TrustIndicatorsSection />

            <View
              nativeID={LANDING_SECTION_NATIVE_IDS.about}
              style={styles.sectionAnchor}
              onLayout={handleSectionLayout('about')}
            >
              <AboutUsSection />
            </View>

            <View
              nativeID={LANDING_SECTION_NATIVE_IDS.faq}
              style={styles.sectionAnchor}
              onLayout={handleSectionLayout('faq')}
            >
              <FAQSection />
            </View>

            <FinalCTASection
              onFindSpecialist={() => handlePatientCTA('final_cta')}
              professionalActionLabel={professionalActionLabel}
              onProfessionalAction={() => handleProfessionalRegister('final_cta')}
            />

            <FooterSection
              professionalActionHref={isAuthenticated ? '/acceso' : undefined}
              professionalLoginHref={isAuthenticated ? '/acceso' : undefined}
              onViewPlans={() => navigation.navigate('Pricing')}
              onFindSpecialist={() => handlePatientCTA('footer')}
              professionalActionLabel={professionalActionLabel}
              onProfessionalAction={() => handleProfessionalRegister('footer')}
              onProfessionalLogin={handleProfessionalLogin}
              onClinicAccess={() => handleClinicAccess('footer')}
              onScrollToSection={handleScrollToSection}
            />
          </>
        )}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingTop: LANDING_SCROLL_CONTENT_TOP_PADDING,
  },
  sectionAnchor: {
    alignSelf: 'stretch',
    width: '100%',
  },
});

export default LandingPage;
