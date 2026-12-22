/**
 * Types for the Specialist Profile Screen
 * Following SOLID principles - Single Responsibility
 */

import type { ProfessionalType } from '../../constants/professionalTypes';
import type { TimeSlot as AvailableSlot } from '../../services/sessionsService';

export interface Specialist {
  reviewSources?: import('../../utils/reviewSources').ReviewSource[];
  combinedReviews?: import('../../utils/reviewSources').ReviewScore;
  subscriptionBadge?: 'HORIZONTE' | null;
  publicOptions?: import('../../services/specialistsService').PublicPriceOption[];
  offersPhone?: boolean;
  id: string;
  publicSlug?: string | null;
  isPubliclyListed?: boolean;
  name: string;
  title: string;
  professionalType?: ProfessionalType | null;
  professionalTypeLabel?: string;
  avatar?: string;
  bio: string;
  rating: number;
  reviewCount: number;
  pricePerSession: number;
  specializations: string[];
  specializationsDetail?: SpecializationDetail[];
  experience?: ExperienceItem[];
  education?: EducationItem[];
  certifications?: CertificateItem[];
  collegiateNumber?: string;
  nextAvailable?: string | null;
  isAvailableToday?: boolean;
  isOnline?: boolean;
  slotDuration?: number | null;
  sessionTypes: SessionType[];
  languages?: string[];
  therapeuticApproach?: string;
  experienceYears?: number;
  address?: Address;
  schedule?: Schedule;
  // Service modality
  offersOnline?: boolean;
  offersInPerson?: boolean;
  // New profile fields
  gradientId?: string;
  photoGallery?: string[];
  presentationVideoUrl?: string | null;
  yearsInPractice?: number | null;
  age?: number | null;
  languagesSpoken?: string[];
  religionCode?: string | null;
  religionOtherText?: string | null;
  therapeuticApproaches?: string[];
  verificationStatus?: string;
  firstVisitFree?: boolean;
  firstVisitDurationMinutes?: number | null;
}

export interface Address {
  street: string;
  city: string;
  postalCode: string;
  latitude?: number;
  longitude?: number;
}

export interface TimeSlot {
  start: string;
  end: string;
  available: boolean;
}

export interface Schedule {
  monday?: TimeSlot;
  tuesday?: TimeSlot;
  wednesday?: TimeSlot;
  thursday?: TimeSlot;
  friday?: TimeSlot;
  saturday?: TimeSlot;
  sunday?: TimeSlot;
}

export type SessionType = 'VIDEO_CALL' | 'IN_PERSON' | 'PHONE_CALL';

export interface SpecializationDetail {
  name: string;
  icon: string;
  description: string;
}

export interface EducationItem {
  id: string;
  degree: string;
  institution: string;
  startYear: string;
  endYear: string;
}

export interface ExperienceItem {
  id: string;
  position: string;
  organization: string;
  startYear: string;
  endYear?: string | null;
  current?: boolean;
}

export interface CertificateItem {
  id: string;
  name: string;
  issuer?: string;
  validUntil?: string | null;
  educationId?: string | null;
  mimeType?: string | null;
  documentUrl?: string;
  previewUrl?: string;
}

export interface Review {
  id: string;
  rating: number;
  text: string;
  authorName: string;
  date: string;
}

export interface SelectedProfileSlot {
  date: string;
  slot: AvailableSlot;
}

// Props interfaces for components
export interface ProfileHeroProps {
  specialist: Specialist;
  onBookPress: () => void;
  onRatingPress?: () => void;
  gradientColors: [string, string];
  onSharePress?: () => void;
  bio?: string | null;
  therapeuticApproach?: string;
  isFavorite?: boolean;
  favoriteLoading?: boolean;
  onFavoritePress?: () => void;
  showFavoriteAction?: boolean;
}

export interface AboutSectionProps {
  bio: string;
  therapeuticApproach?: string;
}

export interface SpecializationsGridProps {
  specializations: string[];
  specializationsDetail?: SpecializationDetail[];
}

export interface ExperienceSectionProps {
  editorial?: boolean;
  education?: EducationItem[];
  experience?: ExperienceItem[];
  certifications?: CertificateItem[];
  collegiateNumber?: string;
  experienceYears?: number;
  onOpenCertificate?: (certificate: CertificateItem) => void;
}

export interface ReviewsSectionProps {
  reviewSources?: Specialist['reviewSources'];
  combinedReviews?: Specialist['combinedReviews'];
  editorial?: boolean;
  specialistId?: string;
  specialistName?: string;
  specialistAvatar?: string;
  reviews: Review[];
  rating: number;
  reviewCount: number;
  onSeeAllPress?: () => void;
  onReviewSubmitted?: () => void;
  isAuthenticated?: boolean;
  isClient?: boolean;
}

export interface ReviewCardProps {
  review: Review;
}

export interface StickyBookingBarProps {
  assistedStart?: boolean;
  specialistName: string;
  pricePerSession: number;
  onBookPress: () => void;
  visible: boolean;
  canBook?: boolean;
  firstVisitFree?: boolean;
  selectedSlot?: SelectedProfileSlot | null;
}

export interface BookingSidebarProps {
  assistedStart?: boolean;
  optionId?: string;
  onOptionChange?: (optionId: string) => void;
  specialist: Specialist;
  onBookPress: () => void;
  selectedSlot?: SelectedProfileSlot | null;
  onSlotChange?: (selection: SelectedProfileSlot | null) => void;
  canBook?: boolean;
  onCtaLayout?: (offsetY: number, height: number) => void;
  onSlotSelect?: (date: string, slot: AvailableSlot) => void;
  gradientColors?: [string, string];
  showLargePhoto?: boolean;
}

export interface CompactHeroProps {
  specialist: Specialist;
  onRatingPress?: () => void;
  gradientColors: [string, string];
}

export interface PhotoGallerySectionProps {
  compact?: boolean;
  editorial?: boolean;
  photoGallery: string[];
  specialistName?: string;
}

export interface VideoSectionProps {
  presentationVideoUrl: string;
  specialistName: string;
  gradientColors: [string, string];
}

// Specialization icon mapping
export const SPECIALIZATION_ICONS: Record<string, string> = {
  'Ansiedad': '😰',
  'Estrés': '😤',
  'Depresión': '😔',
  'Pareja': '💔',
  'Trauma': '🧠',
  'Autoestima': '💪',
  'Duelo': '🕊️',
  'TDAH': '🎯',
  'Adicciones': '🔗',
  'Fobias': '😨',
  'TOC': '🔄',
  'Alimentación': '🍽️',
  'Sueño': '😴',
  'Laboral': '💼',
  'Familia': '👨‍👩‍👧',
  'Adolescentes': '🧒',
  'Infantil': '👶',
  'Sexología': '💕',
  'default': '🌿',
};

export const getSpecializationIcon = (name: string): string => {
  const normalizedName = name.toLowerCase();
  for (const [key, icon] of Object.entries(SPECIALIZATION_ICONS)) {
    if (normalizedName.includes(key.toLowerCase())) {
      return icon;
    }
  }
  return SPECIALIZATION_ICONS.default;
};
