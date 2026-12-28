import Ionicons from '@expo/vector-icons/Ionicons';
import { CommonActions, useNavigation } from '@react-navigation/native';
import React, { useCallback, useMemo, useState } from 'react';
import { ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { AnimatedPressable, Button } from '../../components/common';
import { showAppAlert, useAppAlert } from '../../components/common/alert';
import LoadingState from '../../components/common/LoadingState';
import { isLargeScreenForRole } from '../../components/navigation/mainLayoutBreakpoints';
import { buildSidebarCompletionNotices } from '../../components/navigation/sidebar/completionNotices';
import { TourTarget } from '../../components/onboarding/TourTarget';
import { useProfessionalTourAutoStart, useProfessionalTourStepPreparation } from '../../components/onboarding/professionalTourContext';
import { useProfessionalTourScrollPreparation } from '../../components/onboarding/useProfessionalTourScrollPreparation';
import { TodayAgenda } from '../../components/professional/home/ProfessionalHomeCards';
import { AttentionPanel, Automations, HomeActionRow, WeeklyPulse } from '../../components/professional/home/ProfessionalHomeSummary';
import { createProfessionalHomeStyles, HOME_COLUMNS_MIN_WIDTH } from '../../components/professional/home/professionalHomeStyles';
import { SubscriptionInvitation } from '../../components/subscriptions/SubscriptionInvitation';
import { HomeUpdates } from '../../components/updates/HomeUpdates';
import type { AppNavigationProp } from '../../constants/types';
import { useAuth } from '../../contexts/AuthContext';
import { useProfileCompletion } from '../../contexts/ProfileCompletionContext';
import { useProfessionalWorkspace } from '../../contexts/ProfessionalWorkspaceContext';
import { useTheme } from '../../contexts/ThemeContext';
import { useGeneralRateLimit } from '../../hooks/useGeneralRateLimit';
import { navigateProfessionalSection } from '../../navigation/professionalNavigation';
import { rateLimitMessage } from '../../services/generalRateLimit';
import * as professionalService from '../../services/professionalService';
import { trackProfessionalWorkspaceEvent } from '../../services/professionalWorkspaceAnalytics';
import { formatMadridDateKey, formatMadridInstant } from '../../utils/madridTime';
import { openSessionMeeting } from '../../utils/openSessionMeeting';

type HomeAnalyticsModule = 'activation' | 'next_session' | 'attention' | 'today' | 'weekly_summary';
type HomeAnalyticsAction = 'profile' | 'availability' | 'detail' | 'join' | 'create' | 'agenda' | 'billing' | 'support' | 'statistics';

const trackHomeAction = (module: HomeAnalyticsModule, action: HomeAnalyticsAction): void => {
  trackProfessionalWorkspaceEvent({
    event: 'professional_home_module_action_selected',
    properties: { module, action },
  });
};

function greeting(instant: string) {
  const hour = Number(formatMadridInstant(instant, { hour: '2-digit', hourCycle: 'h23' }));
  if (hour < 13) return 'Buenos días';
  if (hour < 20) return 'Buenas tardes';
  return 'Buenas noches';
}

export function ProfessionalHomeScreen(): React.ReactElement {
  const retryAt = useGeneralRateLimit();
  const navigation = useNavigation<AppNavigationProp>();
  const appAlert = useAppAlert();
  const { width } = useWindowDimensions();
  const { theme } = useTheme();
  const { user } = useAuth();
  const { snapshot, status: profileStatus, refresh: refreshProfile } = useProfileCompletion();
  const {
    homeData: data, homeStatus, homeError, unreadSupport, supportStatus,
    refreshHome, refreshSupport, updateCheck, homeNamesHidden, setHomeNamesHidden, floatingAssistantVisible,
  } = useProfessionalWorkspace();
  // Measure the workspace itself so collapsing the sidebar also reflows the agenda.
  const [contentWidth, setContentWidth] = useState(width);
  const columns = contentWidth >= HOME_COLUMNS_MIN_WIDTH;
  const [joining, setJoining] = useState(false);
  const hasFloatingAssistant = isLargeScreenForRole(width, true) && floatingAssistantVisible === true;
  const styles = useMemo(
    () => createProfessionalHomeStyles(theme, contentWidth, hasFloatingAssistant),
    [theme, contentWidth, hasFloatingAssistant],
  );
  const { scrollRef, scrollProps, prepareTarget, scrollToTop } = useProfessionalTourScrollPreparation();
  useProfessionalTourAutoStart('professional_home_v1', Boolean(data));
  useProfessionalTourStepPreparation('professional.home.today', scrollToTop);
  useProfessionalTourStepPreparation('professional.home.next-session',
    useCallback(() => prepareTarget('professional.home.next-session'), [prepareTarget]));
  useProfessionalTourStepPreparation('professional.home.attention',
    useCallback(() => prepareTarget('professional.home.attention'), [prepareTarget]));
  useProfessionalTourStepPreparation('professional.home.week-pulse',
    useCallback(() => prepareTarget('professional.home.week-pulse'), [prepareTarget]));

  const openSession = (id: string, module: HomeAnalyticsModule) => {
    trackHomeAction(module, 'detail');
    navigateProfessionalSection(navigation, 'ProfessionalSessions', { focusSessionId: id });
  };

  const joinSession = async (sessionId: string): Promise<void> => {
    if (joining) return;
    trackHomeAction('next_session', 'join');
    setJoining(true);
    try {
      await openSessionMeeting(sessionId, () => professionalService.getMeetingLink(sessionId));
    } catch (error) {
      showAppAlert(appAlert, 'Videollamada', error instanceof Error ? error.message : 'No se pudo abrir la videollamada.');
    } finally {
      setJoining(false);
    }
  };

  if (!data) {
    return (
      <View style={styles.loading}>
        {homeStatus === 'loading' ? <LoadingState size="small" message="Preparando tu día…" /> : (
          <>
            <Ionicons name="cloud-offline-outline" size={28} color={theme.textSecondary} />
            <Text style={styles.heading}>No pudimos cargar tu inicio</Text>
            <Text style={styles.body}>{retryAt ? rateLimitMessage(retryAt) : homeError}</Text>
            <Button disabled={retryAt > 0} onPress={() => { void refreshHome(true); }} size="small">Reintentar</Button>
          </>
        )}
      </View>
    );
  }

  const profileItems = snapshot?.role === 'PROFESSIONAL' ? snapshot.items : [];
  const actionableProfileItems = profileItems.filter((item) => item.state === 'ACTION_REQUIRED');
  const notices = snapshot?.role === 'PROFESSIONAL'
    ? Object.values(buildSidebarCompletionNotices({ ...snapshot, items: actionableProfileItems })) : [];
  const attentionReady = !retryAt && homeStatus === 'ready' && supportStatus === 'ready'
    && profileStatus === 'ready' && snapshot?.role === 'PROFESSIONAL';
  const supportFailed = supportStatus === 'error' || supportStatus === 'stale';
  const profileFailed = profileStatus === 'error' || profileStatus === 'stale';
  const stale = homeStatus === 'stale' || retryAt > 0;
  const date = formatMadridDateKey(data.today.date, { weekday: 'long', day: 'numeric', month: 'long' });
  const firstName = user?.name?.trim().split(/\s+/)[0] || 'Hera';
  const privacyLabel = homeNamesHidden ? 'Mostrar nombres' : 'Ocultar nombres';
  const hasNames = data.nextSession !== null || data.today.sessions.length > 0 || data.pendingRequests.items.length > 0;
  const days = data.availabilityConfiguredDays;
  const automationModes = Object.values(data.automation);
  const schedule = days ? `${days} ${days === 1 ? 'día' : 'días'} a la semana` : 'Sin configurar';
  const openAvailability = () => {
    trackHomeAction('weekly_summary', 'availability');
    navigateProfessionalSection(navigation, 'ProfessionalAvailability');
  };
  const preparation = data.today.sessions.length === 0 && (
    <View style={styles.preparation}>
      <Text accessibilityRole="header" style={styles.heading}>Prepara tu consulta</Text>
      <View>
        <HomeActionRow styles={styles} icon="time-outline" title="Horario de consulta"
          detail={days ? `Horario base de ${schedule}` : 'Configura tu horario base para admitir reservas.'}
          action="Disponibilidad" onPress={openAvailability} />
        <HomeActionRow styles={styles} icon="pricetags-outline" title="Servicios y bonos"
          detail="Revisa la duración y las tarifas de tus sesiones." action="Ver servicios"
          onPress={() => navigateProfessionalSection(navigation, 'ProfessionalTariffs')} />
        <HomeActionRow styles={styles} icon="people-outline" title="Pacientes"
          detail="Añade a un paciente para programar su primera cita." action="Añadir paciente"
          onPress={() => navigateProfessionalSection(navigation, 'ProfessionalClients', { openCreatePatient: true })} />
      </View>
    </View>
  );

  const extras = (
    <View style={styles.extra}>
      {preparation}
      <SubscriptionInvitation />
    </View>
  );

  return (
    <ScrollView
      ref={scrollRef}
      {...scrollProps}
      onLayout={event => {
        scrollProps.onLayout(event);
        setContentWidth(event.nativeEvent.layout.width);
      }}
      onTouchStart={() => { if (updateCheck) updateCheck.current.interrupted = true; }}
      style={styles.screen}
      contentContainerStyle={styles.scroll}
      showsVerticalScrollIndicator
    >
      {stale && (
        <View accessibilityRole="alert" style={styles.notice}>
          <Ionicons name="refresh-outline" size={18} color={theme.warning} />
          <Text style={[styles.body, styles.grow]}>
            {retryAt ? rateLimitMessage(retryAt) : 'No hemos podido actualizar el inicio.'} Mostramos la última información disponible.
          </Text>
          <AnimatedPressable disabled={retryAt > 0} onPress={() => { void refreshHome(true); }} hoverLift={false} style={styles.action}>
            <Text style={styles.link}>Reintentar</Text>
          </AnimatedPressable>
        </View>
      )}
      <View style={styles.layout}>
        <View style={styles.day}>
          <View style={styles.between}>
            <View style={styles.grow}>
              <Text accessibilityRole="header" style={styles.greeting}>{greeting(data.generatedAt)}, {firstName}</Text>
              <Text style={styles.date}>{date.charAt(0).toUpperCase()}{date.slice(1)}</Text>
            </View>
            {hasNames && (
              <AnimatedPressable accessibilityLabel={privacyLabel} hoverLift={false} style={styles.privacy}
                onPress={() => setHomeNamesHidden(!homeNamesHidden)}>
                <Ionicons name={homeNamesHidden ? 'eye-outline' : 'eye-off-outline'} size={18} color={theme.textSecondary} />
                {contentWidth >= 500 && <Text style={styles.privacyText}>{privacyLabel}</Text>}
              </AnimatedPressable>
            )}
          </View>
          <TodayAgenda key={data.today.date} data={data} styles={styles} hideNames={homeNamesHidden}
            stale={stale} joining={joining} onJoin={joinSession}
            onOpen={id => openSession(id, data.nextSession?.id === id ? 'next_session' : 'today')}
            onAgenda={() => {
              trackHomeAction('today', 'agenda');
              navigateProfessionalSection(navigation, 'ProfessionalSessions');
            }}
            onCreate={() => {
              trackHomeAction('next_session', 'create');
              navigateProfessionalSection(navigation, 'ProfessionalSessions', { openCreateSession: true });
            }}
          />
          {data.today.sessions.length > 0 && (
            <View style={styles.dayFooter}>
              <AnimatedPressable style={styles.action} onPress={openAvailability} hoverLift={false}>
                <Ionicons name="calendar-clear-outline" size={16} color={theme.textPrimary} />
                <Text style={styles.footerLabel}>Horario base  <Text style={styles.footerValue}>{schedule}</Text></Text>
              </AnimatedPressable>
              <View style={styles.dayDivider} />
              <View style={styles.row}>
                <Ionicons name="flash-outline" size={16} color={theme.textPrimary} />
                <Text style={styles.footerLabel}>
                  Automatizaciones activas  <Text style={styles.footerValue}>{automationModes.filter(Boolean).length} de {automationModes.length}</Text>
                </Text>
              </View>
            </View>
          )}
          {columns && extras}
        </View>
        <View style={styles.rail}>
          <TourTarget id="professional.home.attention" fill style={styles.shrink}>
            <AttentionPanel
              data={data} styles={styles} hideNames={homeNamesHidden} notices={notices}
              unreadSupport={unreadSupport} ready={attentionReady} stale={stale}
              onRetry={(supportFailed || profileFailed) && !retryAt ? () => {
                if (supportFailed) void refreshSupport();
                if (profileFailed) void refreshProfile();
              } : undefined}
              onReview={id => openSession(id, 'attention')}
              onAgenda={() => {
                trackHomeAction('attention', 'agenda');
                navigateProfessionalSection(navigation, 'ProfessionalSessions');
              }}
              onBilling={() => {
                trackHomeAction('attention', 'billing');
                navigateProfessionalSection(navigation, 'ProfessionalBilling');
              }}
              onNotice={({ target }) => {
                trackHomeAction('attention', target.route === 'ProfessionalBilling' ? 'billing' : 'profile');
                navigation.dispatch(CommonActions.navigate({ name: target.route, params: target.params, pop: true }));
              }}
              onSupport={() => {
                trackHomeAction('attention', 'support');
                navigateProfessionalSection(navigation, 'ProfessionalHelp', { section: 'help' });
              }}
            />
          </TourTarget>
          <TourTarget id="professional.home.week-pulse" fill style={styles.shrink}>
            <WeeklyPulse data={data} styles={styles} onStatistics={() => {
              trackHomeAction('weekly_summary', 'statistics');
              navigateProfessionalSection(navigation, 'ProfessionalDashboard');
            }} />
          </TourTarget>
          <Automations
            data={data}
            styles={styles}
            onConfigure={setting => {
              if (setting === 'sessionConfirmation') {
                navigateProfessionalSection(navigation, 'ProfessionalSessions', { openAgendaSettings: true });
              } else {
                navigateProfessionalSection(navigation, 'ProfessionalBilling', { initialSection: setting });
              }
            }}
          />
        </View>
      </View>
      {!columns && <View style={styles.below}>{extras}</View>}
      {user?.id && <HomeUpdates userId={user.id} />}
    </ScrollView>
  );
}

export default ProfessionalHomeScreen;
