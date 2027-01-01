import type { ReligionPublication, PerspectiveOperation } from './profileDiscoveryService';
import { invalidateSpecialistsCache } from './specialistsService';
import { durableCommandKey } from './heraCommissionService';
import { api } from './api';
import { getErrorCode, getErrorMessage, hasResponseData, isNetworkError } from '../constants/errors';
import type { Specialist } from '../constants/types';
import type { ProfessionalType } from '../constants/professionalTypes';
import { Platform } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import { buildImageFormData, buildMultipartFormData, type UploadAsset } from '../utils/multipartUpload';
import { cachedGet, clearRequestCache } from './requestCache';
import { notifyProfessionalHomeChanged } from './dashboardService';
import { z } from 'zod';

export type ClientSource = 'REGISTERED' | 'MANAGED';
export type ClientProvenanceFilter = 'ALL' | 'DIRECTORY' | 'OWN' | 'REFERRED' | 'UNDETERMINED';
export type ClientLifecycleFilter = 'ACTIVE' | 'ARCHIVED' | 'ALL';
export type ClinicalConsentStatus = 'PENDING' | 'GRANTED' | 'REVOKED';
export type ClinicalConsentMethod = 'DIGITAL_SIGNATURE' | 'SPECIALIST_ATTESTATION' | 'EMAIL_LINK_OTP';
export type QuestionnaireAvailability = 'NOT_STARTED' | 'AVAILABLE' | 'REQUIRES_REFRESH';
export type SessionType = 'VIDEO_CALL' | 'PHONE_CALL' | 'IN_PERSON';
export type ProfessionalSessionOrigin = 'PRIVATE' | 'CLINIC';
export type AgendaProvenance = 'DIRECTORY' | 'OWN' | 'REFERRAL' | 'COLLABORATION' | 'UNDETERMINED';
const BUFFER_CONFLICT_REQUIRES_OVERRIDE = 'BUFFER_CONFLICT_REQUIRES_OVERRIDE';

export interface ManagedSessionBufferConflictError extends Error {
  code: typeof BUFFER_CONFLICT_REQUIRES_OVERRIDE;
  bufferMinutes: number;
}

export interface QuestionnaireSummary {
  concerns: string[];
  therapeuticApproach: string | null;
  sessionStyle: string | null;
  preferredModality: string | null;
  preferredAvailability: string | null;
  budgetRange: string | null;
  frequency: string | null;
}

export interface ProfessionalProfile {
  id: string;
  publicSlug?: string | null;
  userId: string;
  specialization: string;
  bio: string;
  experience: number;
  rating: number;
  sessionsCount: number;
  matchingProfile: Specialist['matchingProfile'];
  user: {
    id: string;
    email: string;
    name: string;
    userType: string;
  };
}

export interface SpecialistCertificate {
  id: string;
  name: string;
  issuer: string;
  validUntil: string | null;
  hasDocument?: boolean;
  documentUploadedAt?: string | null;
  mimeType?: string | null;
  documentSizeBytes?: number | null;
  publicVisible?: boolean;
  educationId?: string | null;
}

export interface Session {
  paymentBooking?: { id: string; status: string; totalCents: number; paidAt: string | null; acceptanceDeadline: string | null } | null;
  packageUses?: Array<{ patientPackageId: string; ordinal: number; status: string; patientPackage: { invoice: { id: string; invoiceNumber: string } | null } }>;
  id: string;
  clientId: string;
  specialistId: string;
  date: string;
  duration: number;
  bookedPrice?: number | null;
  bookedCurrency?: string | null;
  privateOptionId?: string | null;
  bookedPrivateServiceName?: string | null;
  bookedTariffId?: string | null;
  bookedTariffName?: string | null;
  bookedDuration?: number | null;
  status: string;
  type: SessionType | string;
  meetingLink?: string | null;
  meetingStatus?: 'NONE' | 'REQUIRES_GOOGLE' | 'PENDING' | 'READY' | 'ERROR' | 'INACTIVE';
  createdAt?: string;
  updatedAt?: string;
  client?: {
    id: string;
    userId: string | null;
    source?: ClientSource;
    firstName?: string | null;
    lastName?: string | null;
    email?: string | null;
    phone?: string | null;
    primaryEmail?: string | null;
    primaryPhone?: string | null;
    displayName?: string;
    user: {
      name: string;
      email: string;
      avatar?: string | null;
    } | null;
  };
  invoice?: {
    id: string;
    invoiceNumber: string | null;
    issuedAt?: string | null;
    status: string;
    total?: number;
  } | null;
  origin?: ProfessionalSessionOrigin;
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

export interface ProfessionalSessionDetail extends Session {
  privateReferralAvailable?: boolean;
  networkShare?: { agreementId: string; version: number; invoicedByOrigin?: boolean; totalHidden?: boolean; paymentManagedByOrigin?: boolean; percentBps?: number; fixedFeeCents?: number | null; originCents?: number; recipientCents: number | null; settledCents?: number } | null;
  billingReadiness?: BillingReadiness | null;
  invoiceCompletionIssue?: string | null;
  sessionPhone?: string | null;
  fiscalSnapshot?: { baseCents: number; taxCents: number; vatBasisPoints: number } | null;
  bookedServiceName: string | null;
  price: {
    amount: number | null;
    currency: string;
    tariffName: string | null;
  };
  professional: {
    id: string | null;
    displayName: string;
    professionalTitle: string | null;
  };
  clinicalTarget: {
    clientId: string;
    sessionId: string;
  } | null;
}

export interface Client {
  referenceProfessional?: string | null; formalizedAt?: string | null; referralStatus?: string | null;
  activity?: 'ACTIVE' | 'INACTIVE' | 'NO_SESSIONS';
  sessionCount?: number;
  nextSessionDate?: string | null;
  lastValidSessionAt?: string | null;
  billingReadiness?: BillingReadiness;
  heraOrigin?: { origin: string; status?: string };
  accountLinkStatus?: string | null;
  id: string;
  userId: string | null;
  source: ClientSource;
  firstName?: string | null;
  lastName?: string | null;
  email?: string | null;
  phone?: string | null;
  primaryEmail?: string | null;
  primaryPhone?: string | null;
  displayName?: string;
  initials?: string;
  completedQuestionnaire?: boolean;
  questionnaireAvailability?: QuestionnaireAvailability;
  questionnaireAnswers?: unknown;
  consentOnFile?: boolean;
  treatmentConsentStatus?: 'PENDING' | 'GRANTED' | 'REVOKED';
  consentDate?: string | null;
  consentVersion?: string | null;
  archivedAt?: string | null;
  createdAt?: string;
  updatedAt?: string;
  homeCity?: string | null;
  homeCountry?: string | null;
  billingDataComplete?: boolean;
  billingFullName?: string | null;
  billingTaxId?: string | null;
  billingAddress?: string | null;
  billingPostalCode?: string | null;
  billingCity?: string | null;
  billingCountry?: string | null;
  user: {
    id: string | null;
    email: string;
    name: string;
    userType: string;
    phone?: string;
    avatar?: string | null;
    birthDate?: string;
    gender?: string;
    occupation?: string;
  };
  sessions?: Session[];
}

const normalizeClient = (client: Client): Client => client;

export interface CreateManagedClientInput {
  firstName: string;
  lastName: string;
  email?: string;
  phone?: string;
  billingFullName?: string;
  billingTaxId?: string;
  billingAddress?: string;
  billingPostalCode?: string;
  billingCity?: string;
  billingCountry?: string;
  consentOnFile?: boolean;
  consentVersion?: string;
}

export interface UpdateManagedClientInput {
  firstName?: string;
  lastName?: string;
  email?: string;
  phone?: string;
  billingFullName?: string;
  billingTaxId?: string;
  billingAddress?: string;
  billingPostalCode?: string;
  billingCity?: string;
  billingCountry?: string;
  archived?: boolean;
}

export interface UpdateClientBillingInput {
  firstName?: string;
  lastName?: string;
  billingFullName: string;
  billingTaxId: string;
  billingAddress: string;
  billingPostalCode: string;
  billingCity: string;
  billingCountry: string;
}

export interface CreateManagedClientSessionInput {
  replacesEventId?:string;
  patientPackageId?: string | null; optionId?: string; quoteReference?: string; sessionPhone?: string; commandKey?: string;
  clientId: string;
  date: string;
  duration: number;
  type: SessionType;
  overrideBuffer?: boolean;
}

export interface UpdateManagedSessionScheduleInput {
  patientPackageId?: string | null; optionId?: string; quoteReference?: string; sessionPhone?: string;
  date: string;
  duration: number;
  type: SessionType;
  overrideBuffer?: boolean;
}

export type ManagedSessionSlotStatus = 'AVAILABLE' | 'OCCUPIED' | 'BUFFER_CONFLICT' | 'PAST';

export interface ManagedSessionSlotOption {
  startTime: string;
  endTime: string;
  status: ManagedSessionSlotStatus;
  selectable: boolean;
}

export interface ManagedSessionSlotOptionsResult {
  date: string;
  duration: number;
  bufferMinutes: number;
  slots: ManagedSessionSlotOption[];
}

interface GetManagedSessionSlotOptionsInput {
  date: string;
  duration: number;
  sessionId?: string;
}

export interface GetProfessionalSessionsOptions {
  origin?: ProfessionalSessionOrigin;
  clinicId?: string;
  clientId?: string;
}

const professionalAgendaItemSchema = z.object({
  provenance: z.enum(['DIRECTORY', 'OWN', 'REFERRAL', 'COLLABORATION', 'UNDETERMINED']).optional(),
  relationshipContext: z.array(z.enum(['REFERRAL', 'COLLABORATION'])).optional(),
  paymentBooking: z.object({ id: z.string(), status: z.string(), totalCents: z.number().int(), paidAt: z.iso.datetime().nullable(), acceptanceDeadline: z.iso.datetime().nullable() }).nullable().optional(),
  id: z.string(),
  client: z.object({
    id: z.string(),
    displayName: z.string().min(1),
    avatar: z.string().nullable(),
  }).strict(),
  privateOptionId: z.string().nullable().optional(),
  bookedPrivateServiceName: z.string().nullable().optional(),
  startsAt: z.iso.datetime(),
  meetingStatus: z.enum(['NONE', 'REQUIRES_GOOGLE', 'PENDING', 'READY', 'ERROR', 'INACTIVE']).optional(),
  durationMinutes: z.number().int().positive(),
  status: z.enum(['PENDING', 'CONFIRMED', 'COMPLETED', 'CANCELLED']),
  type: z.enum(['VIDEO_CALL', 'PHONE_CALL', 'IN_PERSON']),
  hasInvoice: z.boolean(),
  origin: z.enum(['PRIVATE', 'CLINIC']),
  clinicContext: z.object({
    clinicId: z.string(),
    clinicName: z.string(),
    clinicSpecialistId: z.string().nullable(),
    displayName: z.string().nullable(),
    professionalTitle: z.string().nullable(),
  }).strict().nullable(),
  actions: z.object({
    canConfirm: z.boolean(),
    canCancel: z.boolean(),
    canComplete: z.boolean(),
    canModifySchedule: z.boolean(),
    canJoinVideo: z.boolean(),
    canOpenClinicalNotes: z.boolean(),
  }).strict(),
}).strict();

const professionalAgendaResponseSchema = z.object({
  items: z.array(professionalAgendaItemSchema),
  summary: z.object({
    today: z.number().int().nonnegative(),
    week: z.number().int().nonnegative(),
    pending: z.number().int().nonnegative(),
  }).strict(),
  nextCursor: z.string().nullable(),
}).strict();

export type ProfessionalAgendaItem = z.infer<typeof professionalAgendaItemSchema>;
export type ProfessionalAgendaResponse = z.infer<typeof professionalAgendaResponseSchema>;
export type ProfessionalAgendaQuery =
  | {
    view: 'calendar';
    origin?: ProfessionalSessionOrigin;
    from: string;
    to: string;
  }
  | {
    view: 'list';
    origin?: ProfessionalSessionOrigin;
    cursor?: string;
    limit?: number;
  };

interface GetProfessionalClientsOptions {
  source?: ClientSource | 'ALL';
  provenance?: ClientProvenanceFilter;
  lifecycle?: ClientLifecycleFilter;
}

export const getProfessionalProfile = async (): Promise<ProfessionalProfile | null> => {
  return cachedGet('professional:profile-summary', async () => {
    const response = await api.get('/specialists/me');
    return response.data.success ? response.data.data : null;
  });
};

export const getProfessionalSessions = async (
  options: GetProfessionalSessionsOptions = {}
): Promise<Session[]> => {
  const cacheKey = [
    'professional:sessions',
    options.origin ?? '',
    options.clinicId ?? '',
    options.clientId ?? '',
  ].join(':');

  return cachedGet(cacheKey, async () => {
    const params = {
      ...(options.origin ? { origin: options.origin } : {}),
      ...(options.clinicId ? { clinicId: options.clinicId } : {}),
      ...(options.clientId ? { clientId: options.clientId } : {}),
    };
    const response = Object.keys(params).length
      ? await api.get('/sessions/professional', { params })
      : await api.get('/sessions/professional');
    return response.data.success ? response.data.data : [];
  });
};

export const getProfessionalAgenda = async (
  query: ProfessionalAgendaQuery,
): Promise<ProfessionalAgendaResponse> => {
  try {
    const response = await api.get('/sessions/professional/agenda', { params: { ...query, serviceDetails: '1', meetingDetails: '1', provenanceDetails: '1' } });
    return professionalAgendaResponseSchema.parse(response.data.data);
  } catch (error: unknown) {
    if (error instanceof z.ZodError) {
      throw new Error('No se pudo validar la información de la Agenda');
    }
    throw new Error(getErrorMessage(error, 'No se pudo cargar la Agenda'));
  }
};

export const getProfessionalSessionDetail = async (
  sessionId: string
): Promise<ProfessionalSessionDetail> => {
  try {
    const response = await api.get(`/sessions/professional/${sessionId}`);
    return response.data.data;
  } catch (error: unknown) {
    throw new Error(getErrorMessage(error, 'No se pudo cargar el detalle de la cita'));
  }
};

export const getProfessionalClients = async (
  sourceOrOptions?: ClientSource | 'ALL' | GetProfessionalClientsOptions,
  lifecycle: ClientLifecycleFilter = 'ACTIVE'
): Promise<Client[]> => {
  const options: GetProfessionalClientsOptions =
    typeof sourceOrOptions === 'string' || sourceOrOptions === undefined
      ? { source: sourceOrOptions, lifecycle }
      : sourceOrOptions;

  const cacheKey = `professional:clients:${options.source ?? 'DEFAULT'}:${options.lifecycle ?? 'DEFAULT'}:${options.provenance ?? 'ALL'}`;

  return cachedGet(cacheKey, async () => {
    const response = await api.get('/clients', {
      params: {
        ...(options.source ? { source: options.source } : {}),
        ...(options.provenance ? { provenance: options.provenance } : {}),
        ...(options.lifecycle ? { lifecycle: options.lifecycle } : {}),
      },
    });
    return response.data.success ? response.data.data.map(normalizeClient) : [];
  });
};

export const getProfessionalClientDetail = async (clientId: string, sessionLimit?: number): Promise<Client | null> => {
  const response = await api.get(`/clients/${clientId}`, sessionLimit ? { params: { sessionLimit } } : undefined);
  return response.data.success ? normalizeClient(response.data.data) : null;
};

export const createManagedClient = async (data: CreateManagedClientInput): Promise<Client> => {
  const response = await api.post('/clients/managed', data);
  clearRequestCache();
  return normalizeClient(response.data.data);
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);

const getBufferMinutesFromError = (error: unknown): number => {
  if (!hasResponseData(error)) {
    return 0;
  }

  const responseData = error.response.data as { data?: unknown };
  if (!isRecord(responseData.data)) {
    return 0;
  }

  const bufferMinutes = responseData.data.bufferMinutes;
  return typeof bufferMinutes === 'number' && Number.isFinite(bufferMinutes)
    ? bufferMinutes
    : 0;
};

export const isManagedSessionBufferConflictError = (
  error: unknown
): error is ManagedSessionBufferConflictError => (
  isRecord(error)
  && error.code === BUFFER_CONFLICT_REQUIRES_OVERRIDE
  && typeof error.bufferMinutes === 'number'
);

export const getManagedSessionSlotOptions = async (
  input: GetManagedSessionSlotOptionsInput
): Promise<ManagedSessionSlotOptionsResult> => {
  try {
    const response = await api.get('/sessions/professional/managed-slot-options', {
      params: {
        date: input.date,
        duration: input.duration,
        ...(input.sessionId ? { sessionId: input.sessionId } : {}),
      },
    });

    return response.data.data;
  } catch (error: unknown) {
    throw new Error(getErrorMessage(error, 'No se pudieron comprobar los huecos disponibles'));
  }
};

export const createManagedClientSession = async (
  data: CreateManagedClientSessionInput
): Promise<Session> => {
  try {
    const { commandKey } = await durableCommandKey('managed-booking', data);
    const response = await api.post('/sessions/professional/managed', { ...data, commandKey });
    clearRequestCache();
    notifyProfessionalHomeChanged();
    return response.data.data;
  } catch (error: unknown) {
    if (getErrorCode(error) === BUFFER_CONFLICT_REQUIRES_OVERRIDE) {
      const conflict = new Error(
        getErrorMessage(error, 'La cita incumple el descanso configurado entre sesiones')
      ) as ManagedSessionBufferConflictError;
      conflict.code = BUFFER_CONFLICT_REQUIRES_OVERRIDE;
      conflict.bufferMinutes = getBufferMinutesFromError(error);
      throw conflict;
    }

    throw Object.assign(new Error(getErrorMessage(error, 'No se pudo crear la cita')), { billingReadiness: billingReadinessFromError(error) });
  }
};

export const updateManagedSessionSchedule = async (
  sessionId: string,
  data: UpdateManagedSessionScheduleInput
): Promise<Session> => {
  try {
    const { commandKey } = await durableCommandKey(`managed-reschedule:${sessionId}`, data);
    const response = await api.put(`/sessions/${sessionId}/schedule`, { ...data, commandKey });
    clearRequestCache();
    notifyProfessionalHomeChanged();
    return response.data.data;
  } catch (error: unknown) {
    if (getErrorCode(error) === BUFFER_CONFLICT_REQUIRES_OVERRIDE) {
      const conflict = new Error(
        getErrorMessage(error, 'La cita incumple el descanso configurado entre sesiones')
      ) as ManagedSessionBufferConflictError;
      conflict.code = BUFFER_CONFLICT_REQUIRES_OVERRIDE;
      conflict.bufferMinutes = getBufferMinutesFromError(error);
      throw conflict;
    }

    throw Object.assign(new Error(getErrorMessage(error, 'No se pudo modificar la cita')), { billingReadiness: billingReadinessFromError(error) });
  }
};

export const updateManagedClient = async (
  clientId: string,
  data: UpdateManagedClientInput
): Promise<Client> => {
  try {
    const response = await api.patch(`/clients/${clientId}/managed`, data);
    clearRequestCache();
    notifyProfessionalHomeChanged();
    return normalizeClient(response.data.data);
  } catch (error: unknown) {
    throw new Error(getErrorMessage(error, 'No se pudo actualizar el paciente'));
  }
};

export const updateClientBilling = async (
  clientId: string,
  data: UpdateClientBillingInput
): Promise<Client> => {
  try {
    const response = await api.patch(`/clients/${clientId}/billing`, data);
    clearRequestCache();
    notifyProfessionalHomeChanged();
    return normalizeClient(response.data.data);
  } catch (error: unknown) {
    throw new Error(getErrorMessage(error, 'No se pudieron actualizar los datos fiscales del paciente'));
  }
};

/**
 * Update session status (professional only)
 * @param sessionId - The session ID to update
 * @param status - The new status ('CONFIRMED' or 'CANCELLED')
 */
export const updateSessionStatus = async (
  sessionId: string,
  status: 'CONFIRMED' | 'CANCELLED' | 'COMPLETED'
): Promise<void> => {
  try {
    const response = await api.put(`/sessions/${sessionId}/status`, { status });
    clearRequestCache();
    notifyProfessionalHomeChanged();
    return response.data.data;
  } catch (error: unknown) {
    throw new Error(getErrorMessage(error, 'No se pudo actualizar el estado de la sesión'));
  }
};

/**
 * Meeting link response interface
 */
export interface MeetingLinkResponse {
  provider: 'GOOGLE_MEET' | 'DAILY' | null;
  preparationStatus: 'NONE' | 'REQUIRES_GOOGLE' | 'PENDING' | 'READY' | 'ERROR' | 'INACTIVE';
  reasonCode: string | null;
  retryAfterSeconds?: number;
  meetingLink: string | null;
  canJoin: boolean;
  sessionDate: string;
  sessionDuration: number;
  status: string;
  type: string;
  minutesUntilSession: number;
  message: string;
}

/**
 * Get meeting link for a session with access control (professional)
 */
export const getMeetingLink = async (sessionId: string): Promise<MeetingLinkResponse> => {
  try {
    const response = await api.get(`/sessions/${sessionId}/meeting-link`);
    return response.data.data;
  } catch (error: unknown) {
    throw new Error(getErrorMessage(error, 'No se pudo obtener el enlace de la videollamada'));
  }
};

// ============================================================================
// COMPREHENSIVE PROFILE MANAGEMENT
// ============================================================================

export interface PublicDirectoryStatus {
  isListed: boolean;
  requirements: {
    accountActive: boolean;
    verified: boolean;
    visibilityEnabled: boolean;
    priceConfigured: boolean;
  };
  verificationStatus: VerificationStatus;
}

export interface SpecialistProfileData {
  declaredGender?: 'woman' | 'man' | 'nonbinary' | null;
  birthDate?: string | null;
  showAge?: boolean;
  age?: number | null;
  directoryStatus?: PublicDirectoryStatus;
  id?: string;
  publicSlug?: string | null;
  publicSlugChangesRemaining?: number;

  // Basic Info
  fullName: string;
  professionalTitle: string;
  professionalType: ProfessionalType | null;
  bio: string;
  avatar: string | null;

  // Professional Details
  customSpecialties?: string[];
  customTherapeuticApproaches?: string[];
  matchingNeedsReview?: boolean;
  perspective?: ReligionPublication;
  specialties: string[];
  therapeuticApproaches: string[];
  languages: string[];
  education: {
    id: string;
    degree: string;
    institution: string;
    startYear: string;
    endYear: string;
  }[];
  experience: {
    id: string;
    position: string;
    organization: string;
    startYear: string;
    endYear: string | null;
    current: boolean;
  }[];

  // Verification
  identityVerified: boolean;
  insuranceUploaded: boolean;
  insuranceReviewStatus: 'NOT_UPLOADED' | 'PENDING' | 'APPROVED' | 'REJECTED';
  insuranceReviewedAt: string | null;
  insuranceRejectedReason: string | null;
  locationVisibleToPatients: boolean;
  certificates: SpecialistCertificate[];

  // Pricing
  priceStandard: number;
  priceExtended?: number | null;
  priceFirstSession?: number | null;
  offerExtended?: boolean;
  offerFirstSessionDiscount?: boolean;
  sessionTypes?: string[];
  modalityOnline?: number;
  modalityInPerson?: number;

  // Legacy billing fields may be absent because billing data lives in Facturacion.
  bankIban?: string;
  bankHolder?: string;
  bankVerified?: boolean;
  taxId?: string;
  taxAddress?: string;
  taxCity?: string;
  applyVat?: boolean;
  vatRate?: number;
  applyIrpf?: boolean;

  // Account
  email: string;
  emailVerified: boolean;
  phone: string;
  phoneVerified: boolean;
  twoFactorEnabled: boolean;
  profileVisible: boolean;
  showReviewCount: boolean;
  showLastOnline: boolean;
  autoConfirmSessionRequests: boolean;
  emailSessionRequestsEnabled: boolean;
  emailSessionCancellationsEnabled: boolean;
  emailSessionReminder24hEnabled: boolean;

  // Stats
  rating: number;
  reviewCount: number;

  // Mi Espacio
  gradientId?: string;
  photoGallery?: string[];
  presentationVideoUrl?: string;
  yearsInPractice?: number | null;
  languagesSpoken?: string[];

  // Location & Service Modality
  officeAddress: string;
  officeCity: string;
  officeMunicipalityCode?: string | null;
  officePostalCode: string;
  officeCountry: string;
  officeLat: number | null;
  officeLng: number | null;
  offersOnline: boolean;
  offersInPerson: boolean;
}

export interface AgendaPreferences {
  autoConfirmSessionRequests: boolean;
  emailSessionRequestsEnabled: boolean;
  emailSessionCancellationsEnabled: boolean;
  emailSessionReminder24hEnabled: boolean;
}

const agendaPreferencesSchema = z.object({
  autoConfirmSessionRequests: z.boolean(),
  emailSessionRequestsEnabled: z.boolean(),
  emailSessionCancellationsEnabled: z.boolean(),
  emailSessionReminder24hEnabled: z.boolean(),
}).strict();

function parseAgendaPreferences(input: unknown): AgendaPreferences {
  const parsed = agendaPreferencesSchema.safeParse(input);
  if (!parsed.success) throw new Error('No se pudo validar la configuración de agenda. Inténtalo de nuevo.');
  return parsed.data;
}

export const updateAgendaPreferences = async (changes: Partial<AgendaPreferences>): Promise<AgendaPreferences> => {
  const response = await api.patch('/specialists/me/agenda-preferences', changes);
  const result = parseAgendaPreferences(response.data.data);
  invalidateSpecialistsCache();
  notifyProfessionalHomeChanged();
  return result;
};

/**
 * Get comprehensive profile data for the current professional
 */
export const getComprehensiveProfile = async (): Promise<SpecialistProfileData | null> => {
  try {
    const response = await api.get('/specialists/me/profile');
    if (response.data.success && response.data.data) {
      return response.data.data;
    }
    return null;
  } catch (error: unknown) {
    throw new Error(getErrorMessage(error, 'No se pudo obtener el perfil'));
  }
};

export interface MunicipalityOption { code: string; name: string; region: string; country: string }

export async function searchMunicipalities(query: string): Promise<MunicipalityOption[]> {
  const response = await api.get<{data: MunicipalityOption[]}>('/specialists/me/municipalities', {params: {q: query}});
  return response.data.data;
}

export interface PublicProfileSlugAvailability {
  slug: string;
  available: boolean;
  ownedByCurrentSpecialist: boolean;
  wouldUseChange: boolean;
  changeLimitReached: boolean;
  remainingChanges: number;
}

export interface PublicProfileSlugUpdate {
  publicSlug: string;
  publicProfilePath: string;
  remainingChanges: number;
}

export class PublicProfileSlugRequestError extends Error {
  constructor(
    message: string,
    readonly retryable: boolean,
    readonly code?: string,
  ) {
    super(message);
    this.name = 'PublicProfileSlugRequestError';
  }
}

const PUBLIC_PROFILE_SLUG_ERROR_MESSAGES: Readonly<Record<string, string>> = {
  PUBLIC_PROFILE_SLUG_TAKEN: 'Esta dirección ya no está disponible. Prueba con otra.',
  PUBLIC_PROFILE_SLUG_CHANGE_LIMIT_REACHED:
    'Has alcanzado el límite de 3 cambios. Puedes volver a usar una de tus direcciones anteriores.',
  PUBLIC_PROFILE_SLUG_VERIFICATION_REQUIRED:
    'Podrás personalizar tu URL cuando aprobemos la verificación de tu perfil profesional.',
  PUBLIC_PROFILE_SLUG_ACCOUNT_INACTIVE:
    'No puedes cambiar la URL mientras tu cuenta esté desactivada. Si crees que es un error, contacta con soporte.',
  SPECIALIST_PROFILE_NOT_FOUND:
    'No hemos encontrado tu perfil profesional. Actualiza la página o contacta con soporte.',
  VALIDATION_ERROR:
    'La dirección no tiene un formato válido. Usa letras, números y guiones.',
  RATE_LIMIT_EXCEEDED:
    'Has hecho demasiados intentos seguidos. Espera un momento y vuelve a probar.',
};

const getErrorResponseStatus = (error: unknown): number | null => {
  if (typeof error !== 'object' || error === null || !('response' in error)) {
    return null;
  }

  const response = (error as { response?: { status?: unknown } }).response;
  return typeof response?.status === 'number' ? response.status : null;
};

const getPublicProfileSlugRequestError = (
  error: unknown,
  retryableFallbackMessage: string,
  nonRetryableFallbackMessage: string,
): PublicProfileSlugRequestError => {
  const code = getErrorCode(error);
  if (code && PUBLIC_PROFILE_SLUG_ERROR_MESSAGES[code]) {
    return new PublicProfileSlugRequestError(
      PUBLIC_PROFILE_SLUG_ERROR_MESSAGES[code],
      code === 'RATE_LIMIT_EXCEEDED',
      code,
    );
  }

  if (hasResponseData(error)) {
    const responseError = error.response.data.error;
    if (responseError === 'Invalid or expired token' || responseError === 'No token provided') {
      return new PublicProfileSlugRequestError(
        getErrorMessage(error, nonRetryableFallbackMessage),
        false,
      );
    }

    const status = getErrorResponseStatus(error);
    const retryable = status === null || status >= 500;
    return new PublicProfileSlugRequestError(
      retryable ? retryableFallbackMessage : nonRetryableFallbackMessage,
      retryable,
      code,
    );
  }

  return new PublicProfileSlugRequestError(
    isNetworkError(error)
      ? getErrorMessage(error, retryableFallbackMessage)
      : retryableFallbackMessage,
    true,
    code,
  );
};

export const getPublicProfileSlugAvailability = async (
  slug: string
): Promise<PublicProfileSlugAvailability> => {
  try {
    const response = await api.get<{
      success: boolean;
      data: PublicProfileSlugAvailability;
    }>('/specialists/me/public-slug/availability', {
      params: { slug },
    });

    return response.data.data;
  } catch (error: unknown) {
    throw getPublicProfileSlugRequestError(
      error,
      'No hemos podido comprobar la URL. Revisa tu conexión y pulsa Reintentar.',
      'No hemos podido comprobar la URL. Actualiza la página o contacta con soporte si el problema continúa.',
    );
  }
};

export const updatePublicProfileSlug = async (
  slug: string
): Promise<PublicProfileSlugUpdate> => {
  try {
    const response = await api.put<{
      success: boolean;
      data: PublicProfileSlugUpdate;
    }>('/specialists/me/public-slug', { slug });

    return response.data.data;
  } catch (error: unknown) {
    throw getPublicProfileSlugRequestError(
      error,
      'No hemos podido guardar la URL. Revisa tu conexión y pulsa Volver a guardar.',
      'No hemos podido guardar la URL. Revisa la dirección o contacta con soporte si el problema continúa.',
    );
  }
};

export const getAgendaPreferences = async (): Promise<AgendaPreferences | null> => {
  try {
    const response = await api.get('/specialists/me/agenda-preferences');
    if (response.data.success && response.data.data) {
      return parseAgendaPreferences(response.data.data);
    }
    return null;
  } catch (error: unknown) {
    throw new Error(getErrorMessage(error, 'No se pudieron obtener las preferencias de agenda'));
  }
};

export const getProfessionalProfileUpdateErrorMessage = (error: unknown): string => {
  const rawMessage = getErrorMessage(error, 'No se pudo actualizar el perfil. Inténtalo de nuevo.');
  const isTechnicalValidationMessage = /(^|\s)(invalid|validation failed|expected|unrecognized|too small|too big)\b/i.test(rawMessage)
    || /[a-z]+(?:\.\d+)+/i.test(rawMessage)
    || /\b(?:clinicId|specialistId|bufferTime|startDate|endDate)\b/.test(rawMessage);

  return isTechnicalValidationMessage
    ? 'Revisa los campos señalados del perfil y vuelve a intentarlo.'
    : rawMessage;
};

/**
 * Update comprehensive profile for the current professional
 */
export const updateComprehensiveProfile = async (
  data: Partial<SpecialistProfileData> & {perspectiveOperation?: PerspectiveOperation}
): Promise<SpecialistProfileData> => {
  try {
    // Transform frontend data to API format
    const apiData: Record<string, unknown> = {};

    if (data.fullName !== undefined) apiData.fullName = data.fullName;
    if (data.professionalTitle !== undefined) apiData.professionalTitle = data.professionalTitle;
    if (data.professionalType !== undefined) apiData.professionalType = data.professionalType;
    if (data.bio !== undefined) apiData.bio = data.bio;
    if (data.avatar !== undefined) apiData.avatar = data.avatar;

    if (data.customSpecialties !== undefined) apiData.customSpecialties = data.customSpecialties;
    if (data.customTherapeuticApproaches !== undefined) apiData.customTherapeuticApproaches = data.customTherapeuticApproaches;
    if (data.perspectiveOperation !== undefined) apiData.perspective = data.perspectiveOperation;
    if (data.specialties !== undefined) apiData.specialties = data.specialties;
    if (data.declaredGender !== undefined) apiData.declaredGender = data.declaredGender;
    if (data.therapeuticApproaches !== undefined) apiData.therapeuticApproaches = data.therapeuticApproaches;
    if (data.languages !== undefined) apiData.languages = data.languages;
    if (data.education !== undefined) apiData.education = data.education;
    if (data.experience !== undefined) apiData.experience = data.experience;

    if (data.phone !== undefined) apiData.phone = data.phone;
    if (data.profileVisible !== undefined) apiData.profileVisible = data.profileVisible;
    if (data.autoConfirmSessionRequests !== undefined) {
      apiData.autoConfirmSessionRequests = data.autoConfirmSessionRequests;
    }
    if (data.emailSessionRequestsEnabled !== undefined) {
      apiData.emailSessionRequestsEnabled = data.emailSessionRequestsEnabled;
    }
    if (data.emailSessionCancellationsEnabled !== undefined) {
      apiData.emailSessionCancellationsEnabled = data.emailSessionCancellationsEnabled;
    }
    if (data.emailSessionReminder24hEnabled !== undefined) {
      apiData.emailSessionReminder24hEnabled = data.emailSessionReminder24hEnabled;
    }

    // Mi Espacio
    if (data.gradientId !== undefined) apiData.gradientId = data.gradientId;
    if (data.photoGallery !== undefined) apiData.photoGallery = data.photoGallery;
    if (data.presentationVideoUrl !== undefined) apiData.presentationVideoUrl = data.presentationVideoUrl;
    if (data.birthDate !== undefined) apiData.birthDate = data.birthDate;
    if (data.showAge !== undefined) apiData.showAge = data.showAge;
    if (data.yearsInPractice !== undefined) apiData.yearsInPractice = data.yearsInPractice;
    if (data.languagesSpoken !== undefined) apiData.languagesSpoken = data.languagesSpoken;

    // Location & Service Modality
    if (data.officeAddress !== undefined) apiData.officeAddress = data.officeAddress;
    if (data.officeMunicipalityCode !== undefined) apiData.officeMunicipalityCode = data.officeMunicipalityCode;
    if (data.officeCity !== undefined) apiData.officeCity = data.officeCity;
    if (data.officePostalCode !== undefined) apiData.officePostalCode = data.officePostalCode;
    if (data.officeCountry !== undefined) apiData.officeCountry = data.officeCountry;
    if (data.officeLat !== undefined) apiData.officeLat = data.officeLat;
    if (data.officeLng !== undefined) apiData.officeLng = data.officeLng;
    if (data.offersOnline !== undefined) apiData.offersOnline = data.offersOnline;
    if (data.offersInPerson !== undefined) apiData.offersInPerson = data.offersInPerson;

    const response = await api.put('/specialists/me/profile', apiData);
    invalidateSpecialistsCache();
    if (data.autoConfirmSessionRequests !== undefined) {
      notifyProfessionalHomeChanged();
    }
    return response.data.data;
  } catch (error: unknown) {
    throw new Error(getProfessionalProfileUpdateErrorMessage(error));
  }
};

// ============================================================================
// PROFESSIONAL VERIFICATION
// ============================================================================

/**
 * Verification status type
 */
export type VerificationStatus = 'PENDING' | 'VERIFIED' | 'REJECTED' | 'NOT_SUBMITTED';

/**
 * Verification data interface
 */
export interface VerificationData {
  colegiadoNumber: string;
  dniImage: UploadAsset;
}

/**
 * Verification response interface
 */
export interface VerificationResponse {
  success: boolean;
  message: string;
  data?: {
    verificationStatus: VerificationStatus;
  };
}

/**
 * Get verification status for the current specialist
 */
export interface VerificationStatusResponse {
  verificationStatus: VerificationStatus;
  colegiadoNumber?: string;
  submittedAt?: string;
  reviewedAt?: string;
  rejectionReason?: string;
}

interface VerificationStatusApiResponse {
  verificationStatus: VerificationStatus;
  colegiadoNumber?: string | null;
  submittedAt?: string | null;
  reviewedAt?: string | null;
  verificationSubmittedAt?: string | null;
  verificationResolvedAt?: string | null;
  rejectionReason?: string | null;
}

const getVerificationSubmissionErrorMessage = (error: unknown): string =>
  getErrorMessage(
    error,
    'No hemos podido enviar tu verificación. Inténtalo de nuevo en un momento.'
  );

export const getVerificationStatus = async (): Promise<VerificationStatusResponse> => {
  try {
    const response = await api.get('/specialists/me/verification');
    if (response.data.success && response.data.data) {
      const data = response.data.data as VerificationStatusApiResponse;
      const submittedAt = data.submittedAt ?? data.verificationSubmittedAt ?? undefined;
      const reviewedAt = data.reviewedAt ?? data.verificationResolvedAt ?? undefined;
      const verificationStatus =
        data.verificationStatus === 'PENDING' && !submittedAt
          ? 'NOT_SUBMITTED'
          : data.verificationStatus;

      return {
        verificationStatus,
        colegiadoNumber: data.colegiadoNumber ?? undefined,
        submittedAt,
        reviewedAt,
        rejectionReason: data.rejectionReason ?? undefined,
      };
    }
    return { verificationStatus: 'NOT_SUBMITTED' };
  } catch (error: unknown) {
    const status =
      typeof error === 'object' &&
      error !== null &&
      'response' in error &&
      typeof (error as { response?: { status?: unknown } }).response?.status === 'number'
        ? ((error as { response?: { status?: number } }).response?.status ?? null)
        : null;

    if (status === 404) {
      return { verificationStatus: 'NOT_SUBMITTED' };
    }

    throw error;
  }
};

/**
 * Submit verification data for the current specialist
 */
export const submitVerification = async (data: VerificationData): Promise<VerificationResponse> => {
  try {
    const formData = await buildImageFormData(
      'dniPhoto',
      data.dniImage,
      { colegiadoNumber: data.colegiadoNumber },
      'colegiado'
    );
    const response = await api.post('/specialists/me/verification', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });

    if (response.data.success) {
      return {
        success: true,
        message: response.data.message || 'Verificación enviada correctamente',
        data: response.data.data,
      };
    }

    throw new Error('Error al enviar la verificación');
  } catch (error: unknown) {
    throw new Error(getVerificationSubmissionErrorMessage(error));
  }
};

/**
 * Upload a photo to the specialist's gallery
 */
export const uploadGalleryPhoto = async (image: UploadAsset): Promise<{ url: string }> => {
  try {
    const formData = await buildImageFormData('image', image, {}, 'gallery');
    const response = await api.post('/specialists/me/gallery', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
    return response.data.data;
  } catch (error: unknown) {
    throw new Error(getErrorMessage(error, 'No se pudo subir la foto a la galería'));
  }
};

/**
 * Delete a photo from the specialist's gallery
 */
export const deleteGalleryPhoto = async (url: string): Promise<void> => {
  try {
    await api.delete('/specialists/me/gallery', { data: { url } });
  } catch (error: unknown) {
    throw new Error(getErrorMessage(error, 'No se pudo eliminar la foto de la galería'));
  }
};

const openBlobDocument = async (blobData: BlobPart, mimeType: string): Promise<void> => {
  const blob = new Blob([blobData], { type: mimeType || 'application/octet-stream' });

  if (Platform.OS === 'web') {
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.target = '_blank';
    anchor.rel = 'noopener noreferrer';
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    return;
  }

  const reader = new FileReader();
  reader.onloadend = async () => {
    const dataUrl = reader.result as string;
    await WebBrowser.openBrowserAsync(dataUrl);
  };
  reader.readAsDataURL(blob);
};

export const uploadInsuranceDocument = async (file: UploadAsset): Promise<{
  insuranceUploaded: boolean;
  insuranceReviewStatus: 'NOT_UPLOADED' | 'PENDING' | 'APPROVED' | 'REJECTED';
}> => {
  try {
    const formData = await buildMultipartFormData('document', file, {}, 'poliza-seguro');
    const response = await api.post('/specialists/me/insurance/document', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
      timeout: 30000,
    });

    invalidateSpecialistsCache();
    return response.data.data;
  } catch (error: unknown) {
    throw new Error(getErrorMessage(error, 'No se pudo subir la póliza.'));
  }
};

export const openInsuranceDocument = async (): Promise<void> => {
  try {
    const response = await api.get('/specialists/me/insurance/document', {
      responseType: 'blob',
      timeout: 30000,
    });

    const mimeType =
      typeof response.headers['content-type'] === 'string'
        ? response.headers['content-type']
        : 'application/pdf';

    await openBlobDocument(response.data, mimeType);
  } catch (error: unknown) {
    throw new Error(getErrorMessage(error, 'No se pudo abrir la póliza.'));
  }
};

export const deleteInsuranceDocument = async (): Promise<{
  insuranceUploaded: boolean;
  insuranceReviewStatus: 'NOT_UPLOADED' | 'PENDING' | 'APPROVED' | 'REJECTED';
  offersInPerson: boolean;
}> => {
  try {
    const response = await api.delete('/specialists/me/insurance/document');
    invalidateSpecialistsCache();
    return response.data.data;
  } catch (error: unknown) {
    throw new Error(getErrorMessage(error, 'No se pudo eliminar la póliza.'));
  }
};

export const uploadCertificateDocument = async (input: {
  file: UploadAsset;
  name: string;
  issuer: string;
  validUntil?: string | null;
  publicVisible?: boolean;
  educationId?: string | null;
}): Promise<SpecialistCertificate> => {
  try {
    const formData = await buildMultipartFormData(
      'document',
      input.file,
      {
        name: input.name,
        issuer: input.issuer,
        ...(input.validUntil ? { validUntil: input.validUntil } : {}),
        publicVisible: input.publicVisible ? 'true' : 'false',
        ...(input.educationId ? { educationId: input.educationId } : {}),
      },
      'certificado'
    );

    const response = await api.post('/specialists/me/certificates', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
      timeout: 30000,
    });

    return response.data.data;
  } catch (error: unknown) {
    throw new Error(getErrorMessage(error, 'No se pudo subir el certificado.'));
  }
};

export const updateCertificateDocumentMetadata = async (
  certificateId: string,
  input: {
    publicVisible?: boolean;
    educationId?: string | null;
  }
): Promise<SpecialistCertificate> => {
  try {
    const response = await api.patch(`/specialists/me/certificates/${certificateId}`, input);
    return response.data.data;
  } catch (error: unknown) {
    throw new Error(getErrorMessage(error, 'No se pudo actualizar el certificado.'));
  }
};

export const openCertificateDocument = async (
  certificateId: string,
  mimeType?: string | null
): Promise<void> => {
  try {
    const response = await api.get(`/specialists/me/certificates/${certificateId}/document`, {
      responseType: 'blob',
      timeout: 30000,
    });

    const contentType =
      typeof response.headers['content-type'] === 'string'
        ? response.headers['content-type']
        : mimeType || 'application/octet-stream';

    await openBlobDocument(response.data, contentType);
  } catch (error: unknown) {
    throw new Error(getErrorMessage(error, 'No se pudo abrir el certificado.'));
  }
};

export const deleteCertificateDocument = async (certificateId: string): Promise<{ certificateId: string }> => {
  try {
    const response = await api.delete(`/specialists/me/certificates/${certificateId}`);
    return response.data.data;
  } catch (error: unknown) {
    throw new Error(getErrorMessage(error, 'No se pudo eliminar el certificado.'));
  }
};
import { billingReadinessFromError, type BillingReadiness } from './billingReadiness';
