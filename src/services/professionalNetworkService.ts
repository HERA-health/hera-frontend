import api from './api';
import type { ProfessionalType } from '../constants/professionalTypes';

export type NetworkStatus =
  | 'PENDING'
  | 'STARTED'
  | 'PROFILE_INCOMPLETE'
  | 'PROFILE_COMPLETE'
  | 'JOINED'
  | 'DECLINED'
  | 'EXPIRED'
  | 'CANCELLED';
export type NetworkAction = 'START' | 'CHECK_PROFILE' | 'JOIN' | 'DECLINE' | 'CANCEL' | 'RESEND';
interface NetworkTerms { shareBps: number; outgoing: boolean; validUntil: string | null; renewalMonths: number | null; reciprocal: boolean }
export interface NetworkPaymentsSummary {
  balanceCents: number;
  pendingDeclaredCents: number;
  confirmedReceivedCents: number;
  blockedReason: import('./collaborationService').CollaborationTransferBalance['blockedReason'];
  reviewPeriodId?: string;
  invoices: Array<{ periodId: string; month: string; invoiceId: string; invoiceNumber: string; availableCents: number; pendingCents: number }>;
}

export interface NetworkEntry {
  ownProfileComplete?: boolean;
  outgoingTerms?: NetworkTerms | null;
  incomingTerms?: NetworkTerms | null;
  agreementConflict?: boolean;
  id: string;
  linkId: string;
  name: string;
  revision: number;
  role: 'SENDER' | 'INVITEE';
  status: NetworkStatus;
  createdAt: string;
  expiresAt: string | null;
  joinedAt: string | null;
  delivery?: 'QUEUED' | 'RETRYING' | 'SENT' | 'FAILED' | 'CANCELLED' | null;
  canProposeAgreement?: boolean;
  canEditContact?:boolean;
  note?: string;
  notes?: PrivateNetworkNote[];
  profileCompletedAt?: string | null;
  sentTerms?: AgreementDraft;
  profileComplete?: boolean | null;
  outgoingVersionId?: string | null;
  terms?: NetworkTerms | null;
  caseCounts?:{sent:number;received:number};
  activeAgreement?: boolean;
  pausedAgreement?: boolean;
  pendingAgreement?: boolean;
  agreements?: Array<{
    id: string;
    revision: number;
    resumeRequest: 'SELF' | 'PARTNER' | null;
    payments?: NetworkPaymentsSummary;
    terminatedAt: string | null;
    suspendedAt: string | null;
    effectiveVersion: number | null;
    outgoing?: boolean; currentVersionId?: string | null; acceptedAt?: string | null;
    terms?:{number:number;originShareBps:number;sessionTypes:string[];validFrom:string;validUntil:string|null;renewalMonths:number|null;reciprocal:boolean;scope:string;additionalConditions:string|null;settlementMode:string};
    changesRequested?: boolean;
    versions: Array<{ number: number; status: string; validUntil?: string | null }>;
  }>;
  cases?: Array<{ outgoing?:boolean; patientName?:string; purpose?:string; id: string; status: import('./referralService').ReferralStatus; createdAt: string }>;
  profile: {
    id: string;
    email: string;
    profession: ProfessionalType | null;
    description: string;
    specialty: string;
    qualifications: string[];
    avatar: string | null;
    licenseNumber: string | null;
    specialties?: string[]; approaches?: string[]; languages?: string[]; phone?: string | null;
    province?: string | null;
    offersOnline?: boolean;
    offersInPerson?: boolean;
    city?: string | null;
  } | null;
}
export interface InvitationContact {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  specialty: string;
}
export interface AgreementDraft {
  object: string;
  scope: string;
  termination: string;
  share: string;
  from: string;
  until: string;
  online: boolean;
  inPerson: boolean;
  phone: boolean;
  settlement?: 'MONTHLY' | 'SESSION';
  duration?: 'OPEN' | 'FIXED' | 'RENEW';
  renewalMonths?: 6 | 12;
  reciprocal?: boolean;
  additional?: string;
}
export const readDraft = async (link: string) =>
  (await api.get<{ draft: AgreementDraft | null }>(url + '/' + encodeURIComponent(link) + '/draft')).data
    .draft;
export const saveDraft = async (link: string, draft: AgreementDraft) =>
  api.put(url + '/' + encodeURIComponent(link) + '/draft', draft);
const url = '/collaborations/network';
export interface NetworkOverview {
  members: number;
  pending: number;
  activeAgreements: number;
  pendingAgreements: number;
  activeCases: number;
  generatedCents: number;
}
export const overview = async () => (await api.get<NetworkOverview>(url + '/overview')).data;
export const listNetwork = async (
  page: number,
  filters: { group?:'MEMBERS'|'PENDING'|'INCOMPLETE';specialty?:string;direction?: 'SENT' | 'RECEIVED'; status?: NetworkStatus; q?: string } = {},
) => (await api.get<{ specialties?:string[]; items: NetworkEntry[]; hasMore: boolean }>(url, { params: { page, ...filters } })).data;
export const readInvitation = async (link: string) =>
  (await api.get<NetworkEntry>(url + '/' + encodeURIComponent(link))).data;
export const updatePhone = async (link:string,phone:string) => api.put(url+'/'+encodeURIComponent(link)+'/contact',{phone});
export type PrivateNetworkNote={id:string;createdAt:string;text:string};
export const changePrivateNote=async(link:string,change:{action:'ADD';id:string;text:string}|{action:'REMOVE';id:string})=>(await api.post<PrivateNetworkNote[]>(url+'/'+encodeURIComponent(link)+'/notes',change)).data;
export const saveNote = async (link: string, note: string) => api.put(url + '/' + encodeURIComponent(link) + '/note', {note});
export const invite = async (contact: InvitationContact, commandKey: string, draft?: AgreementDraft) =>
  (await api.post<{ id: string }>(url, { ...contact, commandKey, draft })).data;
export const decide = async (entry: NetworkEntry, action: NetworkAction, commandKey: string) =>
  (
    await api.post<NetworkEntry>(url + '/' + encodeURIComponent(entry.linkId) + '/decisions', {
      action,
      revision: entry.revision,
      commandKey,
    })
  ).data;
