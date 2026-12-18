import api from './api';

const base = '/questionnaire/continuity';
export type ContinuityOption = 'DIRECTORY' | 'QUESTIONNAIRE' | 'ADVICE';
export interface ContinuityCase {
  id: string;
  kind: 'INITIAL' | 'CONTINUITY' | 'PATIENT';
  status: 'PENDING' | 'OFFERED' | 'SELECTED' | 'ATTENDED' | 'WITHDRAWN';
  previousName: string;
  previousId: string;
  revision: number;
  option?: ContinuityOption | null;
  createdAt: string;
  closedAt: string | null;
  message: string | null;
  internal?: { reason?: string; notes?: string; appointments?: Array<{id:string;date:string}> } | null;
  effectiveAt?: string | null;
  selectedSpecialistId?: string | null;
  selectedName?: string;
  appointment?: { date: string; status: 'PENDING' | 'CONFIRMED'; type: 'VIDEO_CALL' | 'IN_PERSON' | 'PHONE_CALL' };
  assignedTo?: string | null;
  adviceId?: string | null;
  deliveryStates?: string[];
  events: {
    action: string;
    createdAt: string;
    option?: ContinuityOption;
    message?: string;
    actor?: string;
  }[];
}
export type Start = {
  kind: 'INITIAL' | 'CONTINUITY' | 'PATIENT';
  reason?: string;
  notes?: string;
  message?: string;
  sessionId?: string;
  effectiveAt?: string;
  expectedRefundCents?: number;
};
export type Decision =
  | { action: 'CLAIM' | 'WITHDRAW' | 'RETRY' }
  | { action: 'OFFER'; message: string }
  | { action: 'SELECT'; specialistId: string }
  | { action: 'CHOOSE'; option: ContinuityOption };
const endpoint = (admin: boolean) => base + (admin ? '/admin' : '');
export const listCases = async (admin: boolean, page = 0, view: 'open' | 'closed' = 'open') =>
  (await api.get<{ items: ContinuityCase[]; hasMore: boolean }>(endpoint(admin), { params: { page, view } }))
    .data;
export const readCase = async (admin: boolean, id: string) =>
  (await api.get<ContinuityCase>(endpoint(admin) + '/' + encodeURIComponent(id))).data;
export const sources = async () =>
  (await api.get<{ clientId: string; specialistId: string; name: string }[]>(base + '/sources')).data;
export const eligible = async (clientId: string, sessionId?: string) =>
  (
    await api.get<{ available: boolean; specialistId?: string }>(
      base + '/eligibility/' + encodeURIComponent(clientId),
      { params: { sessionId } },
    )
  ).data;
export const start = async (clientId: string, specialistId: string, values: Start, key: string) =>
  (
    await api.post<{ id: string }>(
      base + '/' + encodeURIComponent(clientId) + '/' + encodeURIComponent(specialistId) + '/start',
      { ...values, commandKey: key },
    )
  ).data;
export const decide = async (admin: boolean, c: ContinuityCase, values: Decision, key: string) =>
  (
    await api.post<ContinuityCase>(endpoint(admin) + '/' + encodeURIComponent(c.id) + '/decisions', {
      ...values,
      revision: c.revision,
      commandKey: key,
    })
  ).data;
