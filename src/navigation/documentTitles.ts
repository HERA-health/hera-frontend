import type { LegalDocumentKey } from '../constants/legal';
import type { RootStackParamList } from '../constants/types';
import { professionalPages } from '../seo/professionalContent';

const BRAND_NAME = 'Hera';

const ROUTE_TITLES: Record<keyof RootStackParamList, string> = {
  MatchingAdvice: 'Orientación',
  AdminMatchingAdvice: 'Solicitudes de orientación',
  Referrals: 'Derivaciones',
  Collaborations: 'Colaboradores',
  HeraCommissions: 'Comisiones HERA',
  Landing: 'Psicólogos online y gestión de consultas',
  ClinicalPinReset: 'Restablecer PIN clínico',
  PsychologyOnline: 'Psicólogos online',
  PsychologyTopic: 'Apoyo psicológico',
  ProfessionalSoftware: 'Software para psicólogos',
  ProfessionalDirectory: 'Tu perfil en el directorio',
  ProfessionalAgenda: 'Agenda para psicólogos',
  ProfessionalPatients: 'Gestión de pacientes e historia clínica',
  ProfessionalBillingInfo: 'Facturación para psicólogos',
  ProfessionalFeatures: 'Todas las funcionalidades',
  ProfessionalReviews: 'Reseñas',
  ProfessionalAssistantInfo: 'Asistente HERA',
  ProfessionalReferralsInfo: 'Derivaciones y colaboraciones',
  ProfessionalShowcase: 'HERA por dentro',
  Pricing: 'Planes y precios para psicólogos',
  Welcome: 'Bienvenida',
  Login: 'Iniciar sesión',
  Register: 'Crear cuenta',
  EmailSentVerification: 'Revisa tu correo',
  EmailVerification: 'Verificación de email',
  ClinicalConsent: 'Autorización del expediente clínico',
  ClinicConsent: 'Autorización para la gestión en la clínica',
  PublicReview: 'Reseña HERA',
  LegalDocument: 'Documento legal',
  RequiredLegalAcceptance: 'Actualización legal',
  ClinicPending: 'Área de clínica',
  ClinicDashboard: 'Panel de clínica',
  ClinicSettings: 'Configuración de clínica',
  ClinicAdministrators: 'Administradores de clínica',
  ClinicTeam: 'Equipo de clínica',
  ClinicServices: 'Servicios de clínica',
  ClinicPatients: 'Pacientes de clínica',
  ClinicAgenda: 'Agenda de clínica',
  ClinicBilling: 'Facturación de clínica',
  ClinicInvoiceCreate: 'Nueva factura de clínica',
  ForgotPassword: 'Recuperar contraseña',
  EmailSentPasswordReset: 'Revisa tu correo',
  ResetPassword: 'Nueva contraseña',
  ProfessionalVerification: 'Verificación profesional',
  MainStack: 'Área privada',
  Home: 'Inicio',
  Specialists: 'Especialistas',
  SpecialistsDirectory: 'Directorio de especialistas',
  PublicSpecialists: 'Psicólogos y profesionales de salud mental',
  Sessions: 'Mis sesiones',
  OnDutyPsychologist: 'Psicólogo de guardia',
  Profile: 'Mi perfil',
  ProfileCompletion: 'Completar perfil',
  SpecialistDetail: 'Perfil del especialista',
  Booking: 'Reservar sesión',
  Questionnaire: 'Cuestionario inicial',
  QuestionnaireResults: 'Resultados del cuestionario',
  ProfessionalHome: 'Inicio',
  ProfessionalUpdates: 'Novedades',
  ProfessionalHelp: 'Ayuda y comentarios',
  ProfessionalDashboard: 'Estadísticas',
  ResourceLibrary: 'Plantillas y recursos',
  ProfessionalSubscription: 'Mi suscripción',
  AdminSubscriptions: 'Gestión de suscripciones',
  ProfessionalClients: 'Mis pacientes',
  ProfessionalClinicPatientDetail: 'Paciente de clínica',
  ProfessionalClinicWorkspace: 'Mi clínica',
  ProfessionalSessions: 'Agenda',
  ProfessionalProfile: 'Perfil profesional',
  GoogleCalendarIntegration: 'Google Calendar',
  GoogleCalendarSession: 'Cita HERA',
  ProfessionalPayments: 'Cobros',
  SessionPayment: 'Pago de reserva',
  PackagePayment: 'Pago de bono',
  ProfessionalBilling: 'Facturación',
  ProfessionalTariffs: 'Servicios y bonos',
  CreateInvoice: 'Nueva factura',
  ProfessionalAvailability: 'Disponibilidad',
  ClientProfile: 'Ficha de paciente',
  AdminPanel: 'Panel de administración',
  AdminSpecialistDetail: 'Revisión de especialista',
  SpecialistDetailAdmin: 'Detalle del especialista',
  PublicSpecialistProfile: 'Perfil público',
};

const LEGAL_DOCUMENT_TITLES: Record<LegalDocumentKey, string> = {
  TERMS_OF_SERVICE: 'Términos y condiciones',
  PRIVACY_POLICY: 'Política de privacidad',
  PROFESSIONAL_DATA_PROCESSING_TERMS: 'Condiciones profesionales',
  CLINICAL_MODULE_TERMS: 'Módulo clínico',
  CLINICAL_PATIENT_CONSENT: 'Autorización del expediente clínico',
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function getLegalDocumentTitle(params: unknown): string | null {
  if (!isRecord(params) || typeof params.documentKey !== 'string') {
    return null;
  }

  return LEGAL_DOCUMENT_TITLES[params.documentKey as LegalDocumentKey] ?? null;
}

function getRouteTitle(routeName: string | undefined, params: unknown): string {
  if (routeName === 'ProfileSections' || routeName === 'ProfileSection') return ROUTE_TITLES.ProfessionalProfile;
  if (routeName === 'LegalDocument') {
    return getLegalDocumentTitle(params) ?? ROUTE_TITLES.LegalDocument;
  }

  if (routeName && routeName in ROUTE_TITLES) {
    return ROUTE_TITLES[routeName as keyof RootStackParamList];
  }

  return 'Área privada';
}

export function getDocumentTitleForRoute(
  routeName: string | undefined,
  params?: unknown
): string {
  const publicTitles: Record<string, string> = {
    ProfessionalSoftware: professionalPages.software.title,
    ProfessionalDirectory: professionalPages.directory.title,
    ProfessionalAgenda: professionalPages.agenda.title,
    ProfessionalPatients: professionalPages.patients.title,
    ProfessionalBillingInfo: professionalPages.billing.title,
    ProfessionalFeatures: professionalPages.features.title,
    ProfessionalReviews: professionalPages.reviews.title,
    ProfessionalAssistantInfo: professionalPages.assistant.title,
    ProfessionalReferralsInfo: professionalPages.network.title,
    ProfessionalShowcase: 'HERA por dentro · Demo del software para psicólogos',
    Pricing: 'Planes y precios para psicólogos · HERA',
  };
  if (routeName && publicTitles[routeName]) return publicTitles[routeName];
  const routeTitle = getRouteTitle(routeName, params);
  return `${BRAND_NAME} | ${routeTitle}`;
}
