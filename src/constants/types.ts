import type { MarketingCapture } from "../seo/professionalContent";
import type { NavigatorScreenParams } from '@react-navigation/native';
/**
 * TypeScript type definitions for HERA - Health Era
 * Defines all core domain models and interfaces
 */

/**
 * Represents a mental health specialist/psychologist
 */
import type { ProfessionalType } from './professionalTypes';
import type { LandingSectionAnchor } from './landingNavigation';
import type { ProfessionalSpecialtyValue } from './professionalMatchingOptions';
import type { PsychologyTopic } from '../seo/publicContent';

export interface Specialist {
  religionCode?: string | null; religionOtherText?: string | null;
  id: string;
  name: string;
  avatar?: string;
  initial: string;
  specialization: string;
  professionalType?: ProfessionalType | null;
  professionalTypeLabel?: string;
  rating: number;
  reviewCount: number;
  description: string;
  matchOrder?: number;
  matchedOptionId?: string | null;
  publicOptions?: import('../services/specialistsService').PublicPriceOption[];
  tags: string[];
  pricePerSession: number;
  firstVisitFree?: boolean;
  verified: boolean;
  isFavorite?: boolean;

  // User information from backend (includes avatar)
  user?: {
    name: string;
    email: string;
    avatar?: string | null;
  };

  // Matching attributes for questionnaire algorithm
  matchingProfile: {
    customSpecialties?: string[]; customTherapeuticApproaches?: string[];
    therapeuticApproach: string[];
    specialties: string[];
    sessionStyle: string;
    personality: string[];
    ageGroups: string[];
    experienceYears: number;
    language: string[];
    availability: string;
    format: string[];
  };

  // Location & modality
  offersInPerson?: boolean;
  offersOnline?: boolean;
  officeCity?: string | null;

  // Distance (calculated by backend when proximity filter is used)
  distance?: number; // in km
}

/**
 * Represents a therapy session (scheduled or completed)
 */
export interface Session {
  id: string;
  specialistId: string;
  specialistName: string;
  date: Date;
  duration: number; // in minutes
  status: 'scheduled' | 'completed' | 'cancelled';
  meetingLink?: string;
  meetingStatus?: 'NONE' | 'REQUIRES_GOOGLE' | 'PENDING' | 'READY' | 'ERROR' | 'INACTIVE';
  type: 'video' | 'audio' | 'chat' | 'in_person';
}

/**
 * User profile information
 */
export interface UserProfile {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  birthDate?: Date;
  gender?: 'male' | 'female' | 'other' | 'prefer_not_to_say';
  occupation?: string;
  avatar?: string;
  initial: string;
  profileCompleted: boolean;
}

/**
 * Feature card for home screen
 */
export interface Feature {
  id: string;
  title: string;
  description: string;
  icon: string;
  iconColor: string;
  iconBackground: string;
}

/**
 * Navigation types for type-safe navigation
 */
import type { ProfessionalClinicWorkspaceSection } from '../services/clinic/professionalWorkspaceService';

export interface BookingOfficeLocation {
  street: string;
  city: string;
  postalCode?: string;
  latitude?: number;
  longitude?: number;
}

export type RootStackParamList = {
  GoogleCalendarIntegration: { attempt?: string } | undefined;
  GoogleCalendarSession: { sessionId: string };
  Landing: { section?: LandingSectionAnchor } | undefined;
  ProfessionalSoftware: undefined;
  ProfessionalDirectory: undefined;
  ProfessionalAgenda: { vista: 'reservas' } | undefined;
  ProfessionalPatients: undefined;
  ProfessionalBillingInfo: { vista: 'bonos' } | undefined;
  ProfessionalFeatures: undefined;
  ProfessionalReviews: undefined;
  ProfessionalAssistantInfo: undefined;
  ProfessionalReferralsInfo: { vista: 'liquidaciones' } | undefined;
  ProfessionalShowcase: { vista?: MarketingCapture } | undefined;
  PsychologyOnline: undefined;
  PsychologyTopic: { topic: Exclude<PsychologyTopic, 'online'> };
  Pricing: undefined;
  Welcome: undefined;
  Login: { userType: 'CLIENT' | 'PROFESSIONAL' | 'CLINIC'; specialization?: string };
  Register: { userType?: 'CLIENT' | 'PROFESSIONAL' | 'CLINIC' } | undefined;
  EmailSentVerification: { email: string; userType: 'CLIENT' | 'PROFESSIONAL' };
  EmailVerification: { token: string };
  ClinicalConsent: { requestId: string; token: string };
  Referrals: { filterClientId?:string; choosePatient?:boolean; id?: string; clientId?: string; token?: string; agreementVersionId?: string } | undefined;
  Collaborations: { id?: string; tab?: 'sessions' | 'periods' | 'patients' | 'summary'; versionId?:string; periodId?: string } | undefined;
  HeraCommissions: { accountId?: string; admin?: boolean; specialistId?: string; clientId?: string } | undefined;
  ClinicConsent: { requestId: string; token: string };
  PublicReview: { token: string };
  LegalDocument: { documentKey: string; version?: string; audience?: 'CLIENT' | 'PROFESSIONAL' | 'CLINIC' };
  RequiredLegalAcceptance: undefined;
  ClinicPending: undefined;
  ClinicDashboard: undefined;
  ClinicSettings: { initialSection?: ClinicSettingsSection } | undefined;
  ClinicAdministrators: undefined;
  ClinicTeam: undefined;
  ClinicServices: undefined;
  ClinicPatients: undefined;
  ClinicAgenda: undefined;
  ClinicBilling: { initialSection?: ClinicBillingInitialSection } | undefined;
  ClinicInvoiceCreate: undefined;
  ForgotPassword: undefined;
  EmailSentPasswordReset: { email: string };
  ResetPassword: { token: string };
  ClinicalPinReset: undefined;
  ProfessionalVerification: undefined;
  MainStack: undefined;
  Home: undefined;
  Specialists: undefined;
  SpecialistsDirectory: { continuityId?: string } | undefined;
  PublicSpecialists: { specialty?: ProfessionalSpecialtyValue; topic?: Exclude<PsychologyTopic, 'madrid' | 'barcelona' | 'cataluna'>; page?: number; professionalTypes?: string; modality?: string } | undefined;
  Sessions: undefined;
  OnDutyPsychologist: undefined;
  Profile: undefined;
  ProfileCompletion: undefined;
  SpecialistDetail: { continuityId?: string; adviceId?: string; specialistId: string; intentToken?: string; optionId?: string };
  Booking: {
    continuityId?: string;
    patientPackageId?: string;
    optionId?: string;
    intentToken?: string;
    specialistId: string;
    initialDate?: string;
    initialSlotStartTime?: string;
    initialSlotEndTime?: string;
    initialVisitSchedule?: 'first' | 'regular';
  };
  Questionnaire: { continuityId?: string } | undefined;
  QuestionnaireResults: { continuityId?: string; adviceId?: string } | undefined;
  MatchingAdvice: { view?: 'changes' | 'advice'; id?: string; specialistId?: string; continuityId?: string } | undefined;
  AdminMatchingAdvice: { id?: string; continuityId?: string } | undefined;
  ProfessionalHome: undefined;
  ProfessionalUpdates: undefined;
  ProfessionalHelp: {
    section?: 'help' | 'feedback';
    requestId?: string;
  } | undefined;
  ProfessionalDashboard: undefined;
  ResourceLibrary: undefined;
  ProfessionalSubscription: { plan?: 'CALMA' | 'CRECIMIENTO' | 'HORIZONTE' } | undefined;
  AdminSubscriptions: { specialistId?: string } | undefined;
  ProfessionalClients: { openCreatePatient?: boolean; returnToReferral?: boolean; agreementVersionId?: string } | undefined;
  ProfessionalClinicPatientDetail: {
    clinicId: string;
    clinicPatientId: string;
  };
  ProfessionalClinicWorkspace: {
    clinicId?: string;
    section?: ProfessionalClinicWorkspaceSection;
    focusId?: string;
  } | undefined;
  ProfessionalSessions: {
    referralClientId?: string;
    replacementSlot?:{id:string;date?:string;duration?:number;type?:'VIDEO_CALL'|'PHONE_CALL'|'IN_PERSON'};
    openAgendaSettings?: boolean;
    openCreateSession?: boolean;
    focusSessionId?: string;
  } | undefined;
  ProfessionalProfile: ({
    initialTab?: ProfessionalProfileTab;
    initialSection?: ProfessionalProfileSection;
  } & (NavigatorScreenParams<ProfileEditorParamList> | { screen?: never })) | undefined;
  ProfessionalPayments: undefined;
  SessionPayment: { bookingId: string; continuityId?: string };
  PackagePayment: { patientPackageId: string };
  ProfessionalBilling: { initialSection?: ProfessionalBillingSection; collaboratorId?: string; agreementId?: string; referralId?: string; month?: string; periodId?: string } | undefined;
  CreateInvoice: {
    invoiceId?: string;
    clientId?: string;
    sessionId?: string;
    sessionDate?: string;
    sessionDuration?: number;
    returnToClientId?: string;
  };
  ProfessionalAvailability: undefined;
  ProfessionalTariffs: { openCreateService?: boolean } | undefined;
  ClientProfile: {
    clientId: string;
    clinicalSessionId?: string;
    clinicalDocumentId?: string;
    initialTab?: 'summary' | 'history' | 'clinical' | 'notes' | 'exercises' | 'documents' | 'packages';
    clinicalWorkspace?: 'general' | 'sessions';
    focusSessionId?: string;
    focusBillingEditor?: boolean;
    focusPersonalEditor?: boolean;
    returnAfterBillingSave?: boolean;
  };
  AdminPanel: {
    initialTab?: 'dashboard' | 'verifications' | 'management' | 'commissions' | 'subscriptions' | 'help' | 'feedback' | 'resources';
    subscriptionSpecialistId?: string;
    dashboardSection?: import('../services/adminMetricsTypes').MetricsSection;
    dashboardFilters?: import('../services/adminMetricsTypes').MetricsFilters;
    commissionAccountId?: string;
    commissionSpecialistId?: string;
    requestId?: string;
  } | undefined;
  AdminSpecialistDetail: { specialist: string }; // JSON-serialized PendingSpecialist
  SpecialistDetailAdmin: { specialistId: string };
  PublicSpecialistProfile: { profileRef: string; intentToken?: string; optionId?: string };
};

export type MainTabParamList = {
  Home: undefined;
  Specialists: undefined;
  Sessions: { refresh?: boolean; showSuccess?: boolean } | undefined;
  Profile: undefined;
};

export type ProfessionalProfileTab =
  | 'information'
  | 'mi-espacio'
  | 'agenda'
  | 'credentials'
  | 'pricing'
  | 'privacy'
  | 'google'
  | 'reviews'
  | 'account';

export type ProfileEditorParamList = {
  ProfileSections: undefined;
  ProfileSection: { tab: Exclude<ProfessionalProfileTab, 'agenda'> };
};

export type ProfessionalProfileSection =
  | 'identity'
  | 'bio'
  | 'matching'
  | 'languages'
  | 'modality'
  | 'location'
  | 'verification'
  | 'insurance';

export type ProfessionalBillingSection = 'fiscal' | 'invoiceGeneration' | 'invoiceDelivery';
export type ClinicSettingsSection = 'contact';
export type ClinicBillingInitialSection = 'config';

/**
 * Filter options for specialists screen
 */
export interface SpecialistFilters {
  specializations: string[];
  priceRange: {
    min: number;
    max: number;
  };
  rating: number;
  firstVisitFree: boolean;
}

/**
 * Sort options for specialists
 */
export type SortOption =
  | 'recommended'
  | 'rating'
  | 'price_low'
  | 'price_high'
  | 'availability'
  | 'distance';

/**
 * Tab type for profile screen
 * Simplified to 2 essential tabs: personal info and payment/billing
 */
export type ProfileTab =
  | 'information'
  | 'payment';

/**
 * Session tab type
 */
export type SessionTab = 'upcoming' | 'history';

/**
 * Professional session tab type
 */
export type ProfessionalSessionTab = 'upcoming' | 'history' | 'pending';

/**
 * Professional session view mode
 */
export type SessionViewMode = 'day' | 'week' | 'month' | 'list';

/**
 * Session status with display info
 */
export type SessionDisplayStatus = 'confirmed' | 'pending' | 'in_progress' | 'completed' | 'cancelled';

/**
 * Client/Patient information for professionals
 */
export interface Client {
  id: string;
  name: string;
  initial: string;
  email: string;
  phone?: string;
  avatar?: string;
  lastSession?: Date;
  nextSession?: Date;
  totalSessions: number;
  status: 'active' | 'inactive' | 'pending';
  startDate?: Date;
  tags?: string[];

  // User information from backend (includes avatar)
  user?: {
    id?: string;
    name: string;
    email: string;
    avatar?: string | null;
  };
}

/**
 * Professional statistics
 */
export interface ProfessionalStats {
  totalClients: number;
  sessionsThisWeek: number;
  averageRating: number;
  pendingAppointments: number;
}

/**
 * Session from professional's perspective
 */
export interface ProfessionalSession {
  paymentManagedByOrigin?: boolean;
  provenance?: 'DIRECTORY' | 'OWN' | 'REFERRAL' | 'COLLABORATION' | 'UNDETERMINED';
  relationshipContext?: Array<'REFERRAL' | 'COLLABORATION'>;
  paymentBooking?: { id: string; status: string; totalCents: number; paidAt: string | null; acceptanceDeadline: string | null } | null;
  packageUses?: Array<{ patientPackageId: string; ordinal: number; status: string }>;
  privateOptionId?: string | null;
  bookedPrivateServiceName?: string | null;
  id: string;
  clientId: string;
  clientName: string;
  clientInitial: string;
  date: Date;
  duration: number; // in minutes
  status: 'scheduled' | 'completed' | 'cancelled' | 'pending';
  meetingLink?: string;
  meetingStatus?: 'NONE' | 'REQUIRES_GOOGLE' | 'PENDING' | 'READY' | 'ERROR' | 'INACTIVE';
  type: 'video' | 'audio' | 'chat' | 'in_person';
  clientEmail?: string | null;
  clientSource?: 'REGISTERED' | 'MANAGED';
  clientUserId?: string | null;
  clientAvatar?: string;
  hasInvoice?: boolean;
  origin?: 'PRIVATE' | 'CLINIC';
  clinicContext?: {
    clinicId: string;
    clinicName: string;
    clinicSpecialistId: string | null;
    displayName: string | null;
    professionalTitle: string | null;
  } | null;
  actions?: {
    canConfirm: boolean;
    canCancel: boolean;
    canComplete: boolean;
    canModifySchedule: boolean;
    canJoinVideo: boolean;
    canOpenClinicalNotes: boolean;
  };
}

// ============================================================================
// TYPED NAVIGATION HELPERS
// ============================================================================

import { NavigationProp, RouteProp } from '@react-navigation/native';

/**
 * Typed navigation prop for use with useNavigation hook
 *
 * Usage:
 * const navigation = useNavigation<AppNavigationProp>();
 */
export type AppNavigationProp = NavigationProp<RootStackParamList>;

/**
 * Typed route prop for use with useRoute hook
 *
 * Usage:
 * const route = useRoute<AppRouteProp<'Login'>>();
 */
export type AppRouteProp<T extends keyof RootStackParamList> = RouteProp<RootStackParamList, T>;

/**
 * Typed screen props for screen components
 *
 * Usage:
 * type Props = ScreenProps<'Login'>;
 * const LoginScreen: React.FC<Props> = ({ navigation, route }) => { ... }
 */
export type ScreenProps<T extends keyof RootStackParamList> = {
  navigation: NavigationProp<RootStackParamList, T>;
  route: RouteProp<RootStackParamList, T>;
};

/**
 * Typed tab navigation prop
 */
export type TabNavigationProp = NavigationProp<MainTabParamList>;

/**
 * Typed tab route prop
 */
export type TabRouteProp<T extends keyof MainTabParamList> = RouteProp<MainTabParamList, T>;
