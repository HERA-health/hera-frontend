/**
 * Type definitions for the Sidebar navigation system
 * Following Interface Segregation Principle (ISP):
 * - Components depend only on props they need
 * - No massive prop objects with unused fields
 */

import type { ReactNode } from 'react';
import { RootStackParamList } from '../../../constants/types';
import type { ProfessionalTourTargetId } from '../../onboarding/professionalTourTypes';

/**
 * User roles within the HERA platform
 */
export type UserRole = 'CLIENT' | 'PROFESSIONAL' | 'CLINIC';

/**
 * Supported icon names from Ionicons
 * This provides type safety for icon selection
 */
export type IconName = 'cash' | 'cash-outline'
  | 'swap-horizontal'
  | 'swap-horizontal-outline'
  | 'home'
  | 'home-outline'
  | 'search'
  | 'search-outline'
  | 'sparkles'
  | 'sparkles-outline'
  | 'calendar'
  | 'calendar-outline'
  | 'person'
  | 'person-outline'
  | 'grid'
  | 'grid-outline'
  | 'stats-chart'
  | 'stats-chart-outline'
  | 'people'
  | 'people-outline'
  | 'business'
  | 'business-outline'
  | 'medical'
  | 'medical-outline'
  | 'document-text'
  | 'document-text-outline'
  | 'create'
  | 'create-outline'
  | 'call'
  | 'call-outline'
  | 'time'
  | 'time-outline'
  | 'log-out-outline'
  | 'settings'
  | 'settings-outline'
  | 'help-circle'
  | 'megaphone'
  | 'megaphone-outline'
  | 'help-circle-outline'
  | 'shield'
  | 'shield-outline'
  | 'receipt'
  | 'receipt-outline'
  | 'pricetags'
  | 'pricetags-outline'
  | 'heart'
  | 'heart-outline';

/**
 * Navigation item configuration
 * Represents a single navigation destination
 */
export interface NavigationItem {
  /** Unique identifier for the item */
  id: string;
  /** Display label (localized) */
  label: string;
  /** Icon name for inactive state (outline) */
  icon: IconName;
  /** Icon name for active state (filled) - optional, defaults to non-outline version */
  iconActive?: IconName;
  /** Route name to navigate to */
  route: keyof RootStackParamList;
  /** User roles that can see this item */
  roles: UserRole[];
  /** Optional badge text (e.g., "24/7", "New", notification count) */
  badge?: string;
  /** Badge style variant */
  badgeVariant?: 'default' | 'urgent' | 'info';
  /** Whether the item is disabled */
  disabled?: boolean;
  /** Custom badge colors (optional) */
  badgeColors?: [string, string];
  /** Optional onboarding tour target bound to this item */
  tourTargetId?: ProfessionalTourTargetId;
}

/**
 * Navigation section configuration
 * Groups navigation items under a labeled section
 */
export interface NavigationSection {
  /** Unique identifier for the section */
  id: string;
  /** Section header label (e.g., "NAVEGACION", "SOPORTE") */
  label?: string;
  /** Navigation items in this section */
  items: NavigationItem[];
  /** User roles that can see this section */
  roles: UserRole[];
}

/**
 * Props for individual navigation item component
 * ISP: Only the props needed to render a single nav item
 */
export interface NavItemProps {
  /** Navigation item configuration */
  item: NavigationItem;
  /** Whether this item represents the current route */
  isActive: boolean;
  /** Callback when item is pressed */
  onPress: (route: keyof RootStackParamList) => void;
  /** Whether the sidebar is in collapsed state */
  isCollapsed?: boolean;
  /** Dynamic completion notice for this destination */
  notice?: SidebarNotice;
  /** Navigate to the exact section represented by the notice */
  onNoticePress?: (notice: SidebarNotice) => void;
}

export interface SidebarNavigationTarget {
  route: string;
  params?: Record<string, string>;
}

export interface SidebarNotice {
  code: string;
  label: string;
  tone: 'warning' | 'critical' | 'info';
  count: number;
  target: SidebarNavigationTarget;
}

export type SidebarNoticeMap = Record<string, SidebarNotice>;

/**
 * User information for the sidebar user section
 */
export interface SidebarUser {
  /** User's display name */
  name: string;
  /** User's role */
  role: UserRole;
  /** Optional avatar URL */
  avatarUrl?: string;
}

/**
 * Props for the user section component
 * ISP: Minimal props for rendering user info and logout
 */
export interface UserSectionProps {
  /** User information */
  user: SidebarUser;
  /** Subtitle text to display */
  subtitle: string;
  /** Callback when the profile summary is pressed */
  onProfilePress?: () => void;
  /** Callback when logout is pressed */
  onLogout: () => void;
  /** Optional callback before starting the current screen guide */
  onGuideStart?: () => Promise<void> | void;
  /** Whether the sidebar is in collapsed state */
  isCollapsed?: boolean;
}

/**
 * Props for the main Sidebar component
 * DIP: Depends on abstractions (callbacks) not implementations
 */
export interface SidebarProps {
  /** Mobile drawer uses touch-sized disclosure headers and a close control. */
  isMobile?: boolean;
  /** Keep the navigation visible but unavailable while a mandatory gate is open. */
  locked?: boolean;
  /** Optional content that scrolls above the navigation items. */
  scrollHeader?: ReactNode;
  /** Current user's role */
  userRole: UserRole;
  /** Current active route name */
  currentRoute: string;
  /** Callback to navigate to a route */
  onNavigate: (route: keyof RootStackParamList) => void;
  /** User information for the user section */
  user: SidebarUser;
  /** Callback when user logs out */
  onLogout: () => void;
  /** Optional callback before starting the current screen guide */
  onGuideStart?: () => Promise<void> | void;
  /** Whether the user is an admin */
  isAdmin?: boolean;
  /** Whether a professional has clinic owner/admin memberships */
  hasClinicAdminAccess?: boolean;
  /** Whether a professional has at least one active care workspace */
  hasProfessionalClinicAccess?: boolean;
  /** Whether the user/profile section should scroll with navigation content */
  isUserSectionScrollable?: boolean;
  /** Whether the sidebar is in collapsed state */
  isCollapsed?: boolean;
  /** Callback to toggle collapse state */
  onToggleCollapse?: () => void;
  /** Completion notices keyed by navigation item id */
  notices?: SidebarNoticeMap;
  /** Navigate to the section represented by a completion notice */
  onNoticeNavigate?: (notice: SidebarNotice) => void;
}

/**
 * Design tokens specific to the sidebar
 * Centralizes all visual constants
 */
export interface SidebarTheme {
  /** Sidebar width in pixels */
  width: number;
  /** Sidebar width when collapsed (icons only) */
  collapsedWidth: number;
  /** Background colors */
  background: {
    primary: string;
    secondary: string;
    subtle: string;
    hover: string;
    active: string;
    overlay: string;
  };
  /** Text colors */
  text: {
    primary: string;
    secondary: string;
    muted: string;
    active: string;
  };
  /** Icon colors */
  icon: {
    inactive: string;
    active: string;
  };
  /** Active indicator color */
  activeIndicator: string;
  /** Border colors */
  border: string;
  /** Divider/border emphasis for elevated blocks */
  borderStrong: string;
  /** Theme-aware shadow color */
  shadow: string;
  /** Badge colors */
  badge: {
    default: [string, string];
    urgent: [string, string];
    info: [string, string];
  };
}
