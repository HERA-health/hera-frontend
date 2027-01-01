import { PublicAudienceProvider } from '../contexts/ThemeContext';
import { useQuestionnaireDraft, QuestionnaireSaveGate, takeQuestionnaireDestination } from '../contexts/QuestionnaireDraftContext';
import { SESSION_PAYMENTS_VISIBLE } from '../config/sessionPayments';
import { RESOURCES_VISIBLE } from '../config/resources';
import { subscribeLegalUpdate } from '../services/legalEvents';
import { hasPendingClinicalPinReset, subscribeClinicalPinReset } from '../services/clinicalPinResetIntent';
import { getCalendarIntent } from '../services/googleCalendarIntent';
import {
  getPendingReferralIntent, getPendingCollaborationIntent, getPendingContinuityIntent,
  getPendingClinicIntent, rememberClinicIntent,
} from '../services/pendingReferralIntent';
import React, { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { AppState, Platform, StyleSheet, Text, View } from 'react-native';
import {
  createNativeStackNavigator,
  type NativeStackScreenProps,
} from '@react-navigation/native-stack';
import { RootStackParamList } from '../constants/types';
import { useAuth } from '../contexts/AuthContext';
import { useWorkspacePrivacy } from '../hooks/useWorkspacePrivacy';
import LoadingScreen from '../screens/LoadingScreen';
import { LandingPage } from '../screens/landing/LandingPage';
import { LegalDocumentScreen } from '../screens/legal/LegalDocumentScreen';
import { RequiredLegalAcceptanceScreen } from '../screens/legal/RequiredLegalAcceptanceScreen';
import { GatedLegalDocumentScreen } from '../screens/legal/LegalGateLayout';
import { getLegalStatus, type LegalAcceptanceStatus } from '../services/legalService';
import { getErrorCode, getErrorMessage } from '../constants/errors';
import { Button } from '../components/common/Button';
import { useTheme } from '../contexts/ThemeContext';
import {
  createDeferredRouteComponent,
  type RouteModule,
} from '../utils/createDeferredRouteComponent';
import {
  clearPendingBookingIntent,
  consumePendingBookingIntent,
  mapPendingIntentToBookingParams,
} from '../services/pendingBookingIntentService';

const Stack = createNativeStackNavigator<RootStackParamList>();

type StackRouteProps<T extends keyof RootStackParamList> = NativeStackScreenProps<
  RootStackParamList,
  T
>;

const DeferredMainLayout = createDeferredRouteComponent<{ children: React.ReactNode }>(
  () => Platform.OS === 'web'
    ? import('../components/navigation/MainLayout')
    : require('../components/navigation/MainLayout'),
  { displayName: 'DeferredMainLayout', exportName: 'MainLayout' },
);

const renderWithMainLayout = (content: React.ReactElement) => (
  <DeferredMainLayout>{content}</DeferredMainLayout>
);

const createDeferredRoute = <T extends keyof RootStackParamList>(
  loadModule: () => RouteModule<StackRouteProps<T>>,
  options: {
    displayName: string;
    exportName?: string;
  }
): React.FC<StackRouteProps<T>> =>
  createDeferredRouteComponent<StackRouteProps<T>>(loadModule, options);

const createDeferredLayoutRoute = <T extends keyof RootStackParamList>(
  loadModule: () => RouteModule<StackRouteProps<T>>,
  options: {
    displayName: string;
    exportName?: string;
  }
): React.FC<StackRouteProps<T>> => {
  const DeferredScreen = createDeferredRoute(loadModule, options);

  const DeferredLayoutRoute: React.FC<StackRouteProps<T>> = (props) =>
    renderWithMainLayout(<DeferredScreen {...props} />);

  DeferredLayoutRoute.displayName = `${options.displayName}WithLayout`;

  return DeferredLayoutRoute;
};

const GoogleCalendarIntegrationRoute = createDeferredLayoutRoute<'GoogleCalendarIntegration'>(
  () => Platform.OS === 'web' ? import('../screens/professional/GoogleCalendarScreen') : require('../screens/professional/GoogleCalendarScreen'),
  { displayName: 'GoogleCalendarIntegrationRoute', exportName: 'GoogleCalendarScreen' },
);
const GoogleCalendarSessionRoute = createDeferredLayoutRoute<'GoogleCalendarSession'>(
  () => Platform.OS === 'web' ? import('../screens/professional/GoogleCalendarScreen') : require('../screens/professional/GoogleCalendarScreen'),
  { displayName: 'GoogleCalendarSessionRoute', exportName: 'GoogleCalendarSessionScreen' },
);
const ProfessionalLegalDocumentRoute = createDeferredLayoutRoute<'LegalDocument'>(
  () => Platform.OS === 'web' ? import('../screens/legal/LegalDocumentScreen') : require('../screens/legal/LegalDocumentScreen'),
  { displayName: 'ProfessionalLegalDocumentRoute', exportName: 'LegalDocumentScreen' },
);

function PatientLandingRoute() {
  return Platform.OS === 'web' ? <PublicAudienceProvider audience="patient"><LandingPage /></PublicAudienceProvider> : <LandingPage />;
}

const ProfessionalSoftwareRoute = createDeferredRoute<'ProfessionalSoftware'>(
  () => Platform.OS === 'web' ? import('../screens/landing/ProfessionalMarketingScreen') : require('../screens/landing/ProfessionalMarketingScreen'),
  { displayName: 'ProfessionalSoftwareRoute', exportName: 'ProfessionalMarketingScreen' },
);
const ProfessionalDirectoryRoute = createDeferredRoute<'ProfessionalDirectory'>(
  () => Platform.OS === 'web' ? import('../screens/landing/ProfessionalMarketingScreen') : require('../screens/landing/ProfessionalMarketingScreen'),
  { displayName: 'ProfessionalDirectoryRoute', exportName: 'ProfessionalMarketingScreen' },
);
const ProfessionalAgendaRoute = createDeferredRoute<'ProfessionalAgenda'>(
  () => Platform.OS === 'web' ? import('../screens/landing/ProfessionalMarketingScreen') : require('../screens/landing/ProfessionalMarketingScreen'),
  { displayName: 'ProfessionalAgendaRoute', exportName: 'ProfessionalMarketingScreen' },
);
const ProfessionalPatientsRoute = createDeferredRoute<'ProfessionalPatients'>(
  () => Platform.OS === 'web' ? import('../screens/landing/ProfessionalMarketingScreen') : require('../screens/landing/ProfessionalMarketingScreen'),
  { displayName: 'ProfessionalPatientsRoute', exportName: 'ProfessionalMarketingScreen' },
);
const ProfessionalBillingInfoRoute = createDeferredRoute<'ProfessionalBillingInfo'>(
  () => Platform.OS === 'web' ? import('../screens/landing/ProfessionalMarketingScreen') : require('../screens/landing/ProfessionalMarketingScreen'),
  { displayName: 'ProfessionalBillingInfoRoute', exportName: 'ProfessionalMarketingScreen' },
);

// The feature pages use the same marketing document and read their own route.
const ProfessionalFeatureRoute = createDeferredRouteComponent(
  () => Platform.OS === 'web' ? import('../screens/landing/ProfessionalMarketingScreen') : require('../screens/landing/ProfessionalMarketingScreen'),
  { displayName: 'ProfessionalFeatureRoute', exportName: 'ProfessionalMarketingScreen' },
);
const professionalFeatureScreens = (
  <>
    <Stack.Screen name="ProfessionalFeatures" component={ProfessionalFeatureRoute} />
    <Stack.Screen name="ProfessionalReviews" component={ProfessionalFeatureRoute} />
    <Stack.Screen name="ProfessionalAssistantInfo" component={ProfessionalFeatureRoute} />
    <Stack.Screen name="ProfessionalReferralsInfo" component={ProfessionalFeatureRoute} />
  </>
);

const PricingRoute = createDeferredRoute<'Pricing'>(
  () => Platform.OS === 'web' ? import('../screens/landing/PricingScreen') : require('../screens/landing/PricingScreen'),
  { displayName: 'PricingRoute', exportName: 'PricingScreen' },
);

const ProfessionalShowcaseRoute = createDeferredRoute<'ProfessionalShowcase'>(
  () => Platform.OS === 'web' ? import('../screens/landing/ProfessionalShowcaseScreen') : require('../screens/landing/ProfessionalShowcaseScreen'),
  {
    displayName: 'ProfessionalShowcaseRoute',
    exportName: 'ProfessionalShowcaseScreen',
  }
);
const WelcomeRoute = createDeferredRoute<'Welcome'>(
  () => Platform.OS === 'web' ? import('../screens/auth/WelcomeScreen') : require('../screens/auth/WelcomeScreen'),
  { displayName: 'WelcomeRoute', exportName: 'WelcomeScreen' }
);
const LoginRoute = createDeferredRoute<'Login'>(
  () => Platform.OS === 'web' ? import('../screens/auth/LoginScreen') : require('../screens/auth/LoginScreen'),
  { displayName: 'LoginRoute', exportName: 'LoginScreen' }
);
const RegisterRoute = createDeferredRoute<'Register'>(
  () => Platform.OS === 'web' ? import('../screens/auth/RegisterScreen') : require('../screens/auth/RegisterScreen'),
  { displayName: 'RegisterRoute', exportName: 'RegisterScreen' }
);
const EmailSentVerificationRoute = createDeferredRoute<'EmailSentVerification'>(
  () => Platform.OS === 'web' ? import('../screens/auth/EmailSentVerificationScreen') : require('../screens/auth/EmailSentVerificationScreen'),
  {
    displayName: 'EmailSentVerificationRoute',
    exportName: 'EmailSentVerificationScreen',
  }
);
const EmailVerificationRoute = createDeferredRoute<'EmailVerification'>(
  () => Platform.OS === 'web' ? import('../screens/auth/EmailVerificationScreen') : require('../screens/auth/EmailVerificationScreen'),
  { displayName: 'EmailVerificationRoute', exportName: 'EmailVerificationScreen' }
);
const ClinicalConsentRoute = createDeferredRoute<'ClinicalConsent'>(
  () => Platform.OS === 'web' ? import('../screens/clinical/ClinicalConsentScreen') : require('../screens/clinical/ClinicalConsentScreen'),
  { displayName: 'ClinicalConsentRoute', exportName: 'ClinicalConsentScreen' }
);
const DeferredReferralsRoute = createDeferredRoute<'Referrals'>(() => Platform.OS === 'web' ? import('../screens/referrals/ReferralsScreen') : require('../screens/referrals/ReferralsScreen'), { displayName: 'ReferralsRoute', exportName: 'ReferralsScreen' });
const HeraCommissionsRoute = createDeferredLayoutRoute<'HeraCommissions'>(() => Platform.OS === 'web' ? import('../screens/commissions/HeraCommissionsScreen') : require('../screens/commissions/HeraCommissionsScreen'), { displayName: 'HeraCommissionsRoute', exportName: 'HeraCommissionsScreen' });
const DeferredCollaborationsRoute = createDeferredRoute<'Collaborations'>(() => Platform.OS === 'web' ? import('../screens/collaborations/CollaborationsScreen') : require('../screens/collaborations/CollaborationsScreen'), { displayName: 'CollaborationsRoute', exportName: 'CollaborationsScreen' });
const CollaborationsRoute: React.FC<StackRouteProps<'Collaborations'>> = (props) => {
  const { isAuthenticated } = useAuth();
  const content = <DeferredCollaborationsRoute {...props} />;
  return isAuthenticated ? renderWithMainLayout(content) : content;
};
const ReferralsRoute: React.FC<StackRouteProps<'Referrals'>> = (props) => {
  const { isAuthenticated } = useAuth();
  const content = <DeferredReferralsRoute {...props} />;
  return isAuthenticated ? renderWithMainLayout(content) : content;
};
const ClinicConsentRoute = createDeferredRoute<'ClinicConsent'>(
  () => Platform.OS === 'web' ? import('../screens/clinic/ClinicConsentScreen') : require('../screens/clinic/ClinicConsentScreen'),
  { displayName: 'ClinicConsentRoute', exportName: 'ClinicConsentScreen' }
);
const ForgotPasswordRoute = createDeferredRoute<'ForgotPassword'>(
  () => Platform.OS === 'web' ? import('../screens/auth/ForgotPasswordScreen') : require('../screens/auth/ForgotPasswordScreen'),
  { displayName: 'ForgotPasswordRoute', exportName: 'ForgotPasswordScreen' }
);
const EmailSentPasswordResetRoute = createDeferredRoute<'EmailSentPasswordReset'>(
  () => Platform.OS === 'web' ? import('../screens/auth/EmailSentPasswordResetScreen') : require('../screens/auth/EmailSentPasswordResetScreen'),
  {
    displayName: 'EmailSentPasswordResetRoute',
    exportName: 'EmailSentPasswordResetScreen',
  }
);
const ClinicalPinResetRoute = createDeferredRoute<'ClinicalPinReset'>(
  () => Platform.OS === 'web' ? import('../screens/clinical/ClinicalPinResetScreen') : require('../screens/clinical/ClinicalPinResetScreen'),
  { displayName: 'ClinicalPinResetRoute', exportName: 'ClinicalPinResetScreen' }
);
const ResetPasswordRoute = createDeferredRoute<'ResetPassword'>(
  () => Platform.OS === 'web' ? import('../screens/auth/ResetPasswordScreen') : require('../screens/auth/ResetPasswordScreen'),
  { displayName: 'ResetPasswordRoute', exportName: 'ResetPasswordScreen' }
);
const ProfessionalVerificationRoute = createDeferredRoute<'ProfessionalVerification'>(
  () => Platform.OS === 'web' ? import('../screens/auth/ProfessionalVerificationScreen') : require('../screens/auth/ProfessionalVerificationScreen'),
  {
    displayName: 'ProfessionalVerificationRoute',
    exportName: 'ProfessionalVerificationScreen',
  }
);
const ClinicPendingRoute = createDeferredRoute<'ClinicPending'>(
  () => Platform.OS === 'web' ? import('../screens/clinic/ClinicPendingScreen') : require('../screens/clinic/ClinicPendingScreen'),
  {
    displayName: 'ClinicPendingRoute',
    exportName: 'ClinicPendingScreen',
  }
);
const ClinicDashboardRoute = createDeferredLayoutRoute<'ClinicDashboard'>(
  () => Platform.OS === 'web' ? import('../screens/clinic/ClinicDashboardScreen') : require('../screens/clinic/ClinicDashboardScreen'),
  {
    displayName: 'ClinicDashboardRoute',
    exportName: 'ClinicDashboardScreen',
  }
);
const ClinicSettingsRoute = createDeferredLayoutRoute<'ClinicSettings'>(
  () => Platform.OS === 'web' ? import('../screens/clinic/ClinicSettingsScreen') : require('../screens/clinic/ClinicSettingsScreen'),
  {
    displayName: 'ClinicSettingsRoute',
    exportName: 'ClinicSettingsScreen',
  }
);
const ClinicAdministratorsRoute = createDeferredLayoutRoute<'ClinicAdministrators'>(
  () => Platform.OS === 'web' ? import('../screens/clinic/ClinicAdministratorsScreen') : require('../screens/clinic/ClinicAdministratorsScreen'),
  {
    displayName: 'ClinicAdministratorsRoute',
    exportName: 'ClinicAdministratorsScreen',
  }
);
const ClinicTeamRoute = createDeferredLayoutRoute<'ClinicTeam'>(
  () => Platform.OS === 'web' ? import('../screens/clinic/ClinicTeamScreen') : require('../screens/clinic/ClinicTeamScreen'),
  {
    displayName: 'ClinicTeamRoute',
    exportName: 'ClinicTeamScreen',
  }
);
const ClinicServicesRoute = createDeferredLayoutRoute<'ClinicServices'>(
  () => Platform.OS === 'web' ? import('../screens/clinic/ClinicServicesScreen') : require('../screens/clinic/ClinicServicesScreen'),
  {
    displayName: 'ClinicServicesRoute',
    exportName: 'ClinicServicesScreen',
  }
);
const ClinicPatientsRoute = createDeferredLayoutRoute<'ClinicPatients'>(
  () => Platform.OS === 'web' ? import('../screens/clinic/ClinicPatientsScreen') : require('../screens/clinic/ClinicPatientsScreen'),
  {
    displayName: 'ClinicPatientsRoute',
    exportName: 'ClinicPatientsScreen',
  }
);
const ClinicAgendaRoute = createDeferredLayoutRoute<'ClinicAgenda'>(
  () => Platform.OS === 'web' ? import('../screens/clinic/ClinicAgendaScreen') : require('../screens/clinic/ClinicAgendaScreen'),
  {
    displayName: 'ClinicAgendaRoute',
    exportName: 'ClinicAgendaScreen',
  }
);
const ClinicBillingRoute = createDeferredLayoutRoute<'ClinicBilling'>(
  () => Platform.OS === 'web' ? import('../screens/clinic/ClinicBillingScreen') : require('../screens/clinic/ClinicBillingScreen'),
  {
    displayName: 'ClinicBillingRoute',
    exportName: 'ClinicBillingScreen',
  }
);
const ClinicInvoiceCreateRoute = createDeferredLayoutRoute<'ClinicInvoiceCreate'>(
  () => Platform.OS === 'web' ? import('../screens/clinic/ClinicInvoiceCreateScreen') : require('../screens/clinic/ClinicInvoiceCreateScreen'),
  {
    displayName: 'ClinicInvoiceCreateRoute',
    exportName: 'ClinicInvoiceCreateScreen',
  }
);
const HomeRoute = createDeferredLayoutRoute<'Home'>(
  () => Platform.OS === 'web' ? import('../screens/home/HomeScreen') : require('../screens/home/HomeScreen'),
  { displayName: 'HomeRoute' }
);
const SpecialistsRoute = createDeferredLayoutRoute<'Specialists'>(
  () => Platform.OS === 'web' ? import('../screens/specialists/SpecialistsScreen') : require('../screens/specialists/SpecialistsScreen'),
  { displayName: 'SpecialistsRoute' }
);
const SpecialistDetailRoute = createDeferredLayoutRoute<'SpecialistDetail'>(
  () => Platform.OS === 'web' ? import('../screens/specialists/SpecialistDetailScreen') : require('../screens/specialists/SpecialistDetailScreen'),
  { displayName: 'SpecialistDetailRoute', exportName: 'SpecialistDetailScreen' }
);
const SpecialistsDirectoryRoute = createDeferredLayoutRoute<'SpecialistsDirectory'>(
  () => Platform.OS === 'web' ? import('../screens/specialists/SpecialistsScreen') : require('../screens/specialists/SpecialistsScreen'),
  { displayName: 'SpecialistsDirectoryRoute', exportName: 'SpecialistsDirectoryScreen' }
);
const SessionsRoute = createDeferredLayoutRoute<'Sessions'>(
  () => Platform.OS === 'web' ? import('../screens/sessions/SessionsScreen') : require('../screens/sessions/SessionsScreen'),
  { displayName: 'SessionsRoute' }
);
const ProfileRoute = createDeferredLayoutRoute<'Profile'>(
  () => Platform.OS === 'web' ? import('../screens/profile/ProfileScreen') : require('../screens/profile/ProfileScreen'),
  { displayName: 'ProfileRoute' }
);
const ProfileCompletionRoute = createDeferredRoute<'ProfileCompletion'>(
  () => Platform.OS === 'web' ? import('../screens/profile/ProfileCompletionScreen') : require('../screens/profile/ProfileCompletionScreen'),
  { displayName: 'ProfileCompletionRoute' }
);
const BookingRoute = createDeferredLayoutRoute<'Booking'>(
  () => Platform.OS === 'web' ? import('../screens/booking/BookingScreen') : require('../screens/booking/BookingScreen'),
  { displayName: 'BookingRoute', exportName: 'PatientBookingScreen' }
);
const PublicBookingRoute = createDeferredRoute<'Booking'>(
  () => Platform.OS === 'web' ? import('../screens/booking/BookingScreen') : require('../screens/booking/BookingScreen'),
  { displayName: 'PublicBookingRoute', exportName: 'BookingScreen' }
);
const QuestionnaireRoute = createDeferredRoute<'Questionnaire'>(
  () => Platform.OS === 'web' ? import('../screens/questionnaire/QuestionnaireScreen') : require('../screens/questionnaire/QuestionnaireScreen'),
  { displayName: 'QuestionnaireRoute', exportName: 'QuestionnaireScreen' }
);
const GuestContinuityRoute = createDeferredRoute<'MatchingAdvice'>(() => import('../screens/specialists/DirectoryContinuity'), { displayName: 'GuestContinuityRoute', exportName: 'DirectoryGuestEntry' });
const MatchingAdviceRoute = createDeferredLayoutRoute<'MatchingAdvice'>(() => import('../screens/questionnaire/MatchingAdviceScreen'), { displayName: 'MatchingAdviceRoute', exportName: 'MatchingAdviceScreen' });
const AdminMatchingAdviceRoute = createDeferredLayoutRoute<'AdminMatchingAdvice'>(() => import('../screens/questionnaire/MatchingAdviceScreen'), { displayName: 'AdminMatchingAdviceRoute', exportName: 'MatchingAdviceScreen' });
const QuestionnaireResultsRoute = createDeferredLayoutRoute<'QuestionnaireResults'>(
  () => Platform.OS === 'web' ? import('../screens/questionnaire/QuestionnaireResultsScreen') : require('../screens/questionnaire/QuestionnaireResultsScreen'),
  {
    displayName: 'QuestionnaireResultsRoute',
    exportName: 'QuestionnaireResultsScreen',
  }
);
const OnDutyPsychologistRoute = createDeferredLayoutRoute<'OnDutyPsychologist'>(
  () => Platform.OS === 'web' ? import('../screens/onduty/OnDutyPsychologistScreen') : require('../screens/onduty/OnDutyPsychologistScreen'),
  {
    displayName: 'OnDutyPsychologistRoute',
    exportName: 'OnDutyPsychologistScreen',
  }
);
const DeferredProfessionalHomeRoute = createDeferredLayoutRoute<'ProfessionalHome'>(
  () => Platform.OS === 'web' ? import('../screens/professional/ProfessionalHomeScreen') : require('../screens/professional/ProfessionalHomeScreen'),
  { displayName: 'ProfessionalHomeRoute', exportName: 'ProfessionalHomeScreen' }
);
// A signed-out deep link only opens login. Membership is checked by the private workspace.
const ClinicLoginRoute: React.FC<StackRouteProps<'ProfessionalClinicWorkspace'>> = ({ route, navigation }) => {
  useEffect(() => {
    let active = true;
    void rememberClinicIntent(route.params).then(() => {
      if (active) navigation.replace('Login', { userType: 'PROFESSIONAL' });
    });
    return () => { active = false; };
  }, [navigation, route.params]);
  return <LoadingScreen />;
};

const ProfessionalHomeRoute: React.FC<StackRouteProps<'ProfessionalHome'>> = (props) => {
  useEffect(() => { let active = true; void (async () => {
    const referralId = await getPendingReferralIntent();
    const collaboration = await getPendingCollaborationIntent();
    const clinic = await getPendingClinicIntent();
    if (!active) return;
    if (referralId) props.navigation.navigate('Referrals', { id: referralId });
    else if (collaboration) props.navigation.navigate('Collaborations', collaboration);
    else if (clinic) props.navigation.navigate('ProfessionalClinicWorkspace', clinic);
  })(); return () => { active = false; }; }, [props.navigation]);
  return <DeferredProfessionalHomeRoute {...props} />;
};
const ProfessionalUpdatesRoute = createDeferredLayoutRoute<'ProfessionalUpdates'>(
  () => Platform.OS === 'web' ? import('../screens/professional/ProfessionalUpdatesScreen') : require('../screens/professional/ProfessionalUpdatesScreen'),
  { displayName: 'ProfessionalUpdatesRoute', exportName: 'ProfessionalUpdatesScreen' }
);
const ProfessionalHelpRoute = createDeferredLayoutRoute<'ProfessionalHelp'>(
  () => Platform.OS === 'web' ? import('../screens/professional/ProfessionalHelpScreen') : require('../screens/professional/ProfessionalHelpScreen'),
  { displayName: 'ProfessionalHelpRoute', exportName: 'ProfessionalHelpScreen' }
);
const ResourceLibraryRoute = createDeferredLayoutRoute<'ResourceLibrary'>(
  () => Platform.OS === 'web' ? import('../screens/professional/ResourceLibraryScreen') : require('../screens/professional/ResourceLibraryScreen'),
  { displayName: 'ResourceLibraryRoute', exportName: 'ResourceLibraryScreen' }
);
const ProfessionalSubscriptionRoute = createDeferredLayoutRoute<'ProfessionalSubscription'>(
  () => Platform.OS === 'web' ? import('../screens/professional/ProfessionalSubscriptionScreen') : require('../screens/professional/ProfessionalSubscriptionScreen'),
  { displayName: 'ProfessionalSubscriptionRoute', exportName: 'ProfessionalSubscriptionScreen' }
);
const AdminSubscriptionsRoute = createDeferredLayoutRoute<'AdminSubscriptions'>(
  () => Platform.OS === 'web' ? import('../screens/admin/AdminSubscriptionsScreen') : require('../screens/admin/AdminSubscriptionsScreen'),
  { displayName: 'AdminSubscriptionsRoute', exportName: 'AdminSubscriptionsScreen' }
);
const ProfessionalDashboardRoute = createDeferredLayoutRoute<'ProfessionalDashboard'>(
  () => Platform.OS === 'web' ? import('../screens/professional/DashboardScreen') : require('../screens/professional/DashboardScreen'),
  { displayName: 'ProfessionalDashboardRoute', exportName: 'DashboardScreen' }
);
const ProfessionalClientsRoute = createDeferredLayoutRoute<'ProfessionalClients'>(
  () => Platform.OS === 'web' ? import('../screens/professional/ProfessionalClientsScreen') : require('../screens/professional/ProfessionalClientsScreen'),
  { displayName: 'ProfessionalClientsRoute', exportName: 'ProfessionalClientsScreen' }
);
const ProfessionalClinicPatientDetailRoute = createDeferredLayoutRoute<'ProfessionalClinicPatientDetail'>(
  () => Platform.OS === 'web' ? import('../screens/professional/ProfessionalClinicPatientDetailScreen') : require('../screens/professional/ProfessionalClinicPatientDetailScreen'),
  {
    displayName: 'ProfessionalClinicPatientDetailRoute',
    exportName: 'ProfessionalClinicPatientDetailScreen',
  }
);
const ProfessionalClinicWorkspaceRoute = createDeferredLayoutRoute<'ProfessionalClinicWorkspace'>(
  () => Platform.OS === 'web' ? import('../screens/professional/ProfessionalClinicWorkspaceScreen') : require('../screens/professional/ProfessionalClinicWorkspaceScreen'),
  {
    displayName: 'ProfessionalClinicWorkspaceRoute',
    exportName: 'ProfessionalClinicWorkspaceScreen',
  },
);
const ProfessionalSessionsRoute = createDeferredLayoutRoute<'ProfessionalSessions'>(
  () => Platform.OS === 'web' ? import('../screens/professional/ProfessionalSessionsScreen') : require('../screens/professional/ProfessionalSessionsScreen'),
  {
    displayName: 'ProfessionalSessionsRoute',
    exportName: 'ProfessionalSessionsScreen',
  }
);
const ProfessionalTariffsRoute = createDeferredLayoutRoute<'ProfessionalTariffs'>(
  () => Platform.OS === 'web' ? import('../screens/professional/ProfessionalTariffsScreen') : require('../screens/professional/ProfessionalTariffsScreen'),
  { displayName: 'ProfessionalTariffsRoute', exportName: 'ProfessionalTariffsScreen' }
);

const PackagePaymentRoute = createDeferredRoute<'PackagePayment'>(() => Platform.OS === 'web' ? import('../screens/payments/PackagePaymentScreen') : require('../screens/payments/PackagePaymentScreen'), { displayName: 'PackagePaymentRoute', exportName: 'PackagePaymentScreen' });
const SessionPaymentRoute = createDeferredRoute<'SessionPayment'>(() => Platform.OS === 'web' ? import('../screens/payments/SessionPaymentScreen') : require('../screens/payments/SessionPaymentScreen'), { displayName: 'SessionPaymentRoute', exportName: 'SessionPaymentScreen' });
const ProfessionalPaymentsRoute = createDeferredLayoutRoute<'ProfessionalPayments'>(() => Platform.OS === 'web' ? import('../screens/payments/ProfessionalPaymentsScreen') : require('../screens/payments/ProfessionalPaymentsScreen'), { displayName: 'ProfessionalPaymentsRoute', exportName: 'ProfessionalPaymentsScreen' });

const ProfessionalBillingRoute = createDeferredLayoutRoute<'ProfessionalBilling'>(
  () => Platform.OS === 'web' ? import('../screens/professional/BillingScreen') : require('../screens/professional/BillingScreen'),
  { displayName: 'ProfessionalBillingRoute', exportName: 'BillingScreen' }
);
const CreateInvoiceRoute = createDeferredLayoutRoute<'CreateInvoice'>(
  () => Platform.OS === 'web' ? import('../screens/professional/CreateInvoiceScreen') : require('../screens/professional/CreateInvoiceScreen'),
  { displayName: 'CreateInvoiceRoute', exportName: 'CreateInvoiceScreen' }
);
const ProfessionalProfileRoute = createDeferredLayoutRoute<'ProfessionalProfile'>(
  () => Platform.OS === 'web' ? import('../screens/professional/SpecialistProfileScreen') : require('../screens/professional/SpecialistProfileScreen'),
  { displayName: 'ProfessionalProfileRoute', exportName: 'SpecialistProfileScreen' }
);
const ProfessionalAvailabilityRoute = createDeferredLayoutRoute<'ProfessionalAvailability'>(
  () => Platform.OS === 'web' ? import('../screens/professional/ProfessionalAvailabilityScreen') : require('../screens/professional/ProfessionalAvailabilityScreen'),
  {
    displayName: 'ProfessionalAvailabilityRoute',
    exportName: 'ProfessionalAvailabilityScreen',
  }
);
const ClientProfileRoute = createDeferredLayoutRoute<'ClientProfile'>(
  () => Platform.OS === 'web' ? import('../screens/professional/ClientProfileScreen') : require('../screens/professional/ClientProfileScreen'),
  { displayName: 'ClientProfileRoute', exportName: 'ClientProfileScreen' }
);
const AdminPanelRoute = createDeferredLayoutRoute<'AdminPanel'>(
  () => Platform.OS === 'web' ? import('../screens/admin/AdminPanelTabbedScreen') : require('../screens/admin/AdminPanelTabbedScreen'),
  { displayName: 'AdminPanelRoute', exportName: 'AdminPanelTabbedScreen' }
);
const AdminSpecialistDetailRoute = createDeferredLayoutRoute<'AdminSpecialistDetail'>(
  () => Platform.OS === 'web' ? import('../screens/admin/AdminSpecialistDetailScreen') : require('../screens/admin/AdminSpecialistDetailScreen'),
  {
    displayName: 'AdminSpecialistDetailRoute',
    exportName: 'AdminSpecialistDetailScreen',
  }
);
const SpecialistDetailAdminRoute = createDeferredLayoutRoute<'SpecialistDetailAdmin'>(
  () => Platform.OS === 'web' ? import('../screens/admin/SpecialistDetailAdminScreen') : require('../screens/admin/SpecialistDetailAdminScreen'),
  {
    displayName: 'SpecialistDetailAdminRoute',
    exportName: 'SpecialistDetailAdminScreen',
  }
);
const PublicSpecialistProfileRoute = createDeferredRoute<'PublicSpecialistProfile'>(
  () => Platform.OS === 'web' ? import('../screens/specialists/PublicSpecialistProfileScreen') : require('../screens/specialists/PublicSpecialistProfileScreen'),
  {
    displayName: 'PublicSpecialistProfileRoute',
    exportName: 'PublicSpecialistProfileScreen',
  }
);
const PsychologyPageRoute = createDeferredRoute<'PsychologyTopic' | 'PsychologyOnline'>(
  () => Platform.OS === 'web' ? import('../screens/psychology/PsychologyPageScreen') : require('../screens/psychology/PsychologyPageScreen'),
  { displayName: 'PsychologyPageRoute', exportName: 'PsychologyPageScreen' }
);
const PublicSpecialistsRoute = createDeferredRoute<'PublicSpecialists'>(
  () => Platform.OS === 'web' ? import('../screens/specialists/PublicSpecialistsScreen') : require('../screens/specialists/PublicSpecialistsScreen'),
  {
    displayName: 'PublicSpecialistsRoute',
    exportName: 'PublicSpecialistsScreen',
  }
);
const PublicReviewRoute = createDeferredRoute<'PublicReview'>(
  () => Platform.OS === 'web' ? import('../screens/reviews/PublicReviewScreen') : require('../screens/reviews/PublicReviewScreen'),
  {
    displayName: 'PublicReviewRoute',
    exportName: 'PublicReviewScreen',
  }
);

const ClientHomeRoute: React.FC<StackRouteProps<'Home'>> = (props) => {
  const { user } = useAuth();
  const consumedIntentRef = useRef(false);

  useEffect(() => {
    if (consumedIntentRef.current) {
      return undefined;
    }

    consumedIntentRef.current = true;
    let active = true;

    const consumeIntent = async () => {
      const questionnaire = user ? await takeQuestionnaireDestination(user.id) : null;
      if (!active) return;
      if (questionnaire) { props.navigation.navigate('QuestionnaireResults', questionnaire); return; }
      const continuityId = await getPendingContinuityIntent();
      if (!active) return;
      if (continuityId) { props.navigation.navigate('MatchingAdvice', { continuityId }); return; }
      const referralId = await getPendingReferralIntent();
      if (!active) return;
      if (referralId) { props.navigation.navigate('Referrals', { id: referralId }); return; }
      const collaboration = await getPendingCollaborationIntent();
      if (!active) return;
      if (collaboration) { props.navigation.navigate('Collaborations', collaboration); return; }
      const intent = await consumePendingBookingIntent();
      if (!active || !intent) {
        return;
      }

      props.navigation.navigate('Booking', mapPendingIntentToBookingParams(intent));
    };

    void consumeIntent();

    return () => {
      active = false;
    };
  }, [props.navigation]);

  return <HomeRoute {...props} />;
};

interface LegalStatusUnavailableScreenProps {
  loading: boolean;
  message: string;
  onRetry: () => void;
}

function LegalStatusUnavailableScreen({
  loading,
  message,
  onRetry,
}: LegalStatusUnavailableScreenProps) {
  const { theme } = useTheme();

  return (
    <View style={[styles.legalErrorScreen, { backgroundColor: theme.bg }]}>
      <View
        style={[
          styles.legalErrorCard,
          {
            backgroundColor: theme.bgCard,
            borderColor: theme.border,
          },
        ]}
      >
        <Text style={[styles.legalErrorTitle, { color: theme.textPrimary, fontFamily: theme.fontHeading }]}>
          No hemos podido cargar tu área privada
        </Text>
        <Text style={[styles.legalErrorText, { color: theme.textSecondary, fontFamily: theme.fontSans }]}>
          {message}
        </Text>
        <Button
          variant="primary"
          size="medium"
          onPress={onRetry}
          loading={loading}
        >
          Reintentar
        </Button>
      </View>
    </View>
  );
}

const LEGAL_STATUS_RETRY_DELAYS_MS = [400, 1200] as const;

const delay = (milliseconds: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, milliseconds);
  });

const getResponseStatus = (error: unknown): number | undefined => {
  if (typeof error !== 'object' || error === null || !('response' in error)) {
    return undefined;
  }

  const response = (error as { response?: { status?: unknown } }).response;
  return typeof response?.status === 'number' ? response.status : undefined;
};

const shouldRetryLegalStatusError = (error: unknown): boolean => {
  const code = getErrorCode(error);
  if (code === 'NETWORK_ERROR' || code === 'REQUEST_TIMEOUT') {
    return true;
  }

  const status = getResponseStatus(error);
  return typeof status === 'number' && status >= 500;
};

const getLegalStatusErrorMessage = (error: unknown): string => {
  const code = getErrorCode(error);

  if (code === 'NETWORK_ERROR' || code === 'REQUEST_TIMEOUT') {
    return 'No hemos podido conectar con HERA. Si ya aceptaste las condiciones, no tendrás que repetirlo cuando recuperemos la conexión.';
  }

  if (code === 'RATE_LIMIT_EXCEEDED') {
    return 'Hemos recibido demasiadas comprobaciones seguidas. Espera unos segundos y vuelve a intentarlo; tus aceptaciones no se han perdido.';
  }

  return getErrorMessage(
    error,
    'Necesitamos comprobar tu sesión y tus condiciones vigentes antes de abrir el área privada. Si ya las aceptaste, no tendrás que repetirlo.'
  );
};

const fetchLegalStatusWithRetry = async (): Promise<LegalAcceptanceStatus> => {
  let lastError: unknown;

  for (let attempt = 0; attempt <= LEGAL_STATUS_RETRY_DELAYS_MS.length; attempt += 1) {
    try {
      return await getLegalStatus();
    } catch (error: unknown) {
      lastError = error;
      const retryDelay = LEGAL_STATUS_RETRY_DELAYS_MS[attempt];

      if (retryDelay === undefined || !shouldRetryLegalStatusError(error)) {
        throw error;
      }

      await delay(retryDelay);
    }
  }

  throw lastError;
};

export function RootNavigator() {
  const questionnaireDraft = useQuestionnaireDraft();
  const calendarIntent = getCalendarIntent();
  const pendingPinReset = useSyncExternalStore(subscribeClinicalPinReset, hasPendingClinicalPinReset, () => false);
  const {
    isAuthenticated,
    isInitialized,
    legalStatusSnapshot,
    user,
    verificationSubmitted,
  } = useAuth();
  const [legalStatus, setLegalStatus] = useState<LegalAcceptanceStatus | null>(null);
  const privacy = useWorkspacePrivacy(isAuthenticated ? user?.type : undefined);
  const legalRequestGeneration = useRef(0);
  const [legalLoading, setLegalLoading] = useState(false);
  const [legalStatusError, setLegalStatusError] = useState(false);
  const [legalStatusErrorMessage, setLegalStatusErrorMessage] = useState(
    'Necesitamos comprobar tu sesión y tus condiciones vigentes antes de abrir el área privada.'
  );

  const refreshLegalStatus = useCallback(async () => {
    const generation = ++legalRequestGeneration.current;
    if (!isAuthenticated) {
      setLegalStatus(null);
      setLegalStatusError(false);
      setLegalLoading(false);
      return;
    }

    setLegalLoading(true);
    try {
      const nextStatus = await fetchLegalStatusWithRetry();
      if (generation !== legalRequestGeneration.current) return;
      setLegalStatus(nextStatus);
      setLegalStatusError(false);
    } catch (error: unknown) {
      if (generation !== legalRequestGeneration.current) return;
      if (getErrorCode(error) === 'SESSION_EXPIRED') {
        setLegalStatus(null);
        setLegalStatusError(false);
        return;
      }

      setLegalStatus(null);
      setLegalStatusErrorMessage(getLegalStatusErrorMessage(error));
      setLegalStatusError(true);
    } finally {
      if (generation === legalRequestGeneration.current) setLegalLoading(false);
    }
  }, [isAuthenticated, user?.id]);

  useEffect(() => {
    if (!isAuthenticated) return;
    const refresh = () => { void refreshLegalStatus(); };
    const off = subscribeLegalUpdate(refresh);
    const subscription = AppState.addEventListener('change', state => { if (state === 'active') refresh(); });
    if (Platform.OS === 'web') window.addEventListener('focus', refresh);
    return () => { off(); subscription.remove(); if (Platform.OS === 'web') window.removeEventListener('focus', refresh); };
  }, [isAuthenticated, refreshLegalStatus]);

  const handleLegalAccepted = useCallback((nextStatus: LegalAcceptanceStatus) => {
    legalRequestGeneration.current++;
    setLegalLoading(false);
    setLegalStatus(nextStatus);
    setLegalStatusError(false);
  }, []);

  useEffect(() => {
    legalRequestGeneration.current++;
    if (!isInitialized) {
      return;
    }

    // Restored sessions may enter onboarding instead of the requested public page.
    if (Platform.OS === 'web' && isAuthenticated) {
      document.getElementById('pricing-first-paint')?.remove();
    }

    if (isAuthenticated && legalStatusSnapshot) {
      setLegalStatus(legalStatusSnapshot);
      setLegalStatusError(false);
      return;
    }

    void refreshLegalStatus();
  }, [isAuthenticated, isInitialized, legalStatusSnapshot, refreshLegalStatus, user?.id]);

  useEffect(() => {
    if (isAuthenticated && user?.type && user.type !== 'client') {
      void clearPendingBookingIntent();
    }
  }, [isAuthenticated, user?.type]);

  if (!isInitialized || privacy.state === 'pending') {
    return <LoadingScreen />;
  }

  if (privacy.state === 'failed') {
    return <LegalStatusUnavailableScreen loading={false} onRetry={privacy.retry}
      message="No se ha podido proteger la vista de aplicaciones recientes. Vuelve a intentarlo o actualiza HERA." />;
  }

  // Keep the navigator mounted and change group keys to discard the previous flow.
  // Each group lists its entry screen first, including mandatory onboarding steps.
  if (!isAuthenticated) {
    return (
      <Stack.Navigator
        screenOptions={{ headerShown: false }}
      >
        <Stack.Group navigationKey="guest">
          {pendingPinReset ? <Stack.Screen name="ClinicalPinReset" component={ClinicalPinResetRoute} /> : null}
          <Stack.Screen name="Landing" component={PatientLandingRoute} />
          <Stack.Screen name="Questionnaire" component={QuestionnaireRoute} />
          {SESSION_PAYMENTS_VISIBLE && <><Stack.Screen name="SessionPayment" component={SessionPaymentRoute} /><Stack.Screen name="PackagePayment" component={PackagePaymentRoute} /></>}
          <Stack.Screen name="GoogleCalendarIntegration" component={GoogleCalendarIntegrationRoute} />
          <Stack.Screen name="GoogleCalendarSession" component={GoogleCalendarSessionRoute} />
          <Stack.Screen name="ProfessionalSoftware" component={ProfessionalSoftwareRoute} />
          <Stack.Screen name="ProfessionalDirectory" component={ProfessionalDirectoryRoute} />
          <Stack.Screen name="ProfessionalAgenda" component={ProfessionalAgendaRoute} />
          <Stack.Screen name="ProfessionalPatients" component={ProfessionalPatientsRoute} />
          <Stack.Screen name="ProfessionalBillingInfo" component={ProfessionalBillingInfoRoute} />
          {professionalFeatureScreens}
          <Stack.Screen name="ProfessionalShowcase" component={ProfessionalShowcaseRoute} />
          <Stack.Screen name="Pricing" component={PricingRoute} />
          <Stack.Screen name="PsychologyOnline" component={PsychologyPageRoute} />
          <Stack.Screen name="PsychologyTopic" component={PsychologyPageRoute} />
          <Stack.Screen name="PublicSpecialists"
            component={PublicSpecialistsRoute}
            options={{ headerShown: false }}
          />
          <Stack.Screen name="Welcome" component={WelcomeRoute} />
          <Stack.Screen name="Login" component={LoginRoute} />
          <Stack.Screen name="ProfessionalClinicWorkspace" component={ClinicLoginRoute} />
          <Stack.Screen name="Register" component={RegisterRoute} />
          <Stack.Screen
            name="EmailSentVerification"
            component={EmailSentVerificationRoute}
          />
          <Stack.Screen name="EmailVerification" component={EmailVerificationRoute} />
          <Stack.Screen name="ForgotPassword" component={ForgotPasswordRoute} />
          <Stack.Screen
            name="EmailSentPasswordReset"
            component={EmailSentPasswordResetRoute}
          />
          <Stack.Screen name="ResetPassword" component={ResetPasswordRoute} />
          <Stack.Screen
            name="ProfessionalVerification"
            component={ProfessionalVerificationRoute}
          />
          <Stack.Screen
            name="PublicSpecialistProfile"
            component={PublicSpecialistProfileRoute}
            options={{ headerShown: false }}
          />
          <Stack.Screen
            name="PublicReview"
            component={PublicReviewRoute}
            options={{ headerShown: false }}
          />
          <Stack.Screen
            name="Booking"
            component={PublicBookingRoute}
            options={{ headerTitle: 'Reservar sesión', headerShown: false }}
          />
          <Stack.Screen name="MatchingAdvice" component={GuestContinuityRoute} />
          <Stack.Screen
            name="Referrals" component={ReferralsRoute} />
          <Stack.Screen name="Collaborations" component={CollaborationsRoute} />
          <Stack.Screen name="HeraCommissions" component={HeraCommissionsRoute} />
          <Stack.Screen name="ClinicalConsent"
            component={ClinicalConsentRoute}
            options={{ headerShown: false }}
          />
          <Stack.Screen
            name="ClinicConsent"
            component={ClinicConsentRoute}
            options={{ headerShown: false }}
          />
          <Stack.Screen
            name="LegalDocument"
            component={LegalDocumentScreen}
            options={{ headerShown: false }}
          />
          {!pendingPinReset ? <Stack.Screen name="ClinicalPinReset" component={ClinicalPinResetRoute} /> : null}
        </Stack.Group>
      </Stack.Navigator>
    );
  }

  if (legalLoading && !legalStatus) {
    return <LoadingScreen />;
  }

  if (legalStatusError) {
    return (
      <LegalStatusUnavailableScreen
        loading={legalLoading}
        message={legalStatusErrorMessage}
        onRetry={() => void refreshLegalStatus()}
      />
    );
  }

  if (legalStatus?.requiresAcceptance) {
    return (
      <Stack.Navigator
        screenOptions={{ headerShown: false }}
      >
        <Stack.Group navigationKey="legal-acceptance">
          <Stack.Screen
            name="RequiredLegalAcceptance"
          >
            {() => <RequiredLegalAcceptanceScreen
              key={legalStatus.documents.map(doc => `${doc.key}:${doc.version}:${doc.contentHash}`).join('|')}
              documents={legalStatus.documents}
              requiredDocumentKeys={legalStatus.missingDocumentKeys}
              onAccepted={handleLegalAccepted}
            />}
          </Stack.Screen>
          <Stack.Screen name="ProfessionalSoftware" component={ProfessionalSoftwareRoute} />
          <Stack.Screen name="ProfessionalDirectory" component={ProfessionalDirectoryRoute} />
          <Stack.Screen name="ProfessionalAgenda" component={ProfessionalAgendaRoute} />
          <Stack.Screen name="ProfessionalPatients" component={ProfessionalPatientsRoute} />
          <Stack.Screen name="ProfessionalBillingInfo" component={ProfessionalBillingInfoRoute} />
          {professionalFeatureScreens}
          <Stack.Screen name="ProfessionalShowcase" component={ProfessionalShowcaseRoute} />
          <Stack.Screen name="Pricing" component={PricingRoute} />
          <Stack.Screen name="PsychologyOnline" component={PsychologyPageRoute} />
          <Stack.Screen name="PsychologyTopic" component={PsychologyPageRoute} />
          <Stack.Screen name="PublicSpecialists"
            component={PublicSpecialistsRoute}
            options={{ headerShown: false }}
          />
          <Stack.Screen
            name="PublicSpecialistProfile"
            component={PublicSpecialistProfileRoute}
            options={{ headerShown: false }}
          />
          <Stack.Screen
            name="PublicReview"
            component={PublicReviewRoute}
            options={{ headerShown: false }}
          />
          <Stack.Screen
            name="LegalDocument"
            component={GatedLegalDocumentScreen}
            options={{ headerShown: false }}
          />
        </Stack.Group>
      </Stack.Navigator>
    );
  }

  if (user?.type === 'clinic') {
    return (
      <Stack.Navigator
        screenOptions={{ headerShown: false }}
      >
        <Stack.Group navigationKey="clinic">
          {pendingPinReset ? <Stack.Screen name="ClinicalPinReset" component={ClinicalPinResetRoute} /> : null}
          <Stack.Screen
            name="ClinicDashboard"
            component={ClinicDashboardRoute}
            options={{ headerTitle: 'Panel de clínica' }}
          />
          <Stack.Screen name="ProfessionalSoftware" component={ProfessionalSoftwareRoute} />
          <Stack.Screen name="ProfessionalDirectory" component={ProfessionalDirectoryRoute} />
          <Stack.Screen name="ProfessionalAgenda" component={ProfessionalAgendaRoute} />
          <Stack.Screen name="ProfessionalPatients" component={ProfessionalPatientsRoute} />
          <Stack.Screen name="ProfessionalBillingInfo" component={ProfessionalBillingInfoRoute} />
          {professionalFeatureScreens}
          <Stack.Screen name="ProfessionalShowcase" component={ProfessionalShowcaseRoute} />
          <Stack.Screen name="Pricing" component={PricingRoute} />
          <Stack.Screen name="PsychologyOnline" component={PsychologyPageRoute} />
          <Stack.Screen name="PsychologyTopic" component={PsychologyPageRoute} />
          <Stack.Screen name="PublicSpecialists"
            component={PublicSpecialistsRoute}
            options={{ headerShown: false }}
          />
          <Stack.Screen
            name="PublicSpecialistProfile"
            component={PublicSpecialistProfileRoute}
            options={{ headerShown: false }}
          />
          <Stack.Screen
            name="ClinicSettings"
            component={ClinicSettingsRoute}
            options={{ headerTitle: 'Configuración de clínica' }}
          />
          <Stack.Screen
            name="ClinicAdministrators"
            component={ClinicAdministratorsRoute}
            options={{ headerTitle: 'Administradores de clínica' }}
          />
          <Stack.Screen
            name="ClinicTeam"
            component={ClinicTeamRoute}
            options={{ headerTitle: 'Equipo de clínica' }}
          />
          <Stack.Screen
            name="ClinicServices"
            component={ClinicServicesRoute}
            options={{ headerTitle: 'Servicios de clínica' }}
          />
          <Stack.Screen
            name="ClinicPatients"
            component={ClinicPatientsRoute}
            options={{ headerTitle: 'Pacientes de clínica' }}
          />
          <Stack.Screen
            name="ClinicAgenda"
            component={ClinicAgendaRoute}
            options={{ headerTitle: 'Agenda de clínica' }}
          />
          <Stack.Screen
            name="ClinicBilling"
            component={ClinicBillingRoute}
            options={{ headerTitle: 'Facturación de clínica' }}
          />
          <Stack.Screen
            name="ClinicInvoiceCreate"
            component={ClinicInvoiceCreateRoute}
            options={{ headerTitle: 'Nueva factura de clínica' }}
          />
          <Stack.Screen
            name="ClinicPending"
            component={ClinicPendingRoute}
          />
          <Stack.Screen
            name="ClinicConsent"
            component={ClinicConsentRoute}
            options={{ headerShown: false }}
          />
          <Stack.Screen
            name="PublicReview"
            component={PublicReviewRoute}
            options={{ headerShown: false }}
          />
          <Stack.Screen
            name="LegalDocument"
            component={LegalDocumentScreen}
            options={{ headerShown: false }}
          />
          {!pendingPinReset ? <Stack.Screen name="ClinicalPinReset" component={ClinicalPinResetRoute} /> : null}
        </Stack.Group>
      </Stack.Navigator>
    );
  }

  if (user?.type === 'client' && questionnaireDraft.ready) return <QuestionnaireSaveGate />;

  const isProfessional = user?.type === 'professional';

  if ((isProfessional || user?.type === 'client') && user.emailVerified !== true) {
    return (
      <Stack.Navigator
        screenOptions={{ headerShown: false }}
      >
        <Stack.Group navigationKey={`email-verification-${user.id}`}>
          <Stack.Screen
            name="EmailSentVerification"
            component={EmailSentVerificationRoute}
            initialParams={{ email: user.email, userType: isProfessional ? 'PROFESSIONAL' : 'CLIENT' }}
          />
          <Stack.Screen name="EmailVerification" component={EmailVerificationRoute} />
          <Stack.Screen
            name="LegalDocument"
            component={LegalDocumentScreen}
            options={{ headerShown: false }}
          />
        </Stack.Group>
      </Stack.Navigator>
    );
  }

  if (isProfessional && verificationSubmitted === false) {
    return (
      <Stack.Navigator
        screenOptions={{ headerShown: false }}
      >
        <Stack.Group navigationKey="professional-verification">
          <Stack.Screen
            name="ProfessionalVerification"
            component={ProfessionalVerificationRoute}
          />
          <Stack.Screen name="EmailVerification" component={EmailVerificationRoute} />
          <Stack.Screen
            name="PublicSpecialistProfile"
            component={PublicSpecialistProfileRoute}
            options={{ headerShown: false }}
          />
          <Stack.Screen name="ProfessionalSoftware" component={ProfessionalSoftwareRoute} />
          <Stack.Screen name="ProfessionalDirectory" component={ProfessionalDirectoryRoute} />
          <Stack.Screen name="ProfessionalAgenda" component={ProfessionalAgendaRoute} />
          <Stack.Screen name="ProfessionalPatients" component={ProfessionalPatientsRoute} />
          <Stack.Screen name="ProfessionalBillingInfo" component={ProfessionalBillingInfoRoute} />
          {professionalFeatureScreens}
          <Stack.Screen name="ProfessionalShowcase" component={ProfessionalShowcaseRoute} />
          <Stack.Screen name="Pricing" component={PricingRoute} />
          <Stack.Screen name="PsychologyOnline" component={PsychologyPageRoute} />
          <Stack.Screen name="PsychologyTopic" component={PsychologyPageRoute} />
          <Stack.Screen name="PublicSpecialists"
            component={PublicSpecialistsRoute}
            options={{ headerShown: false }}
          />
          <Stack.Screen
            name="PublicReview"
            component={PublicReviewRoute}
            options={{ headerShown: false }}
          />
          <Stack.Screen
            name="Referrals" component={ReferralsRoute} />
          <Stack.Screen name="Collaborations" component={CollaborationsRoute} />
          <Stack.Screen name="HeraCommissions" component={HeraCommissionsRoute} />
          <Stack.Screen name="ClinicalConsent"
            component={ClinicalConsentRoute}
            options={{ headerShown: false }}
          />
          <Stack.Screen
            name="ClinicConsent"
            component={ClinicConsentRoute}
            options={{ headerShown: false }}
          />
          <Stack.Screen
            name="LegalDocument"
            component={LegalDocumentScreen}
            options={{ headerShown: false }}
          />
        </Stack.Group>
      </Stack.Navigator>
    );
  }

  if (isProfessional) {
    const { AssistantSessionProvider } = require('../components/professional/AssistantSession') as typeof import('../components/professional/AssistantSession');
    const { ProfessionalWorkspaceProvider } = require('../contexts/ProfessionalWorkspaceContext') as typeof import('../contexts/ProfessionalWorkspaceContext');
    const { ProfessionalClinicWorkspaceProvider } = require('../contexts/ProfessionalClinicWorkspaceContext') as typeof import('../contexts/ProfessionalClinicWorkspaceContext');

    return (
      <Stack.Navigator
        layout={({ children, state }) => (
          <ProfessionalWorkspaceProvider key={user?.id} currentRoute={state.routes[state.index].name}
            legalNotices={{
              items: legalStatus?.notices ?? [],
              onDismissed: id => setLegalStatus(current => current ? { ...current, notices: current.notices?.filter(notice => notice.id !== id) } : current),
            }}>
            <AssistantSessionProvider>
              <ProfessionalClinicWorkspaceProvider>
                {children}
              </ProfessionalClinicWorkspaceProvider>
            </AssistantSessionProvider>
          </ProfessionalWorkspaceProvider>
        )}
        screenOptions={{
          headerShown: false,
        }}
      >
        <Stack.Group navigationKey="professional">
          {calendarIntent?.kind === 'connect' ? <Stack.Screen name="GoogleCalendarIntegration" component={GoogleCalendarIntegrationRoute} initialParams={{ attempt: calendarIntent.attempt }} /> : null}
          {calendarIntent?.kind === 'session' ? <Stack.Screen name="GoogleCalendarSession" component={GoogleCalendarSessionRoute} initialParams={{ sessionId: calendarIntent.sessionId }} /> : null}
          {pendingPinReset ? <Stack.Screen name="ClinicalPinReset" component={ClinicalPinResetRoute} /> : null}
          <Stack.Screen
            name="ProfessionalHome"
            component={ProfessionalHomeRoute}
            options={{ headerTitle: 'Panel Profesional' }}
          />
          {calendarIntent?.kind !== 'connect' ? <Stack.Screen name="GoogleCalendarIntegration" component={GoogleCalendarIntegrationRoute} /> : null}
          {calendarIntent?.kind !== 'session' ? <Stack.Screen name="GoogleCalendarSession" component={GoogleCalendarSessionRoute} /> : null}
          <Stack.Screen name="ProfessionalSoftware" component={ProfessionalSoftwareRoute} />
          <Stack.Screen name="ProfessionalDirectory" component={ProfessionalDirectoryRoute} />
          <Stack.Screen name="ProfessionalAgenda" component={ProfessionalAgendaRoute} />
          <Stack.Screen name="ProfessionalPatients" component={ProfessionalPatientsRoute} />
          <Stack.Screen name="ProfessionalBillingInfo" component={ProfessionalBillingInfoRoute} />
          {professionalFeatureScreens}
          <Stack.Screen name="ProfessionalShowcase" component={ProfessionalShowcaseRoute} />
          <Stack.Screen name="Pricing" component={PricingRoute} />
          <Stack.Screen name="PsychologyOnline" component={PsychologyPageRoute} />
          <Stack.Screen name="PsychologyTopic" component={PsychologyPageRoute} />
          <Stack.Screen name="PublicSpecialists"
            component={PublicSpecialistsRoute}
            options={{ headerShown: false }}
          />
          <Stack.Screen
            name="ProfessionalDashboard"
            component={ProfessionalDashboardRoute}
            options={{ headerTitle: 'Estadísticas' }}
          />
          <Stack.Screen
            name="ProfessionalClients"
            component={ProfessionalClientsRoute}
            options={{ headerTitle: 'Mis Clientes' }}
          />
          <Stack.Screen
            name="ProfessionalClinicWorkspace"
            component={ProfessionalClinicWorkspaceRoute}
            options={{ headerShown: false }}
          />
          <Stack.Screen
            name="ProfessionalClinicPatientDetail"
            component={ProfessionalClinicPatientDetailRoute}
            options={{
              headerTitle: 'Paciente de clínica',
              headerShown: false,
            }}
          />
          <Stack.Screen
            name="ProfessionalSessions"
            component={ProfessionalSessionsRoute}
            options={{ headerTitle: 'Agenda' }}
          />
          <Stack.Screen name="ProfessionalTariffs" component={ProfessionalTariffsRoute} options={{ headerTitle: 'Servicios y bonos' }} />
          {RESOURCES_VISIBLE && <Stack.Screen name="ResourceLibrary" component={ResourceLibraryRoute} options={{ headerTitle: 'Plantillas y recursos' }} />}
          <Stack.Screen name="ProfessionalSubscription" component={ProfessionalSubscriptionRoute} options={{ headerTitle: 'Mi suscripción' }} />
          <Stack.Screen name="AdminSubscriptions" component={AdminSubscriptionsRoute} options={{ headerTitle: 'Suscripciones' }} />
          {SESSION_PAYMENTS_VISIBLE && <><Stack.Screen name="SessionPayment" component={SessionPaymentRoute} /><Stack.Screen name="PackagePayment" component={PackagePaymentRoute} /></>}
          {SESSION_PAYMENTS_VISIBLE && <Stack.Screen name="ProfessionalPayments" component={ProfessionalPaymentsRoute} />}
          <Stack.Screen
            name="ProfessionalBilling"
            component={ProfessionalBillingRoute}
            options={{ headerTitle: 'Facturación' }}
          />
          <Stack.Screen
            name="CreateInvoice"
            component={CreateInvoiceRoute}
            options={{ headerTitle: 'Nueva Factura' }}
          />
          <Stack.Screen
            name="ProfessionalProfile"
            component={ProfessionalProfileRoute}
            options={{ headerTitle: 'Mi Perfil Profesional' }}
          />
          <Stack.Screen
            name="ProfessionalAvailability"
            component={ProfessionalAvailabilityRoute}
            options={{
              headerTitle: 'Mi Disponibilidad',
              headerShown: false,
            }}
          />
          <Stack.Screen name="ProfessionalUpdates" component={ProfessionalUpdatesRoute} />
          <Stack.Screen
            name="ProfessionalHelp"
            component={ProfessionalHelpRoute}
            options={{ headerTitle: 'Ayuda y comentarios' }}
          />
          <Stack.Screen
            name="ClientProfile"
            component={ClientProfileRoute}
            options={{
              headerTitle: 'Perfil del Cliente',
              headerShown: false,
            }}
          />
          <Stack.Screen
            name="ClinicDashboard"
            component={ClinicDashboardRoute}
            options={{ headerTitle: 'Panel de clínica' }}
          />
          <Stack.Screen
            name="ClinicSettings"
            component={ClinicSettingsRoute}
            options={{ headerTitle: 'Configuración de clínica' }}
          />
          <Stack.Screen
            name="ClinicAdministrators"
            component={ClinicAdministratorsRoute}
            options={{ headerTitle: 'Administradores de clínica' }}
          />
          <Stack.Screen
            name="ClinicTeam"
            component={ClinicTeamRoute}
            options={{ headerTitle: 'Equipo de clínica' }}
          />
          <Stack.Screen
            name="ClinicServices"
            component={ClinicServicesRoute}
            options={{ headerTitle: 'Servicios de clínica' }}
          />
          <Stack.Screen
            name="ClinicPatients"
            component={ClinicPatientsRoute}
            options={{ headerTitle: 'Pacientes de clínica' }}
          />
          <Stack.Screen
            name="ClinicAgenda"
            component={ClinicAgendaRoute}
            options={{ headerTitle: 'Agenda de clínica' }}
          />
          <Stack.Screen
            name="ClinicBilling"
            component={ClinicBillingRoute}
            options={{ headerTitle: 'Facturación de clínica' }}
          />
          <Stack.Screen
            name="ClinicInvoiceCreate"
            component={ClinicInvoiceCreateRoute}
            options={{ headerTitle: 'Nueva factura de clínica' }}
          />
          <Stack.Screen name="AdminMatchingAdvice" component={AdminMatchingAdviceRoute} />
          <Stack.Screen
            name="AdminPanel"
            component={AdminPanelRoute}
            options={{ headerTitle: 'Panel de administrador' }}
          />
          <Stack.Screen
            name="AdminSpecialistDetail"
            component={AdminSpecialistDetailRoute}
            options={{ headerTitle: 'Detalle del Especialista', headerShown: false }}
          />
          <Stack.Screen
            name="SpecialistDetailAdmin"
            component={SpecialistDetailAdminRoute}
            options={{ headerTitle: 'Detalle del Especialista', headerShown: false }}
          />
          <Stack.Screen
            name="EmailSentVerification"
            component={EmailSentVerificationRoute}
            options={{ headerShown: false }}
          />
          <Stack.Screen
            name="EmailVerification"
            component={EmailVerificationRoute}
            options={{ headerShown: false }}
          />
          <Stack.Screen
            name="ResetPassword"
            component={ResetPasswordRoute}
            options={{ headerShown: false }}
          />
          <Stack.Screen
            name="SpecialistDetail"
            component={SpecialistDetailRoute}
            options={{ headerTitle: 'Perfil del Especialista', headerShown: false }}
          />
          <Stack.Screen
            name="PublicSpecialistProfile"
            component={PublicSpecialistProfileRoute}
            options={{ headerShown: false }}
          />
          <Stack.Screen
            name="PublicReview"
            component={PublicReviewRoute}
            options={{ headerShown: false }}
          />
          <Stack.Screen
            name="Referrals" component={ReferralsRoute} />
          <Stack.Screen name="Collaborations" component={CollaborationsRoute} />
          <Stack.Screen name="HeraCommissions" component={HeraCommissionsRoute} />
          <Stack.Screen name="ClinicalConsent"
            component={ClinicalConsentRoute}
            options={{ headerShown: false }}
          />
          <Stack.Screen
            name="ClinicConsent"
            component={ClinicConsentRoute}
            options={{ headerShown: false }}
          />
          <Stack.Screen
            name="LegalDocument"
            component={ProfessionalLegalDocumentRoute}
            options={{ headerShown: false }}
          />
          {!pendingPinReset ? <Stack.Screen name="ClinicalPinReset" component={ClinicalPinResetRoute} /> : null}
        </Stack.Group>
      </Stack.Navigator>
    );
  }

  return (
    <Stack.Navigator
      screenOptions={{
        headerShown: false,
      }}
    >
      <Stack.Group navigationKey="client">
        {pendingPinReset ? <Stack.Screen name="ClinicalPinReset" component={ClinicalPinResetRoute} /> : null}
        <Stack.Screen
          name="Home"
          component={ClientHomeRoute}
          options={{ headerTitle: 'HERA' }}
        />
        <Stack.Screen
          name="Specialists"
          component={SpecialistsRoute}
          options={{ headerTitle: 'Especialistas' }}
        />
        <Stack.Screen name="SpecialistsDirectory" component={SpecialistsDirectoryRoute} options={{ headerTitle: 'Especialistas' }} />
        <Stack.Screen
          name="SpecialistDetail"
          component={SpecialistDetailRoute}
          options={{
            headerTitle: 'Perfil del Especialista',
            headerShown: false,
          }}
        />
        <Stack.Screen
          name="Booking"
          component={BookingRoute}
          options={{
            headerTitle: 'Reservar Sesión',
            headerShown: false,
          }}
        />
        {SESSION_PAYMENTS_VISIBLE && <><Stack.Screen name="SessionPayment" component={SessionPaymentRoute} /><Stack.Screen name="PackagePayment" component={PackagePaymentRoute} /></>}
        <Stack.Screen
          name="Sessions"
          component={SessionsRoute}
          options={{ headerTitle: 'Mis Sesiones' }}
        />
        <Stack.Screen
          name="OnDutyPsychologist"
          component={OnDutyPsychologistRoute}
          options={{ headerTitle: 'Psicólogo de Guardia' }}
        />
        <Stack.Screen
          name="Profile"
          component={ProfileRoute}
          options={{ headerTitle: 'Mi Perfil' }}
        />
        <Stack.Screen
          name="ProfileCompletion"
          component={ProfileCompletionRoute}
          options={{
            presentation: 'modal',
            headerShown: false,
          }}
        />
        <Stack.Screen
          name="Questionnaire"
          component={QuestionnaireRoute}
          options={{
            headerShown: false,
          }}
        />
        <Stack.Screen
          name="QuestionnaireResults"
          component={QuestionnaireResultsRoute}
          options={{ headerTitle: 'Tus Resultados' }}
        />
        <Stack.Screen name="MatchingAdvice" component={MatchingAdviceRoute} />
        <Stack.Screen name="AdminMatchingAdvice" component={AdminMatchingAdviceRoute} />
        <Stack.Screen name="AdminSubscriptions" component={AdminSubscriptionsRoute} options={{ headerTitle: 'Suscripciones' }} />
        <Stack.Screen
          name="AdminPanel"
          component={AdminPanelRoute}
          options={{ headerTitle: 'Panel de administrador' }}
        />
        <Stack.Screen
          name="AdminSpecialistDetail"
          component={AdminSpecialistDetailRoute}
          options={{ headerTitle: 'Detalle del Especialista', headerShown: false }}
        />
        <Stack.Screen
          name="SpecialistDetailAdmin"
          component={SpecialistDetailAdminRoute}
          options={{ headerTitle: 'Detalle del Especialista', headerShown: false }}
        />
        <Stack.Screen
          name="EmailSentVerification"
          component={EmailSentVerificationRoute}
          options={{ headerShown: false }}
        />
        <Stack.Screen
          name="EmailVerification"
          component={EmailVerificationRoute}
          options={{ headerShown: false }}
        />
        <Stack.Screen
          name="ResetPassword"
          component={ResetPasswordRoute}
          options={{ headerShown: false }}
        />
        <Stack.Screen
          name="PublicSpecialistProfile"
          component={PublicSpecialistProfileRoute}
          options={{ headerShown: false }}
        />
        <Stack.Screen name="ProfessionalSoftware" component={ProfessionalSoftwareRoute} />
        <Stack.Screen name="ProfessionalDirectory" component={ProfessionalDirectoryRoute} />
          <Stack.Screen name="ProfessionalAgenda" component={ProfessionalAgendaRoute} />
          <Stack.Screen name="ProfessionalPatients" component={ProfessionalPatientsRoute} />
          <Stack.Screen name="ProfessionalBillingInfo" component={ProfessionalBillingInfoRoute} />
          {professionalFeatureScreens}
          <Stack.Screen name="ProfessionalShowcase" component={ProfessionalShowcaseRoute} />
          <Stack.Screen name="Pricing" component={PricingRoute} />
        <Stack.Screen name="PsychologyOnline" component={PsychologyPageRoute} />
        <Stack.Screen name="PsychologyTopic" component={PsychologyPageRoute} />
        <Stack.Screen name="PublicSpecialists"
          component={PublicSpecialistsRoute}
          options={{ headerShown: false }}
        />
        <Stack.Screen
          name="PublicReview"
          component={PublicReviewRoute}
          options={{ headerShown: false }}
        />
        <Stack.Screen
          name="Referrals" component={ReferralsRoute} />
          <Stack.Screen name="Collaborations" component={CollaborationsRoute} />
          <Stack.Screen name="HeraCommissions" component={HeraCommissionsRoute} />
          <Stack.Screen name="ClinicalConsent"
          component={ClinicalConsentRoute}
          options={{ headerShown: false }}
        />
        <Stack.Screen
          name="ClinicConsent"
          component={ClinicConsentRoute}
          options={{ headerShown: false }}
        />
        <Stack.Screen
          name="LegalDocument"
          component={LegalDocumentScreen}
          options={{ headerShown: false }}
        />
        {!pendingPinReset ? <Stack.Screen name="ClinicalPinReset" component={ClinicalPinResetRoute} /> : null}
      </Stack.Group>
    </Stack.Navigator>
  );
}

const styles = StyleSheet.create({
  legalErrorScreen: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  legalErrorCard: {
    width: '100%',
    maxWidth: 520,
    borderWidth: 1,
    borderRadius: 8,
    padding: 24,
    gap: 16,
  },
  legalErrorTitle: {
    fontSize: 28,
    lineHeight: 34,
  },
  legalErrorText: {
    fontSize: 15,
    lineHeight: 23,
  },
});
