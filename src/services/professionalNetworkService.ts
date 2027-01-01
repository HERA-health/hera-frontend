import type { ProposalDirection } from './collaborationService';
import { notifyNetworkChanged } from './networkAttention';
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
export type NetworkAction = 'START' | 'CHECK_PROFILE' | 'DECLINE' | 'CANCEL' | 'RESEND' | 'REMOVE_MEMBER';
interface NetworkTerms { shareBps: number; fixedFeeCents?: number | null; outgoing: boolean; validUntil: string | null; renewalMonths: number | null; reciprocal: boolean }
export interface NetworkPaymentsSummary {
  closedBaseCents?:number; generatedCents?:number; outstandingCents?:number; unbilledBaseCents?:number;
  balanceCents: number;
  pendingDeclaredCents: number;
  confirmedReceivedCents: number;
  blockedReason: import('./collaborationService').CollaborationTransferBalance['blockedReason'];
  reviewPeriodId?: string;
  invoices: Array<{ periodId: string; month: string; invoiceId: string; invoiceNumber: string; availableCents: number; pendingCents: number }>;
}

export interface NetworkEntry {
  canRemove?:boolean;
  removalBlockers?:{cases:boolean;appointments:boolean;proposals:boolean;payments:boolean};
  invitationUrl?: string;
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
  proposedShareBps?: number;
  rejectionReason?: string;
  proposedFixedFeeCents?: number | null;
  proposalDirection?: ProposalDirection;
  agreementPreview?:
    | { state: 'DRAFT'; shareBps: number | null; fixedFeeCents?: number | null }
    | { state: 'AWAITING' }
    | { state: 'SCHEDULED' | 'PROPOSED'; bidirectional?: boolean; outgoing: boolean; shareBps: number; fixedFeeCents?: number | null; validFrom: string };
  agreementId?: string;
  proposal?: import('./collaborationService').Collaboration;
  profileComplete?: boolean | null;
  outgoingVersionId?: string | null;
  terms?: NetworkTerms | null;
  caseCounts?:{sent:number;received:number};
  activeAgreement?: boolean;
  pausedAgreement?: boolean;
  pendingAgreement?: boolean;
  agreements?: Array<{
    originSetupPending?:boolean;
    id: string;
    revision: number;
    resumeRequest: 'SELF' | 'PARTNER' | null;
    payments?: NetworkPaymentsSummary; reversePayments?: NetworkPaymentsSummary;
    terminatedAt: string | null;
    suspendedAt: string | null;
    effectiveVersion: number | null;
    outgoing?: boolean; currentVersionId?: string | null; acceptedAt?: string | null;
    terms?:{number:number;originShareBps:number;fixedFeeCents?:number|null;sessionTypes:string[];validFrom:string;validUntil:string|null;renewalMonths:number|null;reciprocal:boolean;settlementMode:string};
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
  collector?: 'ORIGIN'|'RECIPIENT';
  issuer?: 'ORIGIN'|'RECIPIENT';
  patientRate?: string;
  showTotal?: boolean;
  showSplit?: boolean;
  showPeers?: boolean;
  share: string;
  fixedFee?: string;
  model?: 'PERCENT' | 'FIXED';
  direction?: ProposalDirection;
  from: string;
  until: string;
  online: boolean;
  inPerson: boolean;
  phone: boolean;
  settlement?: 'MONTHLY' | 'SESSION';
  duration?: 'OPEN' | 'FIXED' | 'RENEW';
  renewalMonths?: 6 | 12;
  reciprocal?: boolean;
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
export const propose = async (contact: InvitationContact, commandKey: string, version: import('./collaborationService').CollaborationTerms) =>
  (await api.post<{ id: string }>(url, { ...contact, commandKey, version })).data;
export const completeProposal = async (entry: NetworkEntry, commandKey: string, version: import('./collaborationService').CollaborationTerms) =>
  api.post(url + '/' + encodeURIComponent(entry.linkId) + '/decisions', {action:'PROPOSE', revision:entry.revision, commandKey, version});
export const decide = async (entry: NetworkEntry, action: NetworkAction, commandKey: string) => {
  const response = await api.post<NetworkEntry>(url + '/' + encodeURIComponent(entry.linkId) + '/decisions', {
      action,
      revision: entry.revision,
      commandKey,
    });
  notifyNetworkChanged();
  return response.data;
};
