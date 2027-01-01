import { isProfessionalSection, navigateProfessionalSection } from '../../navigation/professionalNavigation';
/**
 * CustomDrawerContent
 *
 * Adapter component that connects the new SOLID-compliant Sidebar
 * to the existing navigation and authentication contexts.
 *
 * Dependency Inversion Principle (DIP):
 * - This adapter depends on abstractions (Sidebar props interface)
 * - Translates between React Navigation and our Sidebar component
 * - Easy to swap navigation implementations if needed
 *
 * Single Responsibility Principle (SRP):
 * - Only responsible for connecting contexts to Sidebar
 * - All UI logic delegated to Sidebar component
 */

import React, { useCallback, useMemo } from 'react';
import { View, StyleSheet } from 'react-native';
import { CommonActions, NavigationProp, ParamListBase, useNavigation } from '@react-navigation/native';
import { useAuth } from '../../contexts/AuthContext';
import { useClinicWorkspace } from '../../screens/clinic/useClinicWorkspace';
import { Sidebar } from './sidebar';
import { UserRole, SidebarUser } from './sidebar/types';
import type { SidebarNotice } from './sidebar/types';
import { buildSidebarCompletionNotices } from './sidebar/completionNotices';
import { networkNoticeTarget } from '../../services/networkAttention';
import { useProfileCompletion } from '../../contexts/ProfileCompletionContext';
import { ProfessionalQuickSearch } from './ProfessionalQuickSearch';
import { useOptionalProfessionalWorkspace } from '../../contexts/ProfessionalWorkspaceContext';
import { useOptionalProfessionalClinicWorkspace } from '../../contexts/ProfessionalClinicWorkspaceContext';

interface CustomDrawerContentProps {
  isMobile?: boolean;
  currentRoute?: string;
  isUserSectionScrollable?: boolean;
  isCollapsed?: boolean;
  onNavigateComplete?: () => Promise<void> | void;
  onGuideStart?: () => Promise<void> | void;
  onToggleCollapse?: () => void;
  showProfessionalSearch?: boolean;
}

/**
 * CustomDrawerContent wraps the new Sidebar component and connects it
 * to the application's navigation and authentication systems.
 *
 * @param currentRoute - The currently active route name
 * @param isCollapsed - Whether the sidebar is collapsed
 * @param onToggleCollapse - Callback to toggle collapse state
 */
export function CustomDrawerContent({
  currentRoute = 'Home',
  isMobile = false,
  isUserSectionScrollable = false,
  isCollapsed = false,
  onNavigateComplete,
  onGuideStart,
  onToggleCollapse,
  showProfessionalSearch = false,
}: CustomDrawerContentProps): React.ReactElement {
  const navigation = useNavigation<NavigationProp<ParamListBase>>();
  const { user, logout, verificationSubmitted } = useAuth();
  const { snapshot: completionSnapshot } = useProfileCompletion();
  const professionalWorkspace = useOptionalProfessionalWorkspace();
  const professionalClinicWorkspace = useOptionalProfessionalClinicWorkspace();
  const shouldLoadClinicAdminAccess = user?.type === 'professional'
    && verificationSubmitted !== false;
  const clinicWorkspace = useClinicWorkspace({ enabled: shouldLoadClinicAdminAccess });

  const userRole: UserRole = user?.type === 'professional'
    ? 'PROFESSIONAL'
    : user?.type === 'clinic'
      ? 'CLINIC'
      : 'CLIENT';
  const unreadHelpRequests = professionalWorkspace?.unreadSupport ?? 0;

  // Create SidebarUser from auth user
  const sidebarUser: SidebarUser = {
    name: user?.name || 'Usuario',
    role: userRole,
    avatarUrl: user?.avatar || undefined,
  };

  const hasClinicAdminAccess = useMemo(
    () => userRole === 'CLINIC'
      || (
        shouldLoadClinicAdminAccess
        && clinicWorkspace.memberships.some((membership) => (
          membership.role === 'OWNER' || membership.role === 'ADMIN'
        ))
      ),
    [clinicWorkspace.memberships, shouldLoadClinicAdminAccess, userRole],
  );
  const hasProfessionalClinicAccess = userRole === 'PROFESSIONAL' && Boolean(
    professionalClinicWorkspace?.hasActiveCareLink === true
    || professionalClinicWorkspace?.contexts.length,
  );
  const notices = useMemo(
    () => {
      const completionNotices = buildSidebarCompletionNotices(completionSnapshot);
      const pending = professionalWorkspace?.network?.items ?? [];
      const referrals = pending.filter(item => networkNoticeTarget(item).route === 'Referrals');
      const agreements = pending.filter(item => networkNoticeTarget(item).route === 'Collaborations');
      const nextNotices = {
        ...(referrals.length ? { referrals: {
          code:'NEW_REFERRALS',
          label: referrals.length > 1 ? referrals.length + ' avisos de derivaciones'
            : referrals[0].kind === 'EXPIRED' ? 'Derivación caducada'
            : referrals[0].kind === 'EXPIRING' ? 'Próxima a caducar' : '1 derivación pendiente',
          tone:'info' as const, count:referrals.length, target:networkNoticeTarget(referrals[0]),
        }} : {}),
        ...(agreements.length ? { collaborations: {
          code:'PENDING_AGREEMENTS',
          label: agreements.length > 1 ? agreements.length + ' avisos de la red'
            : agreements[0].kind === 'UPDATED' ? 'Nuevo reparto'
            : agreements[0].kind === 'AGREEMENT' ? 'Invitación pendiente' : 'Aviso de la red',
          tone:'info' as const, count:agreements.length, target:networkNoticeTarget(agreements[0]),
        }} : {}),
        ...completionNotices,
        ...(unreadHelpRequests > 0 ? { 'professional-help': {
          code: 'UNREAD_SPECIALIST_HELP',
          label: unreadHelpRequests === 1 ? '1 respuesta nueva' : `${unreadHelpRequests} respuestas nuevas`,
          tone: 'info' as const,
          count: unreadHelpRequests,
          target: { route: 'ProfessionalHelp', params: { section: 'help' } },
        } } : {}),
        ...(professionalClinicWorkspace?.totalPendingTasks
          ? { 'professional-clinic': {
            code: 'PROFESSIONAL_CLINIC_TASKS',
            label: professionalClinicWorkspace.totalPendingTasks > 9
              ? '9+ pendientes'
              : `${professionalClinicWorkspace.totalPendingTasks} pendientes`,
            tone: 'info' as const,
            count: professionalClinicWorkspace.totalPendingTasks,
            target: { route: 'ProfessionalClinicWorkspace', params: { section: 'home' } },
          } }
          : {}),
      };
      return nextNotices;
    },
    [completionSnapshot, professionalClinicWorkspace?.totalPendingTasks, unreadHelpRequests, professionalWorkspace?.network?.items],
  );

  // Navigation handler - delegates to React Navigation
  const handleNavigate = useCallback(
    (route: string) => {
      if (isProfessionalSection(route)) {
        navigateProfessionalSection(navigation, route);
      } else if (route === 'Specialists') {
        navigation.dispatch(CommonActions.navigate({ name: 'Specialists', pop: true }));
      } else if (route === 'QuestionnaireResults') {
        navigation.navigate(route, { adviceId: undefined });
      } else {
        navigation.navigate(route);
      }
      void Promise.resolve(onNavigateComplete?.()).catch(() => undefined);
    },
    [navigation, onNavigateComplete]
  );

  const handleNoticeNavigate = useCallback((notice: SidebarNotice) => {
    navigation.dispatch(CommonActions.navigate({
      name: notice.target.route,
      params: notice.target.params,
      pop: isProfessionalSection(notice.target.route),
    }));
    void Promise.resolve(onNavigateComplete?.()).catch(() => undefined);
  }, [navigation, onNavigateComplete]);

  // Logout handler - delegates to auth context
  const handleLogout = useCallback(() => {
    logout();
  }, [logout]);

  return (
    <View style={styles.container}>
      <Sidebar
        scrollHeader={showProfessionalSearch && !isCollapsed ? (
          <ProfessionalQuickSearch drawer onNavigate={onNavigateComplete} />
        ) : null}
        isMobile={isMobile}
        userRole={userRole}
        currentRoute={['SpecialistsDirectory', 'SpecialistDetail'].includes(currentRoute) ? 'Specialists' : currentRoute}
        onNavigate={handleNavigate}
        user={sidebarUser}
        onLogout={handleLogout}
        onGuideStart={onGuideStart}
        isAdmin={user?.isAdmin}
        hasClinicAdminAccess={hasClinicAdminAccess}
        hasProfessionalClinicAccess={hasProfessionalClinicAccess}
        isUserSectionScrollable={isUserSectionScrollable}
        isCollapsed={isCollapsed}
        onToggleCollapse={onToggleCollapse}
        notices={notices}
        onNoticeNavigate={handleNoticeNavigate}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    minHeight: 0,
  },
});

export default CustomDrawerContent;
