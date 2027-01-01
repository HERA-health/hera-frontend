import { notifyNetworkChanged } from './networkAttention';
import api from './api';
import { buildMultipartFormData, type UploadAsset } from '../utils/multipartUpload';
import type { ReferralCandidate } from './referralService';
export interface Page<T> { items: T[]; hasMore: boolean }
export type AccrualPolicy = 'ATTENDANCE_V2' | 'COLLECTION_V1';
export type ProposalDirection = 'SEND' | 'RECEIVE' | 'BOTH';
export interface CollaborationTerms {
  collector?: 'ORIGIN'|'RECIPIENT';
  issuer?: 'ORIGIN'|'RECIPIENT';
  patientRateCents?: number | null;
  showTotal?: boolean;
  showSplit?: boolean;
  showPeers?: boolean;
  proposalDirection?: ProposalDirection;
  settlementMode?: 'MONTHLY' | 'SESSION';
  renewalMonths?: 6 | 12 | null; reciprocal?: boolean;
  technicalTermsConfirmed?: true;
  accrualPolicy: AccrualPolicy;
  territory: string; sessionTypes: Array<'VIDEO_CALL' | 'IN_PERSON' | 'PHONE_CALL'>;
  originShareBps: number; fixedFeeCents?: number | null; validFrom: string; validUntil: string | null; autonomousAndAuthorized?: true;
}
export interface CollaborationVersion extends Omit<CollaborationTerms, 'autonomousAndAuthorized' | 'technicalTermsConfirmed' | 'originShareBps'> {
  originShareBps?: number;
  id: string; number: number; status: 'PROPOSED' | 'ACCEPTED' | 'REJECTED' | 'SUPERSEDED';
  publishedByOrigin?: boolean;
  needsReissue: boolean;
  historical: { originName: string; recipientName: string; object: string; scope: string; terminationClause: string;
    additionalConditions: string | null; contractText: string } | null;
  documents: { id: string; uploadedBy: string; readyAt: string; fileName: string; sizeBytes: number }[];
  originAcceptedAt: string; recipientAcceptedAt: string | null; responseReason: string | null;
}
export interface Collaboration {
  originSetupPending?: boolean;
  proposalLink?: string;
  changeRequest?: { versionId: string; kept: boolean; reason: string | null } | null;
  suspendedAt?: string | null; resumeRequestedBy?: string | null;
  terminatedBy?: string | null; successorId?: string | null;
  id: string; revision: number; origin: { id: string; name: string }; recipient: { id: string | null; name: string };
  peers?:{id:string;name:string;specialization:string}[];
  role: 'ORIGIN' | 'RECIPIENT'; terminatedAt: string | null; terminationReason: string | null; versions: CollaborationVersion[];
  deliveries: Array<{ id: string; status: string; attempts: number }>;
}
export interface CollaborationListItem { proposalLink?: string; changesRequested?: boolean; effectiveVersion?: Pick<CollaborationVersion,'number'|'originShareBps'|'fixedFeeCents'> | null; suspendedAt?: string | null; id: string; originName: string; recipientName: string; role: 'ORIGIN' | 'RECIPIENT'; terminatedAt: string | null; version: Pick<CollaborationVersion, 'status' | 'originShareBps' | 'fixedFeeCents' | 'proposalDirection' | 'validUntil'> }
export interface AgendaRow {id:string;referralId:string;recipientId:string;date:string;duration:number;status:string;patientName?:string}
export interface SharedAgenda extends Page<AgendaRow>{professionals:{id:string;name:string}[]}
export const sharedAgenda=async(page:number,recipientId?:string,window?:{from:string;to:string}):Promise<SharedAgenda> =>
  (await api.get('/collaborations/shared-agenda',{params:{page,recipientId,...window}})).data;
export interface CollaborationPatient { replacementId?:string; replacementStatus?:string; status?:string; pauseDecision?:PauseDecision|null; remuneration?:{amounts?:{type:string;duration:number;beforeCents?:number;recipientCents:number}[];validFrom:string;recipientCents:number|null;estimated:boolean;recipientBps?:number}; patientName?:string;id: string; clientId: string; referralId: string; activatedAt: string }
export interface CollaborationMovement { id: string; kind: 'COLLECTION' | 'REFUND' | 'BASE_CORRECTION'; grossCents: number; baseCents: number; originalId: string | null; reference: string; occurredAt: string }
export interface SessionCorrection {
  id: string; requestedBy: string; decidedBy: string | null; createdAt: string; decidedAt: string | null;
  previousRecipientCents?: number | null; proposedRecipientCents?: number | null;
  kind: 'BASE' | 'ATTENDANCE'; previousBaseCents: number | null; proposedBaseCents: number | null;
  previousOutcome: string | null; proposedOutcome: string | null; reason: string; decisionReason: string | null;
  status: 'PENDING' | 'ACCEPTED' | 'REJECTED';
}
export interface CollaborationSession { canIssueInvoice?:boolean; canRecordAttendance?:boolean; estimatedOriginCents?:number; manualCollection?:boolean; collectionClosed?:boolean; collector?: "ORIGIN" | "RECIPIENT"; issuer?: "ORIGIN" | "RECIPIENT"; totalHidden?: boolean; splitHidden?: boolean; patientName?:string; heraCommissionCents?: number; distributableCents?: number; accrualPolicy?: AccrualPolicy; corrections?: SessionCorrection[]; recipientAmountCents?: number; settledCents?: number; id: string; sessionId: string; clientId: string; referralId: string; date: string | null; estimatedRecipientCents?:number|null; type?: string; status?: string; attendanceOutcome: 'ATTENDED' | 'PATIENT_NO_SHOW' | null; versionNumber: number; originShareBps?: number; fixedFeeCents?: number | null; bookedPriceCents?: number; currentPriceCents?: number; baseCents?: number | null; sessionNumber?: number; exclusionReason: string | null; movements: CollaborationMovement[]; originAmountCents?: number; netCollectedCents?: number }
export interface CollaborationTransfer { id: string; amountCents: number; reference: string; transferredAt: string; status: 'DECLARED' | 'CONFIRMED' | 'DISPUTED' | 'WITHDRAWN'; responseReason: string | null; confirmedAt: string | null }
export interface CollaborationInvoice { generatedInHera?: boolean; id: string; number: number; status: 'UPLOADING' | 'READY' | 'FAILED' | 'ACCEPTED' | 'CORRECTION_REQUESTED'; originalId: string | null; invoiceNumber: string; issuedAt: string; baseCents: number; taxCents: number; withholdingCents: number; payableCents: number; fileName: string; responseReason: string | null; transfers: CollaborationTransfer[] }
export interface CollaborationPeriod { groupKey?: string; id: string; month: string; status: 'OPEN' | 'SUBMITTED' | 'DISPUTED' | 'CLOSED'; revision: number; amountCents: number; discrepancy: string | null }
export interface CollaborationTransferBalance {
  closedBaseCents: number;
  documentedBaseCents: number;
  pendingNegativeBaseCents: number;
  documentedPayableCents: number;
  confirmedReceivedCents: number;
  pendingDeclaredCents: number;
  balanceCents: number;
  availableToDeclareCents: number;
  blockedReason: 'PENDING_ADJUSTMENTS' | 'INVOICE_CORRECTION_REQUIRED' | 'INVOICE_REVIEW_PENDING' | null;
  reviewPeriods: Array<{ id: string; month: string }>;
}
export interface CollaborationPeriodDetail extends CollaborationPeriod { sessions?:number; recognizedBaseCents?:number|null; recipientCents?:number|null; transferBalance?: CollaborationTransferBalance; invoices: CollaborationInvoice[]; entries: Array<{ id: string; splitHidden?:boolean; recipientAmountCents?:number|null; serviceBaseCents?:number|null; originAmountCents: number; reason: string; createdAt: string; snapshot: { sessionId: string; originShareBps: number; version?: { fixedFeeCents: number | null }; baseCents: number | null; attribution: { referralId: string } }; movement: CollaborationMovement | null }>; hasMore: boolean; documentable: { baseCents: number; offsetCents: number; totalClosedCents: number; documentedElsewhereCents: number } | null }
export interface CollaborationFiscalMetadata { issuerName: string; issuerTaxId: string; issuerAddress: string; recipientName: string; recipientTaxId: string; recipientAddress: string; concept: string; taxDescription: string; withholdingDescription: string }
export interface CollaborationInvoiceInput extends CollaborationFiscalMetadata { periodId: string; originalId?: string; invoiceNumber: string; issuedAt: string; baseCents: number; taxCents: number; withholdingCents: number; payableCents: number }
export type PauseDecision='KEEP'|'RETURN'|'REASSIGN'|'FINISH';
export interface PauseCase {referralId:string;revision:string;patientName?:string;decision?:PauseDecision|null;appointments:{date:string;status:string}[]|null}
export const previewPause = async(id:string):Promise<PauseCase[]> => (await api.get(path(id)+'/pause')).data;
export interface PauseResolution {pending:boolean;outcomes:{referralId:string;state:'WAITING'|'REFUND'|'RETRY'|'DONE'}[]}
export const continuePause = async(id:string):Promise<PauseResolution> =>
  (await api.post<PauseResolution>(path(id)+'/pause/resolve')).data;
export type AgreementAction = { action: 'SUSPEND'; cases?:{referralId:string;revision:string;decision:PauseDecision}[]; revision: number; reason: string } | { action: 'RESUME'; revision: number } | { action: 'VERSION'; version: CollaborationTerms; revision?: number }
  | { action: 'REQUEST_CHANGES'; versionId: string; revision: number; reason: string }
  | { action: 'KEEP_TERMS'; versionId: string; revision: number } | { action: 'ACCEPT_VERSION'; joinInvitation?: true; versionId: string; autonomousAndAuthorized?: true; technicalTermsConfirmed?: true; proposalDirection?: ProposalDirection; fixedFeeCents?: number } | { action: 'REJECT_VERSION'; versionId: string; reason: string } | { action: 'TERMINATE'; cutOff: string; reason: string }
  | { action: 'RESCHEDULE_TERMINATION'; expectedCutOff: string; cutOff: string; reason: string }
  | { action: 'CANCEL_TERMINATION'; expectedCutOff: string; reason: string }
  | { action: 'RESTART'; expectedCutOff: string; version: CollaborationTerms };
export type FinanceAction =
  | { action: 'COLLECT'; snapshotId: string; grossCents: number; eligibleBaseCents: number; serviceBaseCents: number; reference: string; occurredAt: string }
  | { action: 'REFUND'; snapshotId: string; originalId: string; grossCents: number; reference: string; occurredAt: string }
  | { action: 'CORRECT_BASE'; snapshotId: string; serviceBaseCents: number; reason: string }
  | { action: 'REVIEW_CORRECTION'; snapshotId: string; correctionId: string; accept: boolean; reason: string }
  | { action: 'ATTENDANCE'; snapshotId: string; outcome: 'ATTENDED' | 'PATIENT_NO_SHOW'; reason: string }
  | { action: 'SUBMIT_PERIOD'; periodId: string; revision: number }
  | { action: 'ACCEPT_PERIOD'; periodId: string; revision: number; amountCents: number }
  | { action: 'DISPUTE_PERIOD'; periodId: string; revision: number; reason: string }
  | { action: 'ACCEPT_INVOICE'; invoiceId: string }
  | { action: 'CORRECT_INVOICE'; invoiceId: string; reason: string }
  | { action: 'DECLARE_TRANSFER'; invoiceId: string; expectedAvailableCents: number; amountCents: number; reference: string; transferredAt: string }
  | { action: 'CONFIRM_TRANSFER'; transferId: string }
  | { action: 'RECORD_RECEIPT'; invoiceId: string; expectedAvailableCents: number; amountCents: number; reference: string; transferredAt: string }
  | { action: 'DISPUTE_TRANSFER' | 'WITHDRAW_TRANSFER'; transferId: string; reason: string };
const path = (id: string) => `/collaborations/${encodeURIComponent(id)}`;
export interface EligibleReferralAgreement { id: string; name: string; number: number; originShareBps: number; fixedFeeCents?: number | null; validUntil: string | null; scope: string | null }
export const listEligibleAgreements = async (clientId: string, page: number) =>
  (await api.get<Page<EligibleReferralAgreement> & { directoryOnly?: boolean; hasConflicts?: boolean }>('/collaborations/eligible-referrals/' + encodeURIComponent(clientId), { params: { page } })).data;
export const listCollaborations = async (page: number, status?: string): Promise<Page<CollaborationListItem> & { eligibility: Array<{ territory: string; professions: string[] }>; unavailableReason?: 'PSYCHIATRY' | 'PROFESSION_REQUIRED' | null }> => (await api.get('/collaborations', { params: { page, status } })).data;
export const createCollaboration = async (recipientEmail: string, version: CollaborationTerms, commandKey: string): Promise<{ id: string }> => (await api.post('/collaborations', { recipientEmail, version, commandKey })).data;
export async function getCollaboration(id: string): Promise<Collaboration> {
  const { data } = await api.get<Collaboration>(path(id), { params: { terms: 'technical' } });
  // During a rolling deploy the previous API may still return contract-based proposals.
  // Never treat a missing reissue flag as permission to confirm one of them.
  if (!Array.isArray(data.versions) || data.versions.some(version =>
    typeof version.needsReissue !== 'boolean' || !Array.isArray(version.documents)
  )) {
    throw new Error('Las condiciones de colaboración se están actualizando. Vuelve a intentarlo en unos minutos.');
  }
  return data;
}
export const decideCollaboration = async (id: string, action: AgreementAction, commandKey: string): Promise<{ id: string; resolution?:PauseResolution }> => {
  const response = await api.post<{id:string;resolution?:PauseResolution}>(`${path(id)}/decisions`, { ...action, commandKey });
  notifyNetworkChanged();
  return response.data;
};
export const decideFinance = async (id: string, action: FinanceAction, commandKey: string): Promise<{ id: string }> => (await api.post(`${path(id)}/finance`, { ...action, commandKey })).data;
export const listPatients = async (id: string, page: number, versionId?:string): Promise<Page<CollaborationPatient>> => (await api.get(`${path(id)}/patients`, { params: { page, versionId } })).data;
export const listSessions = async (id: string, page: number): Promise<Page<CollaborationSession>> => (await api.get(`${path(id)}/sessions`, { params: { page } })).data;
export const listPeriods = async (id: string, page: number): Promise<Page<CollaborationPeriod>> => (await api.get(`${path(id)}/periods`, { params: { page } })).data;
export const getPeriod = async (id: string, periodId: string, page: number): Promise<CollaborationPeriodDetail> => (await api.get(`${path(id)}/periods/${encodeURIComponent(periodId)}`, { params: { page } })).data;
export const downloadSettlement = async (id: string, periodId: string): Promise<ArrayBuffer> => (await api.get(`${path(id)}/periods/${encodeURIComponent(periodId)}/document`, { responseType: 'arraybuffer' })).data;
export const getInvoiceDefaults = async (id: string): Promise<Pick<CollaborationFiscalMetadata, 'issuerName' | 'issuerTaxId' | 'issuerAddress' | 'recipientName' | 'recipientTaxId' | 'recipientAddress'> & { vatRate: number }> => (await api.get(`${path(id)}/invoice-defaults`)).data;
export const issueInvoice = async (id: string, input: Omit<CollaborationInvoiceInput, 'invoiceNumber' | 'issuedAt'>, commandKey: string) => api.post(`${path(id)}/issued-invoices`, { ...input, commandKey, confirmed: true });
export const getInvoice = async (id: string, invoiceId: string): Promise<CollaborationInvoice & { fiscal: CollaborationFiscalMetadata }> => (await api.get(`${path(id)}/invoices/${encodeURIComponent(invoiceId)}`)).data;
export const downloadInvoice = async (id: string, invoiceId: string): Promise<ArrayBuffer> => (await api.get(`${path(id)}/invoices/${encodeURIComponent(invoiceId)}/document`, { responseType: 'arraybuffer' })).data;
export const downloadVersionPdf = async (id: string, documentId: string): Promise<ArrayBuffer> =>
  (await api.get(`${path(id)}/documents/${encodeURIComponent(documentId)}`, { responseType: 'arraybuffer' })).data;
export async function uploadVersionPdf(id: string, versionId: string, file: UploadAsset, commandKey: string) {
  const fileName = file.fileName || file.name || 'Documento.pdf';
  // Multipart header encodings differ across clients. Preserve the display name in a UTF-8 field.
  const body = await buildMultipartFormData('file', { ...file, fileName: 'documento.pdf' }, { commandKey, fileName }, 'documento');
  await api.post(`${path(id)}/versions/${encodeURIComponent(versionId)}/documents`, body);
}
export const uploadInvoice = async (id: string, metadata: CollaborationInvoiceInput, file: UploadAsset, commandKey: string) => {
  const body = await buildMultipartFormData('file', file, { metadata: JSON.stringify({ ...metadata, commandKey }) });
  return api.post(`${path(id)}/invoices`, body);
};
export const retryNotifications = (id: string) => api.post(`${path(id)}/retry-notifications`);
export const getReferralCandidate = async (versionId: string, clientId: string): Promise<ReferralCandidate> => (await api.get(`/collaborations/referral-versions/${encodeURIComponent(versionId)}`, { params: { clientId } })).data;
export interface NetworkMetricRow {
  partnerId?: string | null;
  role: 'ORIGIN' | 'RECIPIENT'; month: string | null; patients: number; active: number; paused?:number; finished: number; sessions: number;
  generatedCents: number|null; includedCents: number|null; settledCents: number|null; recipientCents: number | null;
}
export interface NetworkMetrics { cases?:Array<NetworkMetricRow & {referralId:string;startedAt:string;patientName?:string}>;partners: Array<{id: string; name: string}>; totals: NetworkMetricRow[]; months: NetworkMetricRow[]; byPartner?: NetworkMetricRow[]; partnerMonths?: NetworkMetricRow[] }
export const getNetworkMetrics = async (params: Record<string, string | undefined>) => (await api.get<NetworkMetrics>('/collaborations/statistics', { params })).data;
export const getConfiguration = async (): Promise<Array<{ territory: string; accrualPolicy: AccrualPolicy }>> => (await api.get('/collaborations/configuration', { params: { terms: 'technical' } })).data;

export const retryIssuedInvoice = (id: string, invoiceId: string) => api.post(`${path(id)}/issued-invoices/${encodeURIComponent(invoiceId)}/retry`);
