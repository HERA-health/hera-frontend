import { z } from 'zod';
import { api } from './api';

const guideId = z.string().regex(/^[A-Z]{3}-\d{2}$/);
const source = z.object({ id: guideId, question: z.string(), answer: z.string().optional() });
const responseSchema = z.object({
  kind: z.enum(['guides','generated','unavailable','clarify','unknown','privacy']),
  text: z.string().min(1), facts: z.string().min(1).optional(),
  sources: z.array(source).max(3), choices: z.array(source).max(3),
  protected: z.literal(true).optional(),
  exchange: z.object({ question: z.string().min(1).max(600), answer: z.string().min(1).max(2400) }).optional(),
  topicId: guideId.optional(),
  memory: z.object({ goal: guideId, covered: z.array(guideId).max(4), capacityRank: z.number().int().min(1).max(3).optional() }).optional(),
});
export type AssistantAnswer = z.infer<typeof responseSchema>;

const privacyResponse = z.object({ localOnly: z.boolean() });
const preferenceUrl = '/professional-assistant/privacy';

export async function getAssistantLocalOnly() {
  const { data } = await api.get<unknown>(preferenceUrl, { timeout: 1800 });
  return privacyResponse.parse(data).localOnly;
}

const sections: Record<string, string> = {
  ProfessionalHome: 'INI', ProfessionalClients: 'PAC', ClientProfile: 'PAC', ProfessionalSessions: 'AGE',
  ProfessionalAvailability: 'DIS', ProfessionalProfile: 'PER', ProfessionalTariffs: 'SER',
  ProfessionalClinicWorkspace: 'CLI', ProfessionalClinicPatientDetail: 'CLI', ProfessionalPayments: 'COB',
  ProfessionalBilling: 'FAC', CreateInvoice: 'FAC', ProfessionalDashboard: 'EST', ProfessionalSubscription: 'SUS',
  Collaborations: 'RED', Referrals: 'RED', HeraCommissions: 'COM', ProfessionalHelp: 'AYU',
};
export async function askAssistant(question: string, previous: string[], route: string, signal: AbortSignal,
  previousWasClarification = false, memory?: AssistantAnswer['memory'], interpretation: 'local' | 'openai-v2' = 'local',
  context: NonNullable<AssistantAnswer['exchange']>[] | null = []) {
  const { data } = await api.post<unknown>('/professional-assistant', {
    question, previous, interpretation, section: sections[route], ...(previousWasClarification && { previousWasClarification }),
    ...(memory && { memory }),
    ...(interpretation === 'openai-v2' && context === null && { historyUnavailable: true }),
    ...(interpretation === 'openai-v2' && context?.length && { context: context.slice(-5) }),
  }, { signal, timeout: 10000 });
  return responseSchema.parse(data);
}
