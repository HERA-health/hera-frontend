import { api } from '../api';
import { askAssistant, getAssistantLocalOnly } from '../professionalAssistantService';

jest.mock('../api', () => ({ api: { get: jest.fn(), post: jest.fn() } }));

test('reads the account preference and rejects an unconfirmed value', async () => {
  jest.mocked(api.get).mockResolvedValueOnce({data:{localOnly:true}}).mockResolvedValueOnce({data:{}});
  expect(await getAssistantLocalOnly()).toBe(true);
  await expect(getAssistantLocalOnly()).rejects.toThrow();
  expect(api.get).toHaveBeenCalledWith('/professional-assistant/privacy', expect.anything());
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
  }, { signal, timeout: 10000 });
});

test('keeps the complete response, facts and navigation when an older server also attaches guide text', async () => {
  const source = { id: 'SUS-11', question: '¿Qué plan me conviene?' };
  const data = { kind: 'generated', text: 'Compara **Calma** con **Crecimiento**.', facts: 'Tienes 4 plazas.', choices: [], sources: [source] };
  jest.mocked(api.post).mockResolvedValueOnce({ data: {
    ...data, sources: [{ ...source, answer: 'Texto de la guía anterior.' }],
  } });
  const result = await askAssistant('¿Cuáles más hay?', [], 'ProfessionalHome', new AbortController().signal);
  expect(result).toEqual(data);
});

test('sends up to five reusable exchanges only with an enabled conversation', async () => {
  const signal = new AbortController().signal;
  const context = Array.from({length:6}, (_, i) => ({question:String(i),answer:'Respuesta ' + i}));
  const data = { kind: 'generated', text: '  Pasos **a seguir**.\n\nTotal 45 €  ', facts: '4 plazas', choices: [], sources: [], exchange:context[5] };
  jest.mocked(api.post).mockResolvedValue({ data });
  const result = await askAssistant('¿Dónde?', ['AGE-02'], 'ProfessionalSessions', signal, false, undefined, 'openai-v2', context);
  expect(result).toEqual(data);
  expect(api.post).toHaveBeenLastCalledWith('/professional-assistant', {
    question: '¿Dónde?', previous: ['AGE-02'], section: 'AGE', interpretation: 'openai-v2', context:context.slice(1),
  }, { signal, timeout: 10000 });
  await askAssistant('Otra', [], 'ProfessionalHome', signal, false, undefined, 'local', context);
  expect(jest.mocked(api.post).mock.calls.at(-1)?.[1]).not.toHaveProperty('context');
});

test('distinguishes an unavailable history from a new conversation without sending the omitted turn', async () => {
  const signal = new AbortController().signal;
  jest.mocked(api.post).mockResolvedValue({data:{kind:'generated',text:'Sin historial',choices:[],sources:[]}});
  for (const context of [[], null]) {
    await askAssistant('¿Me lo recuerdas?', [], 'ProfessionalHome', signal, false, undefined, 'openai-v2', context);
    expect(api.post).toHaveBeenLastCalledWith('/professional-assistant', {
      question:'¿Me lo recuerdas?', previous:[], section:'INI', interpretation:'openai-v2',
      ...(context === null && { historyUnavailable:true }),
    }, {signal, timeout:10000});
  }
});
