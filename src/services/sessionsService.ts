import type { PaymentAcceptance, PaymentRequired } from './sessionPaymentService';
import { campaignHeaders } from './campaignConsent';
import { invalidateSpecialistsCache } from './specialistsService';
import type { PackageBilling } from './packageService';
import { api } from './api';
import { getErrorCode, getErrorMessage } from '../constants/errors';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { durableCommandKey } from './heraCommissionService';
import { externalCalendarVerificationSchema, type ExternalCalendarVerification } from './externalCalendarContracts';

/**
 * Time slot from available slots API
 * Note: Backend returns only available slots without explicit 'available' property
 */
export interface TimeSlot {
  startTime: string; // HH:mm format
  endTime: string;
  available?: boolean; // Optional - backend doesn't always provide this
}

interface AvailableSlotsResponse {
  slots?: TimeSlot[];
  slotOptions?: TimeSlot[];
  externalCalendarVerification?: unknown;
}

export interface AvailableSlotDay {
  slots: TimeSlot[];
  verification?: ExternalCalendarVerification;
}

/**
 * Session type enum matching backend
 */
export type SessionType = 'VIDEO_CALL' | 'PHONE_CALL' | 'IN_PERSON';

export type SessionStatus = 'PENDING' | 'CONFIRMED' | 'COMPLETED' | 'CANCELLED';

export interface ClientSessionSpecialist {
  id: string;
  specialization: string;
  pricePerSession: number;
  avatar?: string | null;
  officeAddress?: string | null;
  officeCity?: string | null;
  officePostalCode?: string | null;
  officeCountry?: string | null;
  officeLat?: number | null;
  officeLng?: number | null;
  user: {
    name: string;
    email: string;
    avatar?: string | null;
  };
}

export interface ClientSession {
  paymentBooking?: { id: string; status: string; totalCents: number; paidAt: string | null; acceptanceDeadline: string | null } | null;
  id: string;
  date: string;
  duration: number;
  bookedPrice?: number | null;
  bookedCurrency?: string | null;
  bookedTariffId?: string | null;
  bookedTariffName?: string | null;
  bookedDuration?: number | null;
  status: SessionStatus;
  type: SessionType;
  meetingLink?: string | null;
  meetingStatus?: 'NONE' | 'REQUIRES_GOOGLE' | 'PENDING' | 'READY' | 'ERROR' | 'INACTIVE';
  hasReview?: boolean;
  specialist: ClientSessionSpecialist;
}

interface ApiResponse<T> {
  data?: T;
}

interface CreateSessionRequest {
  continuityId?: string;
  patientIdentity?: { firstName: string; lastName: string };
  billing?: PackageBilling;
  paymentAcceptance?: PaymentAcceptance;
  patientPackageId?: string; optionId?: string; quoteReference?: string; commandKey?: string; sessionPhone?: string;
  intentToken?: string;
  specialistId: string;
  date: string;
  duration: number;
  type: SessionType;
}

export interface PublicBookingPatientInput {
  firstName: string;
  lastName: string;
  email: string;
  phone?: string;
}

interface PublicBookingQuoteRequest {
  patientPackageId?: string; optionId?: string;
  specialistId: string;
  duration: number;
  type: SessionType;
}

interface CreatePublicSessionRequest {
  patientPackageId?: string; optionId?: string; sessionPhone?: string;
  intentToken?: string;
  specialistId: string;
  date: string;
  duration: number;
  type: SessionType;
  patient: PublicBookingPatientInput;
  privacyAccepted: true;
  privacyVersion: string;
}

export type BookingResult = (CreatedSession & { kind?: 'session' }) | PaymentRequired;
export interface CreatedSession {
  id: string;
  status: SessionStatus;
  bookedPrice?: number | null;
  bookedCurrency?: string | null;
  bookedTariffId?: string | null;
  bookedTariffName?: string | null;
  bookedDuration?: number | null;
}

export interface PublicCreatedSession {
  id: string;
  status: SessionStatus;
}

export interface BookingQuote {
  totalHidden?: false;
  recipientCents?: number;
  firstVisitDurationMinutes?: number;
  patientIdentity?: { firstName: string; lastName: string };
  billingReadiness?: import('./billingReadiness').BillingReadiness;
  billingDataComplete?: boolean;
  payment?: { mode: 'ONLINE' | 'EXTERNAL' | 'FREE' | 'PACKAGE'; available: boolean; termsVersion: string; fullInvoiceRequired: boolean };
  additionalChargeCents?: number;
  coverage?: { patientPackageId: string; name: string; ordinal: number; balance: { total: number; reserved: number; consumed: number; available: number } } | null;
  serviceId?: string; serviceName?: string;
  patientPackageId?: string; optionId?: string; quoteReference?: string; expiresAt?: string; totalCents?: number; baseCents?: number; taxCents?: number;
  specialistId: string;
  duration: number;
  currency: string;
  price: number;
  basePrice: number;
  tariffId: string | null;
  tariffName: string | null;
  baseTariffName: string | null;
  firstVisitFreeApplied: boolean;
}

export type ManagedBookingQuote = BookingQuote |
  (Omit<BookingQuote,'totalHidden'|'price'|'basePrice'|'billingReadiness'> & {
    totalHidden:true; price?:never; basePrice?:never; billingReadiness?:null;
  });

/**
 * Get available time slots for a specialist on a specific date
 */
export const getAvailableSlotDay = async (
  specialistId: string,
  date: string, // YYYY-MM-DD format
  optionId?: string,
  patientPackageId?: string,
  firstVisit?: boolean
): Promise<AvailableSlotDay> => {
  try {
    const url = patientPackageId ? `/patient-packages/${encodeURIComponent(patientPackageId)}/available-slots?date=${date}` : `/specialists/${specialistId}/available-slots?date=${date}`;
    const response = await api.get<{ data?: AvailableSlotsResponse }>(url, { params: { optionId, firstVisit: firstVisit || undefined } });
    const data = response.data.data;
    const verification = externalCalendarVerificationSchema.safeParse(data?.externalCalendarVerification);
    return { slots: data?.slotOptions ?? data?.slots ?? [], verification: verification.success ? verification.data : undefined };
  } catch (error: unknown) {
    throw new Error(getErrorMessage(error, 'No se pudieron cargar los horarios disponibles'));
  }
};

export const getAvailableSlots = async (...args: Parameters<typeof getAvailableSlotDay>): Promise<TimeSlot[]> =>
  (await getAvailableSlotDay(...args)).slots;

/**
 * Create a new session booking
 */
export const createSession = async (sessionData: CreateSessionRequest): Promise<BookingResult> => {
  try {
    const { commandKey } = await durableCommandKey('private-booking', sessionData);
    const response = await api.post<ApiResponse<BookingResult>>('/sessions', { ...sessionData, commandKey }, ...campaignHeaders(true));
    if (!response.data.data) {
      throw new Error('No se pudo crear la cita');
    }
    invalidateSpecialistsCache();
    return response.data.data;
  } catch (error: unknown) {
    throw new Error(getErrorMessage(error, 'No se pudo crear la cita'));
  }
};

export const getBookingQuote = async (
  specialistId: string,
  type: SessionType,
  duration: number,
  optionId?: string,
  patientPackageId?: string
): Promise<BookingQuote> => {
  try {
    const response = await api.get<ApiResponse<BookingQuote>>('/sessions/booking-quote', {
      params: {
        specialistId,
        type,
        duration,
        optionId, patientPackageId,
      },
    });

    if (!response.data.data) {
      throw new Error('No se pudo calcular el precio de la reserva');
    }

    return response.data.data;
  } catch (error: unknown) {
    throw new Error(getErrorMessage(error, 'No se pudo calcular el precio de la reserva'));
  }
};

export const getPublicBookingQuote = async (
  request: PublicBookingQuoteRequest
): Promise<BookingQuote> => {
  try {
    const response = await api.post<ApiResponse<BookingQuote>>(
      '/sessions/public-booking-quote',
      request
    );

    if (!response.data.data) {
      throw new Error('No se pudo calcular el precio de la reserva');
    }

    return response.data.data;
  } catch (error: unknown) {
    throw new Error(getErrorMessage(error, 'No se pudo calcular el precio de la reserva'));
  }
};

export const createPublicSession = async (
  sessionData: CreatePublicSessionRequest
): Promise<PublicCreatedSession> => {
  try {
    const response = await api.post<ApiResponse<PublicCreatedSession>>(
      '/sessions/public',
      sessionData
    );

    if (!response.data.data) {
      throw new Error('No se pudo crear la cita');
    }

    invalidateSpecialistsCache();
    return response.data.data;
  } catch (error: unknown) {
    throw new Error(getErrorMessage(error, 'No se pudo crear la cita'));
  }
};

/**
 * Get user's sessions (client perspective)
 */
export const getMySessions = async (): Promise<ClientSession[]> => {
  try {
    const response = await api.get<ApiResponse<ClientSession[]>>('/sessions/my-sessions');
    return response.data.data || [];
  } catch (error: unknown) {
    throw new Error(getErrorMessage(error, 'No se pudieron cargar tus sesiones'));
  }
};

/**
 * Cancel a session
 */
export const cancelSession = async (sessionId: string): Promise<void> => {
  try {
    await api.patch(`/sessions/${sessionId}/cancel`);
    invalidateSpecialistsCache();
  } catch (error: unknown) {
    throw new Error(getErrorMessage(error, 'No se pudo cancelar la sesión'));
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
 * Get meeting link for a session with access control
 */
export const getMeetingLink = async (sessionId: string): Promise<MeetingLinkResponse> => {
  try {
    const response = await api.get(`/sessions/${sessionId}/meeting-link`);
    return response.data.data;
  } catch (error: unknown) {
    throw new Error(getErrorMessage(error, 'No se pudo obtener el enlace de la videollamada'));
  }
};

export const requestPublicBooking = async (input: CreatePublicSessionRequest, attempt = 0) => {
  const { commandKey, storageKey } = await durableCommandKey(`public-booking:${attempt}`, input);
  try {
    return (await api.post<{ requestId: string; expiresAt: string; codeLength?: number }>('/hera-commissions/public-requests', { ...input, commandKey }, ...campaignHeaders(false))).data;
  } catch (error: unknown) {
    const code = getErrorCode(error);
    // Only a definitive rejection releases the key. Delivery/network failures
    // keep it so a retry cannot create a second request after a lost response.
    if (code === 'HERA_BOOKING_EXPIRED' || code === 'HERA_REQUEST_CHANGED') {
      await AsyncStorage.removeItem(storageKey);
    }
    throw new Error(getErrorMessage(error, 'No se pudo enviar el código. Intenta de nuevo.'));
  }
};
export const verifyPublicBookingQuote = async (requestId: string, code: string): Promise<BookingQuote> =>
  (await api.post<{ data: { quote: BookingQuote } }>('/hera-commissions/public-requests/verify', { requestId, code })).data.data.quote;

export const verifyPublicBooking = async (requestId: string, code: string, quoteReference?: string, paymentAcceptance?: PaymentAcceptance, billing?: PackageBilling) => {
  try {
    const result = (await api.post<{ data: BookingResult }>('/hera-commissions/public-requests/verify', { requestId, code, quoteReference, paymentAcceptance, ...(billing ? { billing } : {}) })).data.data;
    invalidateSpecialistsCache();
    return result;
  } catch (error: unknown) {
    throw new Error(getErrorMessage(error, 'No se pudo confirmar la cita. Intenta de nuevo.'));
  }
};
