import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  Platform,
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useNavigationState } from '@react-navigation/native';
import { shadows, spacing } from '../../constants/colors';
import { useAuth } from '../../contexts/AuthContext';
import { useTheme } from '../../contexts/ThemeContext';
import { AmbientBackground } from '../common/AmbientBackground';
import { AnimatedPressable } from '../common/AnimatedPressable';
import { StyledLogo } from '../common/StyledLogo';
import { ProfessionalTourProvider } from '../onboarding/ProfessionalTourProvider';
import { TourTarget } from '../onboarding/TourTarget';
import { CustomDrawerContent } from './CustomDrawerContent';
import { AssistantButton, AssistantHost } from './AssistantButton';
import { ProfessionalTopBar } from './ProfessionalTopBar';
import { PatientTopBar } from './PatientTopBar';
import { isLargeScreenForRole } from './mainLayoutBreakpoints';
import {
  SIDEBAR_ANIMATIONS,
  SIDEBAR_THEME,
  getSidebarTheme,
} from './sidebar/navConfig';

const STORAGE_KEY = 'sidebar_collapsed';

interface MainLayoutProps {
  children: React.ReactNode;
}

export function MainLayout({ children }: MainLayoutProps): React.ReactElement {
  const { width: windowWidth } = useWindowDimensions();
  const { theme } = useTheme();
  const { user } = useAuth();
  const isProfessional = user?.type === 'professional';
  const isPatient = user?.type === 'client';
  const hasWorkspaceShell = isProfessional || isPatient;
  const isLargeScreen = isLargeScreenForRole(windowWidth, isProfessional);
  const mobileSidebarWidth = Math.min(
    320,
    windowWidth - spacing.xl,
  );
  const sidebarTheme = getSidebarTheme(theme);

  const [isCollapsed, setIsCollapsed] = useState(false);
  const [isInitialized, setIsInitialized] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const sidebarWidth = useRef(new Animated.Value(SIDEBAR_THEME.width)).current;
  const mobileSlide = useRef(new Animated.Value(-SIDEBAR_THEME.width)).current;
  const overlayOpacity = useRef(new Animated.Value(0)).current;

  const currentRoute = useNavigationState((state) => {
    if (!state || state.routes.length === 0) {
      return 'Home';
    }

    const route = state.routes[state.index];
    if (route.name === 'MainStack' && route.state) {
      const nestedState = route.state as { routes: { name: string }[]; index: number };
      return nestedState.routes[nestedState.index]?.name ?? 'Home';
    }

    return route.name;
  });

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY).then((value) => {
      if (value === 'true') {
        setIsCollapsed(true);
        sidebarWidth.setValue(SIDEBAR_THEME.collapsedWidth);
      }
      setIsInitialized(true);
    });
  }, [sidebarWidth]);

  useEffect(() => {
    if (!isInitialized) {
      return;
    }

    const nextWidth = isCollapsed ? SIDEBAR_THEME.collapsedWidth : SIDEBAR_THEME.width;
    Animated.timing(sidebarWidth, {
      toValue: nextWidth,
      duration: SIDEBAR_ANIMATIONS.transitionDuration,
      useNativeDriver: false,
    }).start();
  }, [isCollapsed, isInitialized, sidebarWidth]);

  useEffect(() => {
    if (!mobileOpen) {
      mobileSlide.setValue(-mobileSidebarWidth);
    }
  }, [mobileOpen, mobileSidebarWidth, mobileSlide]);

  const handleToggleCollapse = useCallback(() => {
    const nextValue = !isCollapsed;
    setIsCollapsed(nextValue);
    AsyncStorage.setItem(STORAGE_KEY, String(nextValue));
  }, [isCollapsed]);

  const openMobileSidebar = useCallback(() => {
    setMobileOpen(true);
    Animated.parallel([
      Animated.timing(mobileSlide, {
        toValue: 0,
        duration: SIDEBAR_ANIMATIONS.transitionDuration,
        useNativeDriver: Platform.OS !== 'web',
      }),
      Animated.timing(overlayOpacity, {
        toValue: 1,
        duration: SIDEBAR_ANIMATIONS.transitionDuration,
        useNativeDriver: Platform.OS !== 'web',
      }),
    ]).start();
  }, [mobileSlide, overlayOpacity]);

  const closeMobileSidebar = useCallback((): Promise<void> => {
    if (!mobileOpen) {
      return Promise.resolve();
    }

    return new Promise((resolve) => {
      Animated.parallel([
        Animated.timing(mobileSlide, {
          toValue: -mobileSidebarWidth,
          duration: SIDEBAR_ANIMATIONS.transitionDuration,
          useNativeDriver: Platform.OS !== 'web',
        }),
        Animated.timing(overlayOpacity, {
          toValue: 0,
          duration: SIDEBAR_ANIMATIONS.transitionDuration,
          useNativeDriver: Platform.OS !== 'web',
        }),
      ]).start(() => {
        setMobileOpen(false);
        resolve();
      });
    });
  }, [mobileOpen, mobileSidebarWidth, mobileSlide, overlayOpacity]);

  const layoutContent = !isLargeScreen ? (
      <View style={[styles.mobileContainer, { backgroundColor: theme.bg }]}>
        {!hasWorkspaceShell ? <AnimatedPressable
          style={[
            styles.mobileMenuButton,
            {
              backgroundColor: theme.glassBg,
              borderColor: theme.glassBorder,
              shadowColor: theme.shadowCard,
            },
          ]}
          onPress={openMobileSidebar}
          hoverLift={false}
          pressScale={0.92}
          accessibilityLabel="Abrir menú"
        >
          <TourTarget id="professional.nav.mobile-menu" fill style={styles.mobileMenuTarget}>
            <View style={styles.mobileMenuTargetContent}>
              <View
                style={[
                  styles.mobileLogoShell,
                  {
                    backgroundColor: theme.bgMuted,
                    borderColor: theme.borderLight,
                  },
                ]}
              >
                <StyledLogo size={22} variant="mark" />
              </View>
              <View
                style={[
                  styles.mobileMenuIconShell,
                  { backgroundColor: theme.primaryAlpha12 },
                ]}
              >
                <Ionicons name="menu" size={18} color={theme.primary} />
              </View>
            </View>
          </TourTarget>
        </AnimatedPressable> : null}

        {hasWorkspaceShell ? (
          <View key="workspace" style={styles.content}>
          <View style={styles.professionalContent}>
            {isProfessional ? (
              <ProfessionalTopBar currentRoute={currentRoute} onOpenMobileSidebar={openMobileSidebar} />
            ) : (
              <PatientTopBar currentRoute={currentRoute} onOpenMobileSidebar={openMobileSidebar} />
            )}
            <View style={styles.professionalBody}>{children}</View>
          </View>
          </View>
        ) : children}

        {mobileOpen && (
          <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
            <Pressable
              accessibilityLabel="Cerrar menú"
              onPress={() => { void closeMobileSidebar(); }}
              style={[StyleSheet.absoluteFill, Platform.OS === 'web' ? styles.webFixedFill : null]}
            >
              <Animated.View
                style={[
                  styles.overlay,
                  {
                    opacity: overlayOpacity,
                    backgroundColor: sidebarTheme.background.overlay,
                  },
                ]}
              />
            </Pressable>

            <Animated.View
              style={[
                styles.mobileSidebar,
                {
                  transform: [{ translateX: mobileSlide }],
                  backgroundColor: sidebarTheme.background.primary,
                  borderRightColor: sidebarTheme.border,
                  width: mobileSidebarWidth,
                },
                Platform.OS === 'web' ? styles.webFixedSidebar : null,
              ]}
            >
              <SafeAreaView style={styles.content} edges={['top', 'bottom']}>
                <CustomDrawerContent
                  currentRoute={currentRoute}
                  isMobile
                  showProfessionalSearch={isProfessional}
                  isUserSectionScrollable
                  isCollapsed={false}
                  onNavigateComplete={closeMobileSidebar}
                  onGuideStart={closeMobileSidebar}
                  onToggleCollapse={closeMobileSidebar}
                />
              </SafeAreaView>
            </Animated.View>
          </View>
        )}
      </View>
    ) : (
    <View style={[styles.container, { backgroundColor: theme.bg }]}>
      <AmbientBackground variant="subtle" />

      <Animated.View
        style={[
          styles.sidebar,
          {
            width: sidebarWidth,
            borderRightColor: theme.navigationBorder,
            borderRightWidth: hasWorkspaceShell ? 0 : 1,
            backgroundColor: sidebarTheme.background.primary,
          },
        ]}
      >
        <CustomDrawerContent
          currentRoute={currentRoute}
          isCollapsed={isCollapsed}
          onToggleCollapse={handleToggleCollapse}
        />
        {isProfessional && <AssistantButton placement="sidebar" iconOnly={isCollapsed} />}
      </Animated.View>
      <View key="workspace" style={[styles.content, { backgroundColor: hasWorkspaceShell ? theme.navigationBg : theme.bg }]}>
        {hasWorkspaceShell ? (
          <View style={styles.professionalContent}>
            {isProfessional ? (
              <ProfessionalTopBar currentRoute={currentRoute} onOpenMobileSidebar={openMobileSidebar} />
            ) : (
              <PatientTopBar currentRoute={currentRoute} onOpenMobileSidebar={openMobileSidebar} />
            )}
            <View style={[styles.professionalBody, styles.professionalBodyInset, { borderColor: theme.navigationBorder }]}>{children}</View>
            {isProfessional && <AssistantButton placement="floating" />}
          </View>
        ) : children}
      </View>
    </View>
  );

  if (!isProfessional) {
    return layoutContent;
  }

  return (
    <ProfessionalTourProvider currentRouteName={currentRoute}>
      <AssistantHost currentRoute={currentRoute}>{layoutContent}</AssistantHost>
    </ProfessionalTourProvider>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    flexDirection: 'row',
  },
  mobileContainer: {
    flex: 1,
    minHeight: 0,
  },
  sidebar: {
    borderRightWidth: 1,
    height: '100%',
    overflow: 'hidden',
  },
  content: {
    flex: 1,
    minHeight: 0,
  },
  professionalContent: {
    flex: 1,
    minHeight: 0,
  },
  professionalBody: {
    flex: 1,
    minHeight: 0,
  },
  professionalBodyInset: {
    marginRight: 10,
    marginBottom: 10,
    borderRadius: 20,
    borderWidth: 1,
    overflow: 'hidden',
  },
  mobileMenuButton: {
    position: 'absolute',
    top: spacing.md,
    left: spacing.md,
    zIndex: 50,
    width: 78,
    height: 46,
    borderRadius: 17,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 6,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: 5,
  },
  mobileLogoShell: {
    width: 34,
    height: 34,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  mobileMenuIconShell: {
    width: 30,
    height: 30,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mobileMenuTarget: {
    alignSelf: 'stretch',
  },
  mobileMenuTargetContent: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  overlay: {
    ...StyleSheet.absoluteFill,
  },
  mobileSidebar: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    width: SIDEBAR_THEME.width,
    borderRightWidth: 1,
    ...shadows.xl,
    zIndex: 60,
  },
  webFixedFill: {
    position: 'fixed' as unknown as 'absolute',
  },
  webFixedSidebar: {
    position: 'fixed' as unknown as 'absolute',
  },
});

export default MainLayout;
