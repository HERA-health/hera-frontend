import { buildPublicDirectoryQueryParams } from '../seo/publicContent';
import { takePublicBootstrap, publicProfileSchema, directoryPageSchema } from '../seo/publicData';
import {getSpecialistDiscoveryRevision, invalidateSpecialistDiscovery} from '../utils/specialistDiscoveryRevision';
import { api } from './api';
import { isAxiosError } from 'axios';
import { PublicDiscoveryRateLimitError } from './generalRateLimit';
import { getErrorMessage } from '../constants/errors';
import type { Specialist } from '../screens/specialist-profile/types';
import type { ProfessionalType } from '../constants/professionalTypes';
import type {
  ProfessionalSpecialtyValue,
  ProfessionalTherapeuticApproachValue,
} from '../constants/professionalMatchingOptions';
import { Platform } from 'react-native';
import * as WebBrowser from 'expo-web-browser';

const SPECIALISTS_CACHE_TTL_MS = 30_000;
const LEGACY_DEFAULT_SPECIALIST_DESCRIPTION = 'new professional';
const DEFAULT_SPECIALIST_DESCRIPTION = 'Nuevo especialista en HERA';

interface CacheEntry<T> {
  data: T;
  expiresAt: number;
}

export interface SpecialistData {
  reviewSources?: import('../utils/reviewSources').ReviewSource[];
  matchedOptionId?: string | null;
  matchingReasons?: Array<{ kind: 'direct' | 'related' | 'approach'; answer: string; evidence: string; label: string }>;
  partialMatch?: boolean;
  availabilityStatus?: 'AVAILABLE' | 'NONE' | 'UNKNOWN';
  publicOptions?: PublicPriceOption[]; offersPhone?: boolean;
  id: string;
  publicSlug?: string | null;
  userId: string;
  specialization: string;
  professionalType: ProfessionalType | null;
  professionalTypeLabel: string;
  description: string;
  pricePerSession: number;
  rating: number;
  reviewCount: number;
  combinedReviews?: import('../utils/reviewSources').ReviewScore;
  firstVisitFree: boolean;
  firstVisitDurationMinutes?: number | null;
  avatar: string | null;
  user: {
    name: string;
    avatar?: string | null;
  };
  officeAddress?: string | null;
  officeCity?: string | null;
  officePostalCode?: string | null;
  officeLat?: number | null;
  officeLng?: number | null;
  offersOnline?: boolean;
  offersInPerson?: boolean;
  matchingProfile?: Record<string, unknown>;
  distance?: number;
  gradientId?: string;
  photoGallery?: string[];
  presentationVideoUrl?: string | null;
  yearsInPractice?: number | null;
  age?: number | null;
  languagesSpoken?: string[];
  religionCode?: string | null;
  religionOtherText?: string | null;
  education?: Array<{ id: string; degree: string; institution: string; startYear: string; endYear: string }>;
  experience?: Array<{ id: string; position: string; organization: string; startYear: string; endYear?: string | null; current?: boolean }>;
  certificates?: Array<{
    id: string;
    name: string;
    issuer?: string;
    validUntil?: string | null;
    educationId?: string | null;
    mimeType?: string | null;
    documentUrl?: string;
    previewUrl?: string;
  }>;
  slotDuration?: number | null;
  nextAvailable?: string | null;
  verificationStatus?: string;
  collegiateNumber?: string;
  professionalTitle?: string | null;
  reviews?: Array<{ id: string; rating: number; text: string; authorName: string; date: string }>;
}

export interface SpecialistFilters {
  modality?: PublicSpecialistModality;
  specialties?: string[]; approaches?: string[];
  language?: string;
  religion?: string;
  specialization?: string;
  professionalType?: ProfessionalType;
  minRating?: number;
  maxPrice?: number;
  firstVisitFree?: boolean;
  near?: boolean;
  lat?: number;
  lng?: number;
  maxDistance?: number;
  inPersonOnly?: boolean;
}

export interface PublicSpecialistProfileData {
  reviewSources?: import('../utils/reviewSources').ReviewSource[];
  subscriptionBadge?: 'HORIZONTE' | null;
  publicOptions?: PublicPriceOption[]; offersPhone?: boolean;
  id: string;
  publicSlug?: string | null;
  isPubliclyListed: boolean;
  specialization: string;
  professionalType: ProfessionalType | null;
  professionalTypeLabel: string;
  description: string;
  pricePerSession: number;
  rating: number | null;
  reviewCount: number | null;
  combinedReviews?: import('../utils/reviewSources').ReviewScore;
  firstVisitFree: boolean;
  firstVisitDurationMinutes?: number | null;
  matchingProfile: Record<string, unknown>;
  avatar: string | null;
  user: {
    name: string;
    avatar?: string | null;
  };
  officeAddress?: string | null;
  officeCity?: string | null;
  officePostalCode?: string | null;
  officeLat?: number | null;
  officeLng?: number | null;
  offersOnline: boolean;
  offersInPerson: boolean;
  professionalTitle?: string | null;
  education?: SpecialistData['education'];
  experience?: SpecialistData['experience'];
  certificates?: SpecialistData['certificates'];
  verificationStatus?: string;
  collegiateNumber?: string | null;
  gradientId?: string;
  photoGallery?: string[];
  presentationVideoUrl?: string | null;
  yearsInPractice?: number | null;
  age?: number | null;
  languagesSpoken?: string[];
  religionCode?: string | null;
  religionOtherText?: string | null;
  slotDuration?: number | null;
  nextAvailable?: string | null;
  reviews: NonNullable<SpecialistData['reviews']>;
}

export type PublicSpecialistModality = 'ONLINE' | 'IN_PERSON' | 'PHONE_CALL';
export type PublicSpecialistDirectorySort =
  | 'RECENT'
  | 'PRICE_ASC'
  | 'PRICE_DESC'
  | 'RATING_DESC'
  | 'REVIEWS_DESC';

export interface PublicPriceOption { serviceId?: string; serviceKey?: string; serviceName?: string; serviceDescription?: string | null; specialistId: string; optionId: string; modality: string; durationMinutes: number; priceCents: number }
export interface PublicSpecialistCard {
  subscriptionBadge?: 'HORIZONTE' | null;
  publicOptions?: PublicPriceOption[]; matchedOptionId?: string | null; offersPhone?: boolean;
  id: string;
  publicSlug?: string | null;
  name: string;
  avatar: string | null;
  specialization: string;
  professionalType: ProfessionalType | null;
  professionalTypeLabel: string;
  pricePerSession: number;
  offersOnline: boolean;
  offersInPerson: boolean;
  yearsInPractice: number | null;
  gradientId: string | null;
  rating: number | null;
  reviewCount: number | null;
  combinedReviews?: import('../utils/reviewSources').ReviewScore;
}

export interface PublicSpecialistDirectoryCard extends PublicSpecialistCard {
  officeCity: string | null;
  descriptionExcerpt: string | null;
  customSpecialties?: string[]; therapeuticApproaches?: string[]; customTherapeuticApproaches?: string[];
  languages?: string[]; religionCode?: string | null; religionOtherText?: string | null;
  collegiateNumber: string | null;
  specialties: string[];
}

export interface PublicSpecialistDirectoryFilters {
  city?: 'barcelona' | 'madrid';
  region?: 'cataluna';
  minExperienceYears?: number;
  minAge?: number;
  maxAge?: number;
  language?: string;
  religion?: string;
  q?: string;
  professionalType?: ProfessionalType;
  professionalTypes?: readonly ProfessionalType[];
  modality?: PublicSpecialistModality;
  specialties?: readonly ProfessionalSpecialtyValue[];
  approaches?: readonly ProfessionalTherapeuticApproachValue[];
  minRating?: number;
  maxPrice?: number;
  sort?: PublicSpecialistDirectorySort;
  page?: number;
}

export interface PublicSpecialistDirectoryPage {
  items: PublicSpecialistDirectoryCard[];
  page: number;
  pageSize: number;
  total: number;
  hasMore: boolean;
}

export interface MatchedSpecialistsResponse {
  specialists: SpecialistData[];
  hasCompletedQuestionnaire: boolean;
  needsQuestionnaireRefresh?: boolean;
  needsClarification?: boolean;
}

export interface MatchingResultsOptions { prioritizeAvailabilityFor?: string }

export interface PrimarySpecialistSessionContext {
  id: string;
  date: string;
  status: 'PENDING' | 'CONFIRMED' | 'COMPLETED' | 'CANCELLED';
  type: 'VIDEO_CALL' | 'PHONE_CALL' | 'IN_PERSON';
}

export interface PrimarySpecialistResponse {
  specialist: SpecialistData;
  session: PrimarySpecialistSessionContext;
}

export interface SpecialistPersonalizationResponse {
  primarySpecialist: PrimarySpecialistResponse | null;
  favoriteSpecialists: SpecialistData[];
  favoriteSpecialistIds: string[];
}

const matchedSpecialistsCache = new Map<string, CacheEntry<MatchedSpecialistsResponse>>();
const matchedSpecialistsRequests = new Map<string, Promise<MatchedSpecialistsResponse>>();
const publicSpecialistsCache = new Map<string, CacheEntry<SpecialistData[]>>();
const publicSpecialistsRequests = new Map<string, Promise<SpecialistData[]>>();
const featuredSpecialistsRequests = new Map<string, Promise<PublicSpecialistCard[]>>();
const publicDirectoryRequests = new Map<string, Promise<PublicSpecialistDirectoryPage>>();
const publicProfileRequests = new Map<string, Promise<PublicSpecialistProfileData>>();

const getFreshCache = <T>(cache: Map<string, CacheEntry<T>>, key: string): T | null => {
  const cached = cache.get(key);

  if (!cached) {
    return null;
  }

  if (cached.expiresAt <= Date.now()) {
    cache.delete(key);
    return null;
  }

  return cached.data;
};

const setCache = <T>(
  cache: Map<string, CacheEntry<T>>,
  key: string,
  data: T,
  ttlMs: number = SPECIALISTS_CACHE_TTL_MS
): T => {
  cache.set(key, {
    data,
    expiresAt: Date.now() + ttlMs,
  });

  return data;
};

const getAuthCacheKey = (): string => {
  const commonHeaders = api.defaults.headers.common as unknown as Record<string, string | undefined>;
  return commonHeaders.Authorization || 'anonymous';
};

const buildSpecialistsQueryParams = (filters?: SpecialistFilters): URLSearchParams => {
  const params = new URLSearchParams();
  if (filters?.language) params.append('language', filters.language);

  if (filters?.specialization) params.append('specialization', filters.specialization);
  if (filters?.professionalType) params.append('professionalType', filters.professionalType);
  if (filters?.minRating) params.append('minRating', filters.minRating.toString());
  if (filters?.maxPrice) params.append('maxPrice', filters.maxPrice.toString());
  if (filters?.firstVisitFree !== undefined) params.append('firstVisitFree', filters.firstVisitFree.toString());
  if (filters?.near) params.append('near', 'true');
  if (filters?.lat !== undefined) params.append('lat', filters.lat.toString());
  if (filters?.lng !== undefined) params.append('lng', filters.lng.toString());
  if (filters?.maxDistance !== undefined) params.append('maxDistance', filters.maxDistance.toString());
  if (filters?.inPersonOnly) params.append('inPersonOnly', 'true');

  return params;
};

const getMatchedCacheKey = (): string => `matched:${getAuthCacheKey()}`;

const getPublicSpecialistsCacheKey = (filters?: SpecialistFilters): string => {
  const queryString = buildSpecialistsQueryParams(filters).toString();
  return `public:${queryString}`;
};


const getPublicDirectoryCacheKey = (filters?: PublicSpecialistDirectoryFilters): string =>
  `directory:${buildPublicDirectoryQueryParams(filters).toString()}`;

export const invalidateSpecialistsCache = (): void => {
  invalidateSpecialistDiscovery();
  matchedSpecialistsCache.clear();
  matchedSpecialistsRequests.clear();
  publicSpecialistsCache.clear();
  publicSpecialistsRequests.clear();
  featuredSpecialistsRequests.clear();
  publicDirectoryRequests.clear();
  publicProfileRequests.clear();
};

export const normalizeSpecialistDescription = (description?: string | null): string => {
  const trimmedDescription = description?.trim();

  if (!trimmedDescription) {
    return DEFAULT_SPECIALIST_DESCRIPTION;
  }

  if (trimmedDescription.toLowerCase() === LEGACY_DEFAULT_SPECIALIST_DESCRIPTION) {
    return DEFAULT_SPECIALIST_DESCRIPTION;
  }

  return trimmedDescription;
};

export const normalizeSpecialistLanguages = (languages: unknown): string[] => {
  if (!Array.isArray(languages)) {
    return [];
  }

  const cleanedLanguages = languages
    .filter((language): language is string => typeof language === 'string')
    .map((language) => language.trim())
    .filter(Boolean);

  return cleanedLanguages;
};

export const resolveSpecialistAvatar = (
  specialist: Pick<SpecialistData, 'avatar' | 'user'>
): string | null => specialist.user.avatar ?? specialist.avatar ?? null;

export const resolvePublicSpecialistDocumentUrl = (documentUrl: string): string => {
  if (/^https?:\/\//i.test(documentUrl)) {
    return documentUrl;
  }

  const baseUrl = String(api.defaults.baseURL ?? '').replace(/\/$/, '');
  const apiOrigin = baseUrl.replace(/\/api$/, '');

  if (documentUrl.startsWith('/')) {
    return `${apiOrigin}${documentUrl}`;
  }

  return `${baseUrl}/${documentUrl}`;
};

const openPublicDocumentUrl = async (url: string): Promise<void> => {
  if (Platform.OS === 'web') {
    const openedWindow = window.open(url, '_blank', 'noopener,noreferrer');
    if (openedWindow) {
      return;
    }

    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.target = '_blank';
    anchor.rel = 'noopener noreferrer';
    anchor.click();
    return;
  }

  await WebBrowser.openBrowserAsync(url);
};

/**
 * Maps a raw API SpecialistData response to the Specialist profile shape
 * used by the UI components. Pure function - no side effects.
 */
const profileStringArray = (value: unknown): string[] => Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];

export function mapSpecialistToProfile(data: SpecialistData): Specialist;
export function mapSpecialistToProfile(data: Omit<SpecialistData, 'userId'>): Specialist;
export function mapSpecialistToProfile(data: Omit<SpecialistData, 'userId'>): Specialist {
  const mp = data.matchingProfile as Record<string, unknown> | undefined;
  return {
    id: data.id,
    publicSlug: data.publicSlug,
    name: data.user.name,
    title: data.professionalTitle || data.specialization,
    professionalType: data.professionalType,
    professionalTypeLabel: data.professionalTypeLabel,
    avatar: resolveSpecialistAvatar(data) ?? undefined,
    bio: normalizeSpecialistDescription(data.description),
    reviewSources: data.reviewSources,
    combinedReviews: data.combinedReviews,
    rating: data.rating,
    reviewCount: data.reviewCount,
    pricePerSession: data.pricePerSession,
    specializations: [...profileStringArray(mp?.specialties), ...profileStringArray(mp?.customSpecialties)],
    therapeuticApproaches: [...profileStringArray(mp?.therapeuticApproach), ...profileStringArray(mp?.customTherapeuticApproaches)],
    experienceYears: (mp?.experienceYears as number) || 0,
    therapeuticApproach: Array.isArray(mp?.therapeuticApproach)
      ? (mp.therapeuticApproach as string[]).join(', ')
      : (mp?.therapeuticApproach as string) || undefined,
    languages: normalizeSpecialistLanguages(mp?.language),
    sessionTypes: (() => {
      const types: ('VIDEO_CALL' | 'IN_PERSON' | 'PHONE_CALL')[] = [];
      if (data.offersOnline !== false) types.push('VIDEO_CALL');
      if (data.offersInPerson === true) types.push('IN_PERSON');
      if (data.offersPhone === true) types.push('PHONE_CALL');
      return types;
    })(),
    education: data.education ?? [],
    experience: data.experience ?? [],
    certifications: (data.certificates ?? []).map((certificate) => ({
      ...certificate,
      documentUrl: certificate.documentUrl
        ? resolvePublicSpecialistDocumentUrl(certificate.documentUrl)
        : undefined,
      previewUrl: certificate.previewUrl
        ? resolvePublicSpecialistDocumentUrl(certificate.previewUrl)
        : undefined,
    })),
    nextAvailable: data.nextAvailable ?? null,
    slotDuration: data.slotDuration ?? null,
    address: data.offersInPerson && data.officeAddress ? {
      street: data.officeAddress,
      city: data.officeCity || '',
      postalCode: data.officePostalCode || '',
      latitude: data.officeLat ?? undefined,
      longitude: data.officeLng ?? undefined,
    } : undefined,
    offersOnline: data.offersOnline ?? true,
    offersInPerson: data.offersInPerson ?? false,
    offersPhone: data.offersPhone,
    publicOptions: data.publicOptions,
    gradientId: data.gradientId || undefined,
    photoGallery: data.photoGallery || [],
    presentationVideoUrl: data.presentationVideoUrl || null,
    yearsInPractice: data.yearsInPractice ?? null,
    age: data.age ?? null,
    languagesSpoken: data.languagesSpoken || [],
    religionCode: data.religionCode ?? null,
    religionOtherText: data.religionOtherText ?? null,
    verificationStatus: data.verificationStatus || undefined,
    firstVisitFree: data.firstVisitFree || false,
    firstVisitDurationMinutes: data.firstVisitDurationMinutes,
    collegiateNumber: data.collegiateNumber || undefined,
  };
}

export const mapPublicSpecialistToProfile = (data: PublicSpecialistProfileData): Specialist =>
  ({
    ...mapSpecialistToProfile({
      ...data,
      rating: data.rating ?? 0,
      reviewCount: data.reviewCount ?? 0,
      collegiateNumber: data.collegiateNumber ?? undefined,
    }),
    isPubliclyListed: data.isPubliclyListed,
    reviewSources: data.reviewCount !== null ? data.reviewSources : [],
    combinedReviews: data.reviewCount !== null ? data.combinedReviews : undefined,
    subscriptionBadge: data.subscriptionBadge,
  });

export const openPublicCertificateDocument = async (
  specialistId: string,
  certificateId: string,
  _mimeType?: string | null,
  documentUrl?: string
): Promise<void> => {
  try {
    const fallbackDocumentUrl =
      `/api/specialists/${encodeURIComponent(specialistId)}/certificates/${encodeURIComponent(certificateId)}/document`;
    const requestUrl = resolvePublicSpecialistDocumentUrl(documentUrl ?? fallbackDocumentUrl);

    await openPublicDocumentUrl(requestUrl);
  } catch (error: unknown) {
    throw new Error(getErrorMessage(error, 'No se pudo abrir el certificado.'));
  }
};

/**
 * Gets matched specialists for the current client with evidence-based match explanations
 * based on their questionnaire answers
 */
export const getMatchedSpecialists = async (options: MatchingResultsOptions & { forceRefresh?: boolean } = {}): Promise<MatchedSpecialistsResponse> => {
  // A targeted retry must neither reuse a cached search nor join its in-flight read.
  const revision = getSpecialistDiscoveryRevision();
  const cacheKey = getMatchedCacheKey();
  if (options.forceRefresh || options.prioritizeAvailabilityFor) {
    matchedSpecialistsCache.delete(cacheKey);
    matchedSpecialistsRequests.delete(cacheKey);
  }
  const cached = getFreshCache(matchedSpecialistsCache, cacheKey);
  if (cached) {
    return cached;
  }

  const inFlight = matchedSpecialistsRequests.get(cacheKey);
  if (inFlight) {
    return inFlight;
  }

  const request: Promise<MatchedSpecialistsResponse> = api
    .get<{ success: boolean; data: MatchedSpecialistsResponse }>('/specialists/matched/for-me', { timeout: 15000, ...(options.prioritizeAvailabilityFor ? {params: {prioritizeAvailabilityFor: options.prioritizeAvailabilityFor}} : {}) })
    .then((response) => revision === getSpecialistDiscoveryRevision() && matchedSpecialistsRequests.get(cacheKey) === request
      ? setCache(matchedSpecialistsCache, cacheKey, response.data.data) : response.data.data)
    .catch((error: unknown) => {
      throw new Error(getErrorMessage(error, 'Error al cargar especialistas recomendados'));
    })
    .finally(() => {
      if (matchedSpecialistsRequests.get(cacheKey) === request) matchedSpecialistsRequests.delete(cacheKey);
    });

  matchedSpecialistsRequests.set(cacheKey, request);
  return request;
};

/**
 * Gets all specialists (public endpoint, no auth required)
 * Supports optional filters including proximity-based filtering
 */
export const getAllSpecialists = async (filters?: SpecialistFilters): Promise<SpecialistData[]> => {
  if (filters?.modality || filters?.religion || filters?.specialties?.length || filters?.approaches?.length) {
    // Only share concurrent reads. Never retain sensitive search results.
    const key = `search:${JSON.stringify(filters)}`;
    const existing = publicSpecialistsRequests.get(key);
    if (existing) return existing;
    const request = api.post<{ success: boolean; data: SpecialistData[] }>('/specialists/search', filters)
      .then(response => response.data.data)
      .finally(() => {
        if (publicSpecialistsRequests.get(key) === request) publicSpecialistsRequests.delete(key);
      });
    publicSpecialistsRequests.set(key, request);
    return request;
  }
  const revision = getSpecialistDiscoveryRevision();
  const cacheKey = getPublicSpecialistsCacheKey(filters);
  const cached = getFreshCache(publicSpecialistsCache, cacheKey);
  if (cached) {
    return cached;
  }

  const inFlight = publicSpecialistsRequests.get(cacheKey);
  if (inFlight) {
    return inFlight;
  }

  const queryString = buildSpecialistsQueryParams(filters).toString();
  const url = `/specialists${queryString ? `?${queryString}` : ''}`;

  const request = api
    .get<{ success: boolean; data: SpecialistData[] }>(url)
    .then((response) => revision === getSpecialistDiscoveryRevision()
      ? setCache(publicSpecialistsCache, cacheKey, response.data.data) : response.data.data)
    .catch((error: unknown) => {
      throw new Error(getErrorMessage(error, 'Error al cargar especialistas'));
    })
    .finally(() => {
      if (publicSpecialistsRequests.get(cacheKey) === request) publicSpecialistsRequests.delete(cacheKey);
    });

  publicSpecialistsRequests.set(cacheKey, request);
  return request;
};

/**
 * Gets the compact daily specialist window used below the landing hero.
 * It deliberately stays separate from the full authenticated directory data.
 */
export const getFeaturedSpecialists = async (): Promise<PublicSpecialistCard[]> => {
  const cacheKey = 'featured';
  const inFlight = featuredSpecialistsRequests.get(cacheKey);
  if (inFlight) {
    return inFlight;
  }

  const request = api
    .get<{ success: boolean; data: PublicSpecialistCard[] }>('/specialists/featured')
    .then((response) => response.data.data)
    .catch((error: unknown) => {
      throw new Error(getErrorMessage(error, 'No se pudieron cargar los especialistas destacados'));
    })
    .finally(() => {
      if (featuredSpecialistsRequests.get(cacheKey) === request) featuredSpecialistsRequests.delete(cacheKey);
    });

  featuredSpecialistsRequests.set(cacheKey, request);
  return request;
};

/**
 * Gets a paginated, unauthenticated specialist directory without matching,
 * favourites or any patient-specific enhancement.
 */
export const getPublicSpecialistDirectory = async (
  filters?: PublicSpecialistDirectoryFilters
 ): Promise<PublicSpecialistDirectoryPage> => {
  const cacheKey = filters?.religion ? `search:${JSON.stringify(filters)}` : getPublicDirectoryCacheKey(filters);
  const inFlight = publicDirectoryRequests.get(cacheKey);
  if (inFlight) {
    return inFlight;
  }

  const queryString = buildPublicDirectoryQueryParams(filters).toString();
  const url = `/specialists/directory${queryString ? `?${queryString}` : ''}`;
  const initial = !filters?.religion ? takePublicBootstrap(url, directoryPageSchema) : undefined;
  if (initial) return initial;
  const { specialties, approaches, ...rest } = filters ?? {};
  const transport = filters?.religion
    ? api.post<{ success: boolean; data: PublicSpecialistDirectoryPage }>('/specialists/directory/search', { ...rest, specialty: specialties, approach: approaches })
    : api.get<{ success: boolean; data: PublicSpecialistDirectoryPage }>(url);
  const request = transport
    .then((response) => response.data.data)
    .catch((error: unknown) => {
      throw new Error(getErrorMessage(error, 'No se pudo cargar el directorio de especialistas'));
    })
    .finally(() => {
      if (publicDirectoryRequests.get(cacheKey) === request) publicDirectoryRequests.delete(cacheKey);
    });

  publicDirectoryRequests.set(cacheKey, request);
  return request;
};

/**
 * Gets detailed information about a specific specialist
 */
export class SpecialistDetailsError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message);
    this.name = 'SpecialistDetailsError';
  }
}

export const getSpecialistDetails = async (specialistId: string): Promise<SpecialistData> => {
  if (!specialistId || specialistId === 'undefined' || specialistId === 'null' || specialistId.trim() === '') {
    throw new Error('Invalid specialist ID: Cannot fetch details for undefined or null specialist');
  }

  try {
    const response = await api.get<{ success: boolean; data: SpecialistData }>(`/specialists/${specialistId}`);
    return response.data.data;
  } catch (error: unknown) {
    const sessionExpired = error instanceof Error && 'code' in error && error.code === 'SESSION_EXPIRED';
    throw new SpecialistDetailsError(
      getErrorMessage(error, 'Error al cargar detalles del especialista'),
      sessionExpired ? 401 : isAxiosError(error) ? error.response?.status : undefined,
    );
  }
};

/**
 * Gets the privacy-minimized, unauthenticated view of a public specialist.
 */
export const getPublicSpecialistDetails = async (
  profileRef: string
): Promise<PublicSpecialistProfileData> => {
  if (!profileRef || profileRef === 'undefined' || profileRef === 'null' || profileRef.trim() === '') {
    throw new Error('Invalid specialist profile reference');
  }

  const key = profileRef.trim();
  const initial = takePublicBootstrap(`/specialists/public/${encodeURIComponent(key)}`, publicProfileSchema);
  if (initial) return initial;
  const existing = publicProfileRequests.get(key);
  if (existing) return existing;
  const request = api.get<{ success: boolean; data: PublicSpecialistProfileData }>(
    `/specialists/public/${encodeURIComponent(key)}`
  ).then(response => response.data.data).catch((error: unknown) => {
    throw new PublicSpecialistProfileError(
      getErrorMessage(error, 'Error al cargar el perfil público del especialista'),
      error instanceof PublicDiscoveryRateLimitError ? error.status : isAxiosError(error) ? error.response?.status : undefined,
    );
  }).finally(() => {
    if (publicProfileRequests.get(key) === request) publicProfileRequests.delete(key);
  });
  publicProfileRequests.set(key, request);
  return request;
};

export class PublicSpecialistProfileError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message);
    this.name = 'PublicSpecialistProfileError';
  }
}

export const getSpecialistPersonalization = async (): Promise<SpecialistPersonalizationResponse> => {
  try {
    const response = await api.get<{ success: boolean; data: SpecialistPersonalizationResponse }>(
      '/specialists/me/personalization'
    );
    return response.data.data;
  } catch (error: unknown) {
    throw new Error(getErrorMessage(error, 'Error al cargar tus especialistas'));
  }
};

export const getFavoriteSpecialistStatus = async (
  specialistId: string
): Promise<boolean> => {
  try {
    const response = await api.get<{ success: boolean; data: { isFavorite: boolean } }>(
      `/specialists/${encodeURIComponent(specialistId)}/favorite`
    );
    return response.data.data.isFavorite;
  } catch (error: unknown) {
    throw new Error(getErrorMessage(error, 'No se pudo cargar el estado del favorito'));
  }
};

export const addFavoriteSpecialist = async (specialistId: string): Promise<void> => {
  try {
    await api.post(`/specialists/${specialistId}/favorite`);
    invalidateSpecialistsCache();
  } catch (error: unknown) {
    throw new Error(getErrorMessage(error, 'No se pudo guardar el favorito'));
  }
};

export const removeFavoriteSpecialist = async (specialistId: string): Promise<void> => {
  try {
    await api.delete(`/specialists/${specialistId}/favorite`);
    invalidateSpecialistsCache();
  } catch (error: unknown) {
    throw new Error(getErrorMessage(error, 'No se pudo quitar el favorito'));
  }
};
