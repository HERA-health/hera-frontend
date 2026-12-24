/**
 * Navigation Configuration for the HERA Sidebar.
 *
 * Keeps navigation data separate from presentation while exposing a
 * theme-aware visual token factory for the sidebar module.
 */

import { lightTheme, type Theme } from '../../../constants/theme';
import { NavigationSection, SidebarTheme } from './types';
import { SESSION_PAYMENTS_VISIBLE } from '../../../config/sessionPayments';
import { RESOURCES_VISIBLE } from '../../../config/resources';

export const CLIENT_SECTIONS: NavigationSection[] = [
  {
    id: 'main-nav',
    label: 'Paciente',
    roles: ['CLIENT'],
    items: [
      {
        id: 'home',
        label: 'Inicio',
        icon: 'home-outline',
        iconActive: 'home',
        route: 'Home',
        roles: ['CLIENT'],
      },
      {
        id: 'specialists',
        label: 'Especialistas',
        icon: 'search-outline',
        iconActive: 'search',
        route: 'Specialists',
        roles: ['CLIENT'],
      },
      {
        id: 'sessions',
        label: 'Mis sesiones',
        icon: 'calendar-outline',
        iconActive: 'calendar',
        route: 'Sessions',
        roles: ['CLIENT'],
      },
      {
        id: 'referrals', label: 'Derivaciones', icon: 'swap-horizontal-outline', iconActive: 'swap-horizontal', route: 'Referrals', roles: ['CLIENT'],
      },
      {
        id: 'profile',
        label: 'Perfil',
        icon: 'person-outline',
        iconActive: 'person',
        route: 'Profile',
        roles: ['CLIENT'],
      },
    ],
  },
  {
    id: 'support',
    label: 'Atención',
    roles: ['CLIENT'],
    items: [
      {
        id: 'on-duty',
        label: 'Psicólogo de guardia',
        icon: 'heart-outline',
        iconActive: 'heart',
        route: 'OnDutyPsychologist',
        roles: ['CLIENT'],
        badge: 'Demo',
        badgeVariant: 'info',
      },
    ],
  },
];

export const PROFESSIONAL_SECTIONS: NavigationSection[] = [
  {
    id: 'main-nav',
    label: 'Profesional',
    roles: ['PROFESSIONAL'],
    items: [
      {
        id: 'home',
        label: 'Inicio',
        icon: 'home-outline',
        iconActive: 'home',
        route: 'ProfessionalHome',
        roles: ['PROFESSIONAL'],
        tourTargetId: 'professional.nav.home',
      },
      {
        id: 'clients',
        label: 'Mis pacientes',
        icon: 'people-outline',
        iconActive: 'people',
        route: 'ProfessionalClients',
        roles: ['PROFESSIONAL'],
        tourTargetId: 'professional.nav.clients',
      },
      {
        id: 'sessions',
        label: 'Agenda',
        icon: 'calendar-outline',
        iconActive: 'calendar',
        route: 'ProfessionalSessions',
        roles: ['PROFESSIONAL'],
        tourTargetId: 'professional.nav.sessions',
      },
      {
        id: 'availability',
        label: 'Disponibilidad',
        icon: 'time-outline',
        iconActive: 'time',
        route: 'ProfessionalAvailability',
        roles: ['PROFESSIONAL'],
        tourTargetId: 'professional.nav.availability',
      },
    ],
  },
  {
    id: 'management',
    label: 'Gestión',
    roles: ['PROFESSIONAL'],
    items: [
      ...((RESOURCES_VISIBLE ? [{
          id: 'resources', label: 'Plantillas y recursos', icon: 'document-text-outline', iconActive: 'document-text', route: 'ResourceLibrary', roles: ['PROFESSIONAL'],
      }] : []) satisfies NavigationSection['items']),
      {
        id: 'tariffs', label: 'Servicios y bonos', icon: 'pricetags-outline', iconActive: 'pricetags', route: 'ProfessionalTariffs', roles: ['PROFESSIONAL'],
      },
      ...((SESSION_PAYMENTS_VISIBLE ? [{
        id: 'payments', label: 'Cobros', icon: 'cash-outline', iconActive: 'cash', route: 'ProfessionalPayments', roles: ['PROFESSIONAL'],
      }] : []) satisfies NavigationSection['items']),
      {
        id: 'billing',
        label: 'Facturación',
        icon: 'receipt-outline',
        iconActive: 'receipt',
        route: 'ProfessionalBilling',
        roles: ['PROFESSIONAL'],
        tourTargetId: 'professional.nav.billing',
      },
      {
        id: 'dashboard',
        label: 'Estadísticas',
        icon: 'stats-chart-outline',
        iconActive: 'stats-chart',
        route: 'ProfessionalDashboard',
        roles: ['PROFESSIONAL'],
        tourTargetId: 'professional.nav.dashboard',
      },
      {
        id: 'hera-commissions', label: 'Comisiones HERA', icon: 'document-text-outline', iconActive: 'document-text', route: 'HeraCommissions', roles: ['PROFESSIONAL'],
      },
      { id: 'subscription', label: 'Mi suscripción', icon: 'pricetags-outline', iconActive: 'pricetags', route: 'ProfessionalSubscription', roles: ['PROFESSIONAL'] },
    ],
  },
  {
    id: 'professional-profile',
    label: 'Perfil',
    roles: ['PROFESSIONAL'],
    items: [
      {
        id: 'profile',
        label: 'Editar perfil',
        icon: 'create-outline',
        iconActive: 'create',
        route: 'ProfessionalProfile',
        roles: ['PROFESSIONAL'],
        tourTargetId: 'professional.nav.profile',
      },
    ],
  },
  {
    id: 'professional-network',
    label: 'Red profesional',
    roles: ['PROFESSIONAL'],
    items: [
      {
        id: 'referrals', label: 'Derivaciones', icon: 'swap-horizontal-outline', iconActive: 'swap-horizontal', route: 'Referrals', roles: ['PROFESSIONAL'],
      },
      {
        id: 'collaborations', label: 'Colaboradores', icon: 'people-outline', iconActive: 'people', route: 'Collaborations', roles: ['PROFESSIONAL'],
      },
    ],
  },
  {
    id: 'support',
    label: 'Soporte',
    roles: ['PROFESSIONAL'],
    items: [
      {
        id: 'professional-updates',
        label: 'Novedades',
        icon: 'megaphone-outline',
        iconActive: 'megaphone',
        route: 'ProfessionalUpdates',
        roles: ['PROFESSIONAL'],
      },
      {
        id: 'professional-help',
        label: 'Ayuda y comentarios',
        icon: 'help-circle-outline',
        iconActive: 'help-circle',
        route: 'ProfessionalHelp',
        roles: ['PROFESSIONAL'],
      },
    ],
  },
];

export const CLINIC_SECTIONS: NavigationSection[] = [
  {
    id: 'clinic-main',
    label: 'Clínica',
    roles: ['CLINIC'],
    items: [
      {
        id: 'clinic-dashboard',
        label: 'Inicio',
        icon: 'business-outline',
        iconActive: 'business',
        route: 'ClinicDashboard',
        roles: ['CLINIC'],
      },
      {
        id: 'clinic-team',
        label: 'Equipo',
        icon: 'people-outline',
        iconActive: 'people',
        route: 'ClinicTeam',
        roles: ['CLINIC'],
      },
      {
        id: 'clinic-administrators',
        label: 'Administradores',
        icon: 'shield-outline',
        iconActive: 'shield',
        route: 'ClinicAdministrators',
        roles: ['CLINIC'],
      },
      {
        id: 'clinic-services',
        label: 'Servicios',
        icon: 'pricetags-outline',
        iconActive: 'pricetags',
        route: 'ClinicServices',
        roles: ['CLINIC'],
      },
      {
        id: 'clinic-patients',
        label: 'Pacientes',
        icon: 'medical-outline',
        iconActive: 'medical',
        route: 'ClinicPatients',
        roles: ['CLINIC'],
      },
      {
        id: 'clinic-agenda',
        label: 'Agenda',
        icon: 'calendar-outline',
        iconActive: 'calendar',
        route: 'ClinicAgenda',
        roles: ['CLINIC'],
      },
      {
        id: 'clinic-billing',
        label: 'Facturación',
        icon: 'receipt-outline',
        iconActive: 'receipt',
        route: 'ClinicBilling',
        roles: ['CLINIC'],
      },
      {
        id: 'clinic-settings',
        label: 'Configuración',
        icon: 'settings-outline',
        iconActive: 'settings',
        route: 'ClinicSettings',
        roles: ['CLINIC'],
      },
    ],
  },
];

export const PROFESSIONAL_CLINIC_SECTION: NavigationSection = {
  id: 'professional-clinic-admin',
  label: 'Gestión de clínica',
  roles: ['PROFESSIONAL'],
  items: [
    {
      id: 'clinic-dashboard',
      label: 'Inicio',
      icon: 'business-outline',
      iconActive: 'business',
      route: 'ClinicDashboard',
      roles: ['PROFESSIONAL'],
    },
    {
      id: 'clinic-team',
      label: 'Equipo',
      icon: 'people-outline',
      iconActive: 'people',
      route: 'ClinicTeam',
      roles: ['PROFESSIONAL'],
    },
    {
      id: 'clinic-administrators',
      label: 'Administradores',
      icon: 'shield-outline',
      iconActive: 'shield',
      route: 'ClinicAdministrators',
      roles: ['PROFESSIONAL'],
    },
    {
      id: 'clinic-services',
      label: 'Servicios',
      icon: 'pricetags-outline',
      iconActive: 'pricetags',
      route: 'ClinicServices',
      roles: ['PROFESSIONAL'],
    },
    {
      id: 'clinic-patients',
      label: 'Pacientes',
      icon: 'medical-outline',
      iconActive: 'medical',
      route: 'ClinicPatients',
      roles: ['PROFESSIONAL'],
    },
    {
      id: 'clinic-agenda',
      label: 'Agenda',
      icon: 'calendar-outline',
      iconActive: 'calendar',
      route: 'ClinicAgenda',
      roles: ['PROFESSIONAL'],
    },
    {
      id: 'clinic-billing',
      label: 'Facturación',
      icon: 'receipt-outline',
      iconActive: 'receipt',
      route: 'ClinicBilling',
      roles: ['PROFESSIONAL'],
    },
    {
      id: 'clinic-settings',
      label: 'Configuración',
      icon: 'settings-outline',
      iconActive: 'settings',
      route: 'ClinicSettings',
      roles: ['PROFESSIONAL'],
    },
  ],
};

export const PROFESSIONAL_CLINIC_WORKSPACE_SECTION: NavigationSection = {
  id: 'professional-clinic-workspace',
  label: 'Clínica',
  roles: ['PROFESSIONAL'],
  items: [
    {
      id: 'professional-clinic',
      label: 'Mi clínica',
      icon: 'business-outline',
      iconActive: 'business',
      route: 'ProfessionalClinicWorkspace',
      roles: ['PROFESSIONAL'],
    },
  ],
};

export const ADMIN_SECTION: NavigationSection = {
  id: 'admin',
  label: 'Administración',
  roles: ['CLIENT', 'PROFESSIONAL', 'CLINIC'],
  items: [
    {
      id: 'admin-panel',
      label: 'Panel de admin',
      icon: 'shield-outline',
      iconActive: 'shield',
      route: 'AdminPanel',
      roles: ['CLIENT', 'PROFESSIONAL', 'CLINIC'],
    },
  ],
};

export function getNavigationSections(
  role: 'CLIENT' | 'PROFESSIONAL' | 'CLINIC',
  isAdmin?: boolean,
  hasClinicAdminAccess?: boolean,
  hasProfessionalClinicAccess?: boolean,
): NavigationSection[] {
  const professionalClinicSections = [
    ...(hasProfessionalClinicAccess ? [PROFESSIONAL_CLINIC_WORKSPACE_SECTION] : []),
    ...(hasClinicAdminAccess ? [PROFESSIONAL_CLINIC_SECTION] : []),
  ];
  const supportSectionIndex = PROFESSIONAL_SECTIONS.findIndex((section) => section.id === 'support');
  const clinicSectionIndex = supportSectionIndex === -1
    ? PROFESSIONAL_SECTIONS.length
    : supportSectionIndex;
  const professionalSections = [
    ...PROFESSIONAL_SECTIONS.slice(0, clinicSectionIndex),
    ...professionalClinicSections,
    ...PROFESSIONAL_SECTIONS.slice(clinicSectionIndex),
  ];
  const sections = role === 'PROFESSIONAL'
    ? professionalSections
    : role === 'CLINIC'
      ? CLINIC_SECTIONS
      : CLIENT_SECTIONS;
  return isAdmin === true ? [...sections, ADMIN_SECTION] : sections;
}

export const SIDEBAR_THEME: SidebarTheme = {
  width: 224,
  collapsedWidth: 72,
  background: {
    primary: lightTheme.bgCard,
    secondary: lightTheme.bgCard,
    subtle: lightTheme.bgMuted,
    hover: lightTheme.secondaryAlpha12,
    active: lightTheme.secondaryMuted,
    overlay: lightTheme.overlay,
  },
  text: {
    primary: lightTheme.textPrimary,
    secondary: lightTheme.textSecondary,
    muted: lightTheme.textMuted,
    active: lightTheme.textPrimary,
  },
  icon: {
    inactive: lightTheme.textSecondary,
    active: lightTheme.primary,
  },
  activeIndicator: lightTheme.primary,
  border: lightTheme.border,
  borderStrong: lightTheme.secondaryLight,
  shadow: lightTheme.shadowNeutral,
  badge: {
    default: [lightTheme.primary, lightTheme.primaryLight],
    urgent: [lightTheme.warning, lightTheme.error],
    info: [lightTheme.secondary, lightTheme.secondaryLight],
  },
};

export const SIDEBAR_ANIMATIONS = {
  transitionDuration: 220,
  easing: 'ease-out',
  pressScale: 0.98,
  hoverTranslateX: 2,
};

export function getSidebarTheme(theme: Theme): SidebarTheme {
  return {
    width: 224,
    collapsedWidth: 72,
    background: {
      primary: theme.navigationBg,
      secondary: theme.bgCard,
      subtle: theme.bgMuted,
      hover: theme.secondaryAlpha12,
      active: theme.navigationActive,
      overlay: theme.overlayLight,
    },
    text: {
      primary: theme.textPrimary,
      secondary: theme.textSecondary,
      muted: theme.textSecondary,
      active: theme.textPrimary,
    },
    icon: {
      inactive: theme.textSecondary,
      active: theme.selection,
    },
    activeIndicator: theme.selection,
    border: theme.navigationBorder,
    borderStrong: theme.borderStrong,
    shadow: theme.shadowCard,
    badge: {
      default: [theme.actionPrimary, theme.actionPrimary],
      urgent: [theme.warning, theme.error],
      info: [theme.secondary, theme.secondaryLight],
    },
  };
}

export const SIDEBAR_A11Y = {
  minTouchTarget: 44,
  navRole: 'navigation',
  navLabel: 'Main navigation',
};
