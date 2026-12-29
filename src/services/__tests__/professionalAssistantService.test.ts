import { api } from '../api';
import { askAssistant, getAssistantLocalOnly, setAssistantLocalOnly } from '../professionalAssistantService';

jest.mock('../api', () => ({ api: { get: jest.fn(), put: jest.fn(), post: jest.fn() } }));

test('synchronises only the local-only flag and rejects missing or mismatched confirmations', async () => {
  jest.mocked(api.get).mockResolvedValueOnce({data:{localOnly:true}}).mockResolvedValueOnce({data:{}});
  expect(await getAssistantLocalOnly()).toBe(true);
  await expect(getAssistantLocalOnly()).rejects.toThrow();
  jest.mocked(api.put).mockResolvedValue({data:{localOnly:true}});
  await setAssistantLocalOnly(true);
  expect(api.put).toHaveBeenCalledWith('/professional-assistant/privacy', {localOnly:true}, expect.anything());
  await expect(setAssistantLocalOnly(false)).rejects.toThrow();
});

test('keeps only the public capacity tier for a follow-up and discards unknown memory fields', async () => {
  const signal = new AbortController().signal;
  const memory = { goal: 'SUS-11', covered: [], capacityRank: 2 };
  const data = {
    kind: 'guides', text: 'Consulta las plazas.', choices: [],
    sources: [{ id: 'SUS-11', question: '¿Qué plan me conviene?' }],
    memory: { ...memory, history: 'ignored' },
  };
  jest.mocked(api.post).mockResolvedValue({ data });
  const first = await askAssistant('Necesito 22 plazas', [], 'ProfessionalSubscription', signal);
  expect(first.memory).toEqual(memory);
  await askAssistant('¿Me vale Calma?', ['SUS-11'], 'ProfessionalSubscription', signal, false, first.memory);
  expect(api.post).toHaveBeenLastCalledWith('/professional-assistant', {
    question: '¿Me vale Calma?', previous: ['SUS-11'], section: 'SUS', interpretation: 'local', memory,
  }, { signal, timeout: 5000 });
});

test('only sends the current question and public references in automatic mode', async () => {
  const signal = new AbortController().signal;
  const data = { kind: 'guides', text: 'Pasos', choices: [], sources: [], interpreted: true };
  jest.mocked(api.post).mockResolvedValue({ data });
  const result = await askAssistant('¿Dónde?', ['AGE-02'], 'ProfessionalSessions', signal, false, undefined, 'openai-v1');
  expect(result.interpreted).toBe(true);
  expect(api.post).toHaveBeenLastCalledWith('/professional-assistant', {
    question: '¿Dónde?', previous: ['AGE-02'], section: 'AGE', interpretation: 'openai-v1',
  }, { signal, timeout: 5000 });
});
