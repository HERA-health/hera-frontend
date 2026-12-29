import React, { useState } from 'react';
import { fireEvent, render, waitFor, within } from '@testing-library/react-native';
import { Modal } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AssistantButton, AssistantHost } from '../AssistantButton';
import { ProfessionalTopBar } from '../ProfessionalTopBar';
import { UpdateDialog } from '../../updates/UpdateDialog';
import { askAssistant, getAssistantLocalOnly, setAssistantLocalOnly } from '../../../services/professionalAssistantService';
import { ProfessionalWorkspaceProvider } from '../../../contexts/ProfessionalWorkspaceContext';
import { acceptLegalDocuments, dismissLegalNotice, type LegalNotice } from '../../../services/legalService';

const mockNavigate = jest.fn();
let mockOptionalFeatures = true;
jest.mock('../../../config/sessionPayments', () => ({ get SESSION_PAYMENTS_VISIBLE() { return mockOptionalFeatures; } }));
jest.mock('../../../config/resources', () => ({ get RESOURCES_VISIBLE() { return mockOptionalFeatures; } }));
jest.mock('../../../services/professionalAssistantService', () => ({
  askAssistant: jest.fn(), getAssistantLocalOnly: jest.fn(), setAssistantLocalOnly: jest.fn(),
}));
const mockDispatch = jest.fn();
const mockRefreshAttention = jest.fn();
const mockRefreshProfile = jest.fn();
const mockSetFloatingAssistantVisible = jest.fn();
const mockNetwork = {
  items: [] as import('../../../services/networkAttention').NetworkNotice[], seen:'', failed:false,
  markSeen:jest.fn(), refresh:jest.fn(),
};
let mockWorkspace = {
  floatingAssistantVisible: true,
  setFloatingAssistantVisible: mockSetFloatingAssistantVisible,
  network: mockNetwork,
  homeData: { pendingRequests: { total: 0 }, draftInvoices: 0, automation: null },
  homeStatus: 'ready', supportStatus: 'ready', unreadSupport: 0,
  refreshAttention: mockRefreshAttention,
  legalNotices: { items: [] as LegalNotice[], onDismissed: (_id: string) => {} },
};
const sentNotice: LegalNotice = {
  id: 'terms-update', documentKey: 'TERMS_OF_SERVICE', version: '2026-10-29',
  title: 'Términos y condiciones de HERA', summary: 'Un procedimiento más sencillo para futuras actualizaciones.',
  kind: 'EXPLICIT', requiresExplicitAcceptance: true,
  notifiedAt: '2026-11-01T12:00:00Z', appliesAt: '2026-11-17T12:00:00Z',
};

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: mockNavigate, dispatch: mockDispatch }),
  CommonActions: { navigate: (payload: unknown) => ({ type: 'NAVIGATE', payload }) },
}));
let mockDisplayName = 'Profesional Prueba';
let mockAccount = 'pro-ficticio';
jest.mock('../../../contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: mockAccount, type: 'professional', name: mockDisplayName }, logout: jest.fn() }) }));
jest.mock('../../../contexts/ThemeContext', () => ({ useTheme: () => ({ theme: require('../../../constants/theme').lightTheme, mode: 'light', setMode: jest.fn() }) }));
jest.mock('../../../contexts/ProfessionalWorkspaceContext', () => {
  const React = jest.requireActual<typeof import('react')>('react');
  const Context = React.createContext<typeof mockWorkspace | undefined>(undefined);
  return {
    useProfessionalWorkspace: () => React.useContext(Context) ?? mockWorkspace,
    ProfessionalWorkspaceProvider: ({ children, legalNotices }: { children: React.ReactNode; legalNotices: typeof mockWorkspace.legalNotices }) => (
      <Context.Provider value={{ ...mockWorkspace, legalNotices }}>{children}</Context.Provider>
    ),
  };
});
jest.mock('../../../contexts/ProfileCompletionContext', () => ({ useProfileCompletion: () => ({ snapshot: { role: 'PROFESSIONAL', items: [] }, status: 'ready', refresh: mockRefreshProfile }) }));
jest.mock('../../../services/legalService', () => ({ dismissLegalNotice: jest.fn(), acceptLegalDocuments: jest.fn() }));
jest.mock('../../../services/professionalWorkspaceAnalytics', () => ({ trackProfessionalWorkspaceEvent: jest.fn() }));
jest.mock('../../onboarding/professionalTourContext', () => ({ useOptionalProfessionalTour: () => null }));
jest.mock('../../onboarding/TourTarget', () => ({ TourTarget: ({ children }: { children: React.ReactNode }) => children }));
jest.mock('../ProfessionalQuickSearch', () => ({ ProfessionalQuickSearch: () => null }));

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(askAssistant).mockReset();
  mockAccount = 'pro-ficticio';
  const preferences = new Map<string, string>();
  const objections = new Set<string>();
  jest.mocked(getAssistantLocalOnly).mockImplementation(async () => objections.has(mockAccount));
  jest.mocked(setAssistantLocalOnly).mockImplementation(async localOnly => {
    if (localOnly) objections.add(mockAccount);
    else objections.delete(mockAccount);
  });
  jest.mocked(AsyncStorage.getItem).mockImplementation(async key => preferences.get(key) ?? null);
  jest.mocked(AsyncStorage.setItem).mockImplementation(async (key, value) => { preferences.set(key, value); });
  jest.mocked(AsyncStorage.removeItem).mockImplementation(async key => { preferences.delete(key); });
  mockDisplayName = 'Profesional Prueba';
  mockOptionalFeatures = true;
  mockNetwork.items = [];
  mockWorkspace = {
    ...mockWorkspace,
    floatingAssistantVisible: true,
    legalNotices: { items: [], onDismissed: jest.fn() },
    homeData: { ...mockWorkspace.homeData, pendingRequests: { total: 0 } },
    unreadSupport: 0,
  };
});

function workspaceBar(currentRoute = 'ProfessionalHome', sidebar?: 'collapsed' | 'expanded') {
  return (
    <AssistantHost currentRoute={currentRoute}>
      {sidebar && <AssistantButton placement="sidebar" iconOnly={sidebar === 'collapsed'} />}
      <ProfessionalTopBar currentRoute={currentRoute} onOpenMobileSidebar={jest.fn()} />
      {sidebar && <AssistantButton placement="floating" />}
    </AssistantHost>
  );
}

test('desktop has two assistant entries and the floating one can be hidden and restored in Appearance', () => {
  const dimensions = jest.spyOn(require('react-native'), 'useWindowDimensions')
    .mockReturnValue({ width: 1366, height: 660, scale: 1, fontScale: 1 });
  try {
    const view = render(workspaceBar('ProfessionalHome', 'expanded'));
    expect(view.queryByLabelText('Abrir el Asistente HERA')).toBeNull();
    expect(view.getByText('Asistente HERA')).toBeTruthy();
    fireEvent.press(view.getByLabelText('Abrir el Asistente HERA flotante'));
    expect(view.getByLabelText('Pregunta para el Asistente HERA')).toBeTruthy();
    fireEvent.press(view.getByLabelText('Cerrar el Asistente HERA'));
    fireEvent.press(view.getByLabelText('Ocultar botón flotante del Asistente HERA'));
    expect(mockSetFloatingAssistantVisible).toHaveBeenCalledWith(false);
    mockWorkspace.floatingAssistantVisible = false;
    view.rerender(workspaceBar('ProfessionalHome', 'collapsed'));
    expect(view.queryByLabelText('Abrir el Asistente HERA flotante')).toBeNull();
    expect(view.queryByText('Asistente HERA')).toBeNull();
    fireEvent.press(view.getByLabelText('Asistente HERA'));
    expect(view.getByLabelText('Pregunta para el Asistente HERA')).toBeTruthy();
    fireEvent.press(view.getByLabelText('Cerrar el Asistente HERA'));
    fireEvent.press(view.getByLabelText('Abrir menú de usuario'));
    fireEvent.press(view.getByText('Mostrar botón flotante'));
    expect(mockSetFloatingAssistantVisible).toHaveBeenCalledWith(true);
    expect(askAssistant).not.toHaveBeenCalled();
  } finally {
    dimensions.mockRestore();
  }
});

test('keeps the draft when the launcher changes on resize and clears it on navigation', () => {
  const dimensions = jest.spyOn(require('react-native'), 'useWindowDimensions')
    .mockReturnValue({ width: 390, height: 844, scale: 1, fontScale: 1 });
  try {
    const view = render(workspaceBar());
    fireEvent.press(view.getByLabelText('Abrir el Asistente HERA'));
    fireEvent.changeText(view.getByLabelText('Pregunta para el Asistente HERA'), 'Cómo configuro mi horario');
    dimensions.mockReturnValue({ width: 1366, height: 660, scale: 1, fontScale: 1 });
    view.rerender(workspaceBar('ProfessionalHome', 'expanded'));
    expect(view.getByDisplayValue('Cómo configuro mi horario')).toBeTruthy();
    view.rerender(workspaceBar('ProfessionalSessions', 'expanded'));
    expect(view.queryByLabelText('Pregunta para el Asistente HERA')).toBeNull();
  } finally {
    dimensions.mockRestore();
  }
});

test('links each network task to its own screen and displays one pending count', () => {
  mockNetwork.items = [
    {kind:'REFERRAL',id:'case-id',date:'2026-12-19T13:00:00.000Z',professional:'Ana'},
    {kind:'AGREEMENT',id:'red-link',date:'2026-12-18T10:00:00.000Z',professional:'María'},
  ];
  const view = render(<ProfessionalTopBar currentRoute="ProfessionalHome" onOpenMobileSidebar={jest.fn()} />);
  fireEvent.press(view.getByLabelText('Centro de atención'));
  expect(view.getByText('2 elementos pendientes')).toBeTruthy();
  expect(view.getByText(/Ana · /)).toBeTruthy();
  expect(mockNetwork.markSeen).toHaveBeenCalledWith(mockNetwork.items[0].date);
  fireEvent.press(view.getByText('Nueva derivación'));
  expect(mockNavigate).toHaveBeenCalledWith('Referrals',{id:'case-id'});
  fireEvent.press(view.getByLabelText('Centro de atención'));
  fireEvent.press(view.getByText('Acuerdo pendiente de aceptación'));
  expect(mockNavigate).toHaveBeenCalledWith('Collaborations',{id:'red-link'});
});

test('opens my subscription from the account menu', () => {
  const view = render(<ProfessionalTopBar currentRoute="ProfessionalHome" onOpenMobileSidebar={jest.fn()} />);
  fireEvent.press(view.getByLabelText('Abrir menú de usuario'));
  fireEvent.press(view.getByText('Mi suscripción'));
  expect(mockDispatch).toHaveBeenCalledWith({ type: 'NAVIGATE', payload: { name: 'ProfessionalSubscription', pop: true } });
  expect(view.queryByText('Mi suscripción')).toBeNull();
});

test.each([
  ['¿Cómo creo un nuevo paciente?', 'PAC-01', 'Abrir nuevo paciente', 'ProfessionalClients', { openCreatePatient: true }],
  ['¿Cómo bloqueo vacaciones?', 'DIS-03', 'Abrir Disponibilidad', 'ProfessionalAvailability', undefined],
  ['¿Cómo cambio el precio de una sesión?', 'SER-01', 'Abrir Servicios y bonos', 'ProfessionalTariffs', undefined],
] as const)('opens Asistente HERA from the header and follows the guide for %s', async (question, id, label, name, params) => {
  jest.mocked(askAssistant).mockResolvedValueOnce({kind:'guides', text:'Instrucciones del catálogo.', sources:[{id,question}], choices:[]});
  const view = render(workspaceBar());
  fireEvent.press(view.getByLabelText('Abrir el Asistente HERA'));
  expect(view.getByRole('header', { name: 'Asistente HERA' })).toBeTruthy();
  fireEvent.press(view.getByText(question));
  expect(await view.findByText('Instrucciones del catálogo.')).toBeTruthy();
  expect(view.queryByText('Ayuda de HERA')).toBeNull();
  expect(askAssistant).toHaveBeenCalledWith(question, [], 'ProfessionalHome', expect.anything(), false, undefined, 'openai-v1');
  fireEvent.press(view.getByText(label));
  expect(mockDispatch).toHaveBeenCalledWith({type:'NAVIGATE', payload:{name, params, pop:true}});
  expect(view.queryByLabelText('Pregunta para el Asistente HERA')).toBeNull();
});

test.each(['', 'Dra. Ejemplo', 'Clínica Ejemplo', 'ejemplo@example.invalid', 'Equipo HERA'])('uses a neutral greeting for %s', async name => {
  mockDisplayName = name;
  const view = render(workspaceBar());
  fireEvent.press(view.getByLabelText('Abrir el Asistente HERA'));
  expect(view.getByText('¡Hola! ¿En qué puedo ayudarte hoy?')).toBeTruthy();
  await waitFor(() => expect(view.getByLabelText('Solo HERA')).toBeEnabled());
  expect(askAssistant).not.toHaveBeenCalled();
});

test.each(['header', 'updates'])('personalises the chat locally from %s and keeps only public path IDs', async entry => {
  mockDisplayName = 'Hera';
  const view = render(entry === 'header'
    ? workspaceBar()
    : <UpdateDialog items={[{
      id:'chat', title:'Asistente', summary:'Conoce el asistente', alt:'Asistente', image:'chat.png',
      target:'assistant', publishedAt:'2026-01-01T00:00:00Z', unread:false,
    }]} onClose={jest.fn()} />);
  fireEvent.press(entry === 'header' ? view.getByLabelText('Abrir el Asistente HERA') : view.getByText('Abrir el Asistente HERA'));
  expect(view.getByText('¡Hola, Hera! ¿En qué puedo ayudarte hoy?')).toBeTruthy();
  const memory = {goal:'PER-14', covered:['PER-08']};
  jest.mocked(askAssistant)
    .mockResolvedValueOnce({kind:'generated', text:'Puedes empezar por el directorio.', sources:[{id:'PER-14',question:'Visibilidad'}],choices:[]})
    .mockResolvedValueOnce({kind:'guides', text:'Copia tu enlace.', sources:[{id:'PER-08',question:'Enlace',answer:'Todos los pasos del enlace.'}], choices:[], memory})
    .mockResolvedValueOnce({kind:'privacy', text:'Omite los datos privados.', sources:[], choices:[]})
    .mockResolvedValueOnce({kind:'guides', text:'¡De nada!', sources:[], choices:[]});
  const send = (q: string) => {
    fireEvent.changeText(view.getByLabelText('Pregunta para el Asistente HERA'), q);
    fireEvent.press(view.getByLabelText('Enviar pregunta'));
  };
  send('Cómo consigo nuevos pacientes');
  await view.findByText('Hera, puedes empezar por el directorio.');
  send('¿Y ahora?');
  fireEvent.press(await view.findByText('Ver guía completa'));
  expect(view.getByText('Todos los pasos del enlace.')).toBeTruthy();
  send('prueba@example.invalid');
  await view.findByText('Omite los datos privados.');
  send('gracias');
  await view.findByText('¡De nada, Hera!');
  const calls = jest.mocked(askAssistant).mock.calls;
  expect(calls.map(args => args[5])).toEqual([undefined, undefined, memory, undefined]);
  expect(calls[3][1]).toEqual([]);
  expect(JSON.stringify(calls)).not.toContain('Hera');
});

test('opens ready to send with a visible notice and remembers local-only per account across chats', async () => {
  const view = render(workspaceBar());
  const press = (label: string) => fireEvent.press(view.getByText(label));
  const open = () => fireEvent.press(view.getByLabelText('Abrir el Asistente HERA'));
  open();
  expect(view.getByText(/La IA de OpenAI puede recibir tu pregunta/)).toBeTruthy();
  expect(view.queryByText('Activar para este chat')).toBeNull();
  fireEvent.changeText(view.getByLabelText('Pregunta para el Asistente HERA'), '¿Cómo bloqueo vacaciones?');
  expect(askAssistant).not.toHaveBeenCalled();
  jest.mocked(askAssistant)
    .mockResolvedValueOnce({kind:'guides', text:'Selección remota', interpreted:true, sources:[], choices:[]})
    .mockResolvedValueOnce({kind:'guides', text:'Guía local', sources:[], choices:[]});
  fireEvent.press(view.getByLabelText('Enviar pregunta'));
  await view.findByText('Selección remota');
  expect(jest.mocked(askAssistant).mock.calls[0][6]).toBe('openai-v1');
  expect(AsyncStorage.setItem).not.toHaveBeenCalled();
  press('Privacidad del chat');
  expect(view.getByText(/pregunta actual/)).toBeTruthy();
  press('Volver al chat');
  fireEvent(view.getByLabelText('Solo HERA'), 'valueChange', true);
  await view.findByText(/HERA responde sin usar OpenAI/);
  expect(AsyncStorage.setItem).toHaveBeenCalledWith('hera_assistant_local_pro-ficticio', 'local');
  await waitFor(() => expect(setAssistantLocalOnly).toHaveBeenCalledWith(true));
  expect(AsyncStorage.removeItem).toHaveBeenCalledWith('hera_assistant_local_pro-ficticio');
  fireEvent.press(view.getByLabelText('Cerrar el Asistente HERA'));
  open();
  expect(view.queryByText('Selección remota')).toBeNull();
  fireEvent.changeText(view.getByLabelText('Pregunta para el Asistente HERA'), '¿Cómo creo un nuevo paciente?');
  fireEvent.press(view.getByLabelText('Enviar pregunta'));
  await view.findByText('Guía local');
  expect(jest.mocked(askAssistant).mock.calls[1][6]).toBe('local');
  await view.findByText(/HERA responde sin usar OpenAI/);
  fireEvent.press(view.getByLabelText('Cerrar el Asistente HERA'));
  mockAccount = 'otra-cuenta';
  view.rerender(workspaceBar());
  open();
  await waitFor(() => expect(view.getByLabelText('Solo HERA')).toBeEnabled());
  expect(view.getByText(/La IA de OpenAI/)).toBeTruthy();
  expect(AsyncStorage.getItem).toHaveBeenCalledWith('hera_assistant_local_otra-cuenta');
});

test('a quick suggestion cannot bypass an objection made on another device', async () => {
  jest.mocked(getAssistantLocalOnly).mockResolvedValueOnce(true);
  jest.mocked(askAssistant).mockResolvedValueOnce({kind:'guides', text:'Local', sources:[], choices:[]});
  const view = render(workspaceBar());
  fireEvent.press(view.getByLabelText('Abrir el Asistente HERA'));
  fireEvent.press(view.getByText('¿Cómo bloqueo vacaciones?'));
  await view.findByText('Local');
  expect(jest.mocked(askAssistant).mock.calls[0][6]).toBe('local');
  expect(setAssistantLocalOnly).not.toHaveBeenCalled();
});

test('a quick suggestion cannot bypass a failed initial privacy check', async () => {
  jest.mocked(AsyncStorage.getItem).mockRejectedValueOnce(new Error('unavailable'));
  jest.mocked(askAssistant).mockResolvedValueOnce({kind:'guides', text:'Local', sources:[], choices:[]});
  const view = render(workspaceBar());
  fireEvent.press(view.getByLabelText('Abrir el Asistente HERA'));
  fireEvent.press(view.getByText('¿Cómo bloqueo vacaciones?'));
  await view.findByText('Local');
  expect(jest.mocked(askAssistant).mock.calls[0][6]).toBe('local');
  expect(view.getByRole('alert')).toHaveTextContent(/Usaremos solo HERA/);
});

test('rechecks before sending and uses HERA on storage errors or opt-out in another tab', async () => {
  const view = render(workspaceBar());
  fireEvent.press(view.getByLabelText('Abrir el Asistente HERA'));
  await waitFor(() => expect(view.getByLabelText('Solo HERA')).toBeEnabled());
  jest.mocked(AsyncStorage.getItem).mockRejectedValueOnce(new Error('unavailable'));
  jest.mocked(askAssistant)
    .mockResolvedValueOnce({kind:'guides', text:'Local 1', sources:[], choices:[]})
    .mockResolvedValueOnce({kind:'guides', text:'Local 2', sources:[], choices:[]});
  fireEvent.press(view.getByText('¿Cómo bloqueo vacaciones?'));
  await view.findByText('Local 1');
  expect(view.getByRole('alert')).toHaveTextContent(/Usaremos solo HERA/);
  fireEvent.press(view.getByText('Guardar Solo HERA en mi cuenta'));
  await waitFor(() => expect(view.getByLabelText('Solo HERA')).toBeEnabled());
  fireEvent(view.getByLabelText('Solo HERA'), 'valueChange', false);
  await view.findByText(/La IA de OpenAI/);
  await AsyncStorage.setItem('hera_assistant_local_pro-ficticio','local');
  fireEvent.changeText(view.getByLabelText('Pregunta para el Asistente HERA'), '¿Y mañana?');
  fireEvent.press(view.getByLabelText('Enviar pregunta'));
  await view.findByText('Local 2');
  expect(jest.mocked(askAssistant).mock.calls.map(call => call[6])).toEqual(['local','local']);
});

test('keeps the session local when saving fails and permits switching back after recovery', async () => {
  mockAccount = 'sin-almacenamiento';
  const view = render(workspaceBar());
  fireEvent.press(view.getByLabelText('Abrir el Asistente HERA'));
  await waitFor(() => expect(view.getByLabelText('Solo HERA')).toBeEnabled());
  jest.mocked(setAssistantLocalOnly).mockRejectedValueOnce(new Error('unavailable'));
  fireEvent(view.getByLabelText('Solo HERA'), 'valueChange', true);
  await view.findByRole('alert');
  fireEvent.press(view.getByLabelText('Cerrar el Asistente HERA'));
  fireEvent.press(view.getByLabelText('Abrir el Asistente HERA'));
  await view.findByText(/HERA responde sin usar OpenAI/);
  fireEvent.press(view.getByText('Guardar Solo HERA en mi cuenta'));
  await waitFor(() => expect(view.getByLabelText('Solo HERA')).toBeEnabled());
  expect(setAssistantLocalOnly).toHaveBeenLastCalledWith(true);
  fireEvent(view.getByLabelText('Solo HERA'), 'valueChange', false);
  await view.findByText(/La IA de OpenAI/);
  expect(setAssistantLocalOnly).toHaveBeenLastCalledWith(false);
  expect(AsyncStorage.removeItem).toHaveBeenCalledWith('hera_assistant_local_sin-almacenamiento');
});

test('greets locally, passes only topic IDs, groups links and resets after a private question', async () => {
  mockDisplayName = '  María-José Ejemplo  ';
  const sources = ['RED-14','RED-01','RED-15'].map(id => ({ id, question: 'Título de la guía ' + id }));
  jest.mocked(askAssistant)
    .mockResolvedValueOnce({ kind:'guides', text:'**Cobro**\nPasos del acuerdo.', sources, choices:[] })
    .mockResolvedValueOnce({ kind:'privacy', text:'Omite los datos de contacto.', sources:[], choices:[] })
    .mockResolvedValueOnce({ kind:'guides', text:'Abre Colaboradores.', sources:[sources[0]], choices:[] });
  const view = render(workspaceBar('Referrals'));
  fireEvent.press(view.getByLabelText('Abrir el Asistente HERA'));
  expect(view.getByText('¡Hola, María-José! ¿En qué puedo ayudarte hoy?')).toBeTruthy();
  const ask = (text: string) => {
    fireEvent.changeText(view.getByLabelText('Pregunta para el Asistente HERA'), text);
    fireEvent.press(view.getByLabelText('Enviar pregunta'));
  };
  ask('¿Cómo funciona una colaboración?');
  await view.findByText('Cobro');
  expect(view.queryByText(/María-José|Título de la guía/)).toBeNull();
  expect(view.getAllByText('Abrir Colaboradores')).toHaveLength(1);
  expect(view.getByText('Abrir Derivaciones')).toBeTruthy();
  ask('ejemplo@example.invalid');
  await view.findByText('Omite los datos de contacto.');
  expect(view.queryByText('ejemplo@example.invalid')).toBeNull();
  ask('¿Quién factura en una colaboración?');
  await view.findByText('Abre Colaboradores.');
  expect(jest.mocked(askAssistant).mock.calls.map(args => args[1])).toEqual([[], ['RED-14','RED-01','RED-15'], []]);
  expect(JSON.stringify(jest.mocked(askAssistant).mock.calls)).not.toContain('María-José');
  fireEvent.press(view.getAllByText('Abrir Colaboradores')[1]);
  expect(mockNavigate).toHaveBeenCalledWith('Collaborations');
});

test('keeps only the public topic across a fallback and opens the subscription screen', async () => {
  const plan = { id: 'SUS-01', question: '¿Qué plan tengo?' };
  jest.mocked(askAssistant)
    .mockResolvedValueOnce({ kind: 'unknown', text: 'Comprueba tus solicitudes.', topicId: plan.id, sources: [], choices: [] })
    .mockResolvedValueOnce({ kind: 'guides', text: 'Tu plan actual es **Calma**.', sources: [plan], choices: [] })
    .mockResolvedValueOnce({ kind: 'guides', text: 'Pulsa Cambiar plan.', sources: [{ id: 'SUS-02', question: '¿Cómo cambio de plan?' }], choices: [] });
  const view = render(workspaceBar('Collaborations'));
  const ask = (text: string) => {
    fireEvent.changeText(view.getByLabelText('Pregunta para el Asistente HERA'), text);
    fireEvent.press(view.getByLabelText('Enviar pregunta'));
  };
  fireEvent.press(view.getByLabelText('Abrir el Asistente HERA'));
  ask('Mi factura de la suscripción');
  await view.findByText('Comprueba tus solicitudes.');
  expect(view.getByText('Ver mi suscripción')).toBeTruthy();
  ask('la que tengo yo');
  expect(await view.findByText('Calma')).toBeTruthy();
  expect(askAssistant).toHaveBeenLastCalledWith('la que tengo yo', [plan.id], 'Collaborations', expect.anything(), false, undefined, 'openai-v1');
  ask('y cómo lo cambio');
  await view.findByText('Pulsa Cambiar plan.');
  expect(askAssistant).toHaveBeenLastCalledWith('y cómo lo cambio', [plan.id], 'Collaborations', expect.anything(), false, undefined, 'openai-v1');
  fireEvent.press(view.getAllByText('Ver mi suscripción')[2]);
  expect(mockDispatch).toHaveBeenCalledWith({type:'NAVIGATE', payload:{name:'ProfessionalSubscription', pop:true}});
  fireEvent.press(view.getByLabelText('Abrir el Asistente HERA'));
  await waitFor(() => expect(view.getByLabelText('Solo HERA')).toBeEnabled());
  expect(view.queryByText('Calma')).toBeNull();
});

test('preserves a failed question for retry, clarifies and clears the conversation on close', async () => {
  const question = '¿Me devuelven el dinero?';
  const option = {id:'SER-14',question:'¿Era un bono?'};
  jest.mocked(askAssistant).mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce({kind:'clarify', text:'Aclara el tipo de pago.', choices:[option], sources:[]})
    .mockResolvedValueOnce({kind:'generated', text:'Revisa los movimientos del bono.', choices:[], sources:[{...option,answer:"Texto original para cotejar."}]});
  const view = render(workspaceBar());
  fireEvent.press(view.getByLabelText('Abrir el Asistente HERA'));
  fireEvent.changeText(view.getByLabelText('Pregunta para el Asistente HERA'), question);
  fireEvent.press(view.getByLabelText('Enviar pregunta'));
  const retry = await view.findByText('Reintentar');
  expect(view.getByRole('alert')).toHaveTextContent(/Puedes volver a intentarlo o pulsar «Solicitar ayuda»\.$/);
  expect(within(view.getByRole('alert')).getByText('Solicitar ayuda')).toHaveStyle({ fontFamily: 'HeraSans-Bold' });
  fireEvent.changeText(view.getByLabelText('Pregunta para el Asistente HERA'), 'Mi siguiente pregunta');
  fireEvent.press(retry);
  fireEvent.press(await view.findByText(option.question));
  expect(await view.findByText('Revisa los movimientos del bono.')).toBeTruthy();
  expect(view.queryByText('Respuesta generada')).toBeNull();
  expect(view.queryByText('Ver los pasos de HERA')).toBeNull();
  expect(view.queryByText('Ver guía completa')).toBeNull();
  expect(view.queryByText('Texto original para cotejar.')).toBeNull();
  expect(askAssistant).toHaveBeenLastCalledWith(option.question, [option.id], 'ProfessionalHome', expect.anything(), true, undefined, 'openai-v1');
  expect(view.getByDisplayValue('Mi siguiente pregunta')).toBeTruthy();
  fireEvent.press(view.getByLabelText('Cerrar el Asistente HERA'));
  fireEvent.press(view.getByLabelText('Abrir el Asistente HERA'));
  await waitFor(() => expect(view.getByLabelText('Solo HERA')).toBeEnabled());
  expect(view.queryByText(question)).toBeNull();
});

test('keeps the session price topic without repeating the generated instructions', async () => {
  const price = '¿Cómo cambio el precio de una sesión?';
  const followUp = 'Y como la hago gratuita?';
  jest.mocked(askAssistant)
    .mockResolvedValueOnce({kind:'generated', text:'Pulsa **Editar** en el servicio.', choices:[],
      sources:[{id:'SER-01',question:price,answer:'En el servicio, pulsa **Editar**.'}]})
    .mockResolvedValueOnce({kind:'guides', text:'Elige **Tarifa privada** e indica 0 €.', choices:[],
      sources:[{id:'SER-17',question:'¿Cómo hago una sesión gratuita?'}]});
  const view = render(workspaceBar());
  fireEvent.press(view.getByLabelText('Abrir el Asistente HERA'));
  fireEvent.press(view.getByText(price));
  await view.findByText('Pulsa Editar en el servicio.');
  expect(view.queryByText('Respuesta generada')).toBeNull();
  expect(view.queryByText(/Ver (?:los pasos de HERA|guía completa)/)).toBeNull();
  expect(view.getByText(/La IA de OpenAI.*No incluyas datos personales ni clínicos/)).toBeTruthy();
  fireEvent.changeText(view.getByLabelText('Pregunta para el Asistente HERA'), followUp);
  fireEvent.press(view.getByLabelText('Enviar pregunta'));
  expect(await view.findByText('Tarifa privada')).toHaveStyle({fontFamily:'HeraSans-Bold'});
  expect(askAssistant).toHaveBeenLastCalledWith(followUp, ['SER-01'], 'ProfessionalHome', expect.anything(), false, undefined, 'openai-v1');
  expect(view.queryByText('Ver mi suscripción')).toBeNull();
  fireEvent.press(view.getAllByText('Abrir Servicios y bonos')[1]);
  expect(mockDispatch).toHaveBeenCalledWith({type:'NAVIGATE', payload:{name:'ProfessionalTariffs', pop:true}});
});

test('renders inline bold in the answer and original steps, preserving the question and line breaks', async () => {
  const question = '¿Dónde está **Google**?';
  const answer = '1. Abre **Editar perfil → Google** y pulsa **Activar Google Meet**.\n2. Comprueba **Conectado**.\n* Nota: **pendiente';
  jest.mocked(askAssistant).mockResolvedValueOnce({
    kind: 'guides', text: answer, choices: [],
    sources: [{ id: 'GOO-01', question: '¿Cómo conecto Google Calendar?', answer: 'En **Google** pulsa **Guardar y activar**.' }],
  });
  const view = render(workspaceBar());
  fireEvent.press(view.getByLabelText('Abrir el Asistente HERA'));
  fireEvent.changeText(view.getByLabelText('Pregunta para el Asistente HERA'), question);
  fireEvent.press(view.getByLabelText('Enviar pregunta'));
  expect(await view.findByText('Editar perfil → Google')).toHaveStyle({ fontFamily: 'HeraSans-Bold' });
  expect(view.getByText('Activar Google Meet')).toHaveStyle({ fontFamily: 'HeraSans-Bold' });
  expect(view.getByText('Conectado')).toHaveStyle({ fontFamily: 'HeraSans-Bold' });
  const body = view.getByText('1. Abre Editar perfil → Google y pulsa Activar Google Meet.\n2. Comprueba Conectado.\n* Nota: **pendiente', { normalizer: value => value });
  expect(body.props.selectable).toBe(true);
  expect(view.getByText(question)).toBeTruthy();
  fireEvent.press(view.getByText('Ver guía completa'));
  expect(view.getByText('Google')).toHaveStyle({ fontFamily: 'HeraSans-Bold' });
  expect(view.getByText('Guardar y activar')).toHaveStyle({ fontFamily: 'HeraSans-Bold' });
  fireEvent.press(view.getByText('Ocultar guía completa'));
  expect(view.queryByText('Guardar y activar')).toBeNull();
});

test.each(['PER-14', 'RED-07'])('opens profile privacy for visibility and referrals from %s', async id => {
  const question = 'Como consigo nuevos pacientes';
  jest.mocked(askAssistant).mockResolvedValueOnce({kind:'guides', text:'Revisa la visibilidad.', choices:[], sources:[{id,question}]});
  const view = render(workspaceBar());
  fireEvent.press(view.getByLabelText('Abrir el Asistente HERA'));
  fireEvent.changeText(view.getByLabelText('Pregunta para el Asistente HERA'), question);
  fireEvent.press(view.getByLabelText('Enviar pregunta'));
  fireEvent.press(await view.findByText('Revisar privacidad'));
  expect(mockDispatch).toHaveBeenCalledWith({type:'NAVIGATE', payload:{name:'ProfessionalProfile', params:{initialTab:'privacy'}, pop:true}});
});

test('opens the agenda to schedule a session bought with a pack', async () => {
  const question = '¿Ya me reserva el bono las sesiones?';
  jest.mocked(askAssistant).mockResolvedValueOnce({kind:'guides', text:'Programa la cita.', choices:[], sources:[{id:'SER-11',question}]});
  const view = render(workspaceBar());
  fireEvent.press(view.getByLabelText('Abrir el Asistente HERA'));
  fireEvent.changeText(view.getByLabelText('Pregunta para el Asistente HERA'), question);
  fireEvent.press(view.getByLabelText('Enviar pregunta'));
  fireEvent.press(await view.findByText('Programar cita'));
  expect(mockDispatch).toHaveBeenCalledWith({type:'NAVIGATE', payload:{name:'ProfessionalSessions', params:{openCreateSession:true}, pop:true}});
});

test('cancels the request when closing and keeps clinic navigation restricted', async () => {
  jest.mocked(askAssistant).mockResolvedValueOnce({kind:'guides', text:'Revisa tus asignaciones.', choices:[], sources:[{id:'CLI-01',question:'¿Qué veo en Mi clínica?'}]});
  const view = render(workspaceBar());
  fireEvent.press(view.getByLabelText('Abrir el Asistente HERA'));
  fireEvent.changeText(view.getByLabelText('Pregunta para el Asistente HERA'), 'Mi clínica');
  fireEvent.press(view.getByLabelText('Enviar pregunta'));
  await view.findByText('Revisa tus asignaciones.');
  expect(view.queryByText('Abrir Mi clínica')).toBeNull();
  jest.mocked(askAssistant).mockImplementationOnce(() => new Promise(() => {}));
  fireEvent.changeText(view.getByLabelText('Pregunta para el Asistente HERA'), 'Otra duda');
  fireEvent.press(view.getByLabelText('Enviar pregunta'));
  await waitFor(() => expect(askAssistant).toHaveBeenCalledTimes(2));
  const signal = jest.mocked(askAssistant).mock.calls.at(-1)?.[3];
  fireEvent.press(view.getByLabelText('Cerrar el Asistente HERA'));
  expect(signal?.aborted).toBe(true);
});

test.each([['COB-01', 'Abrir Cobros'], ['SUS-08', 'Abrir recursos']])('respects disabled destinations for %s', async (id, label) => {
  mockOptionalFeatures = false;
  jest.mocked(askAssistant).mockResolvedValueOnce({kind:'guides', text:'Consulta si está disponible en tu cuenta.', choices:[], sources:[{id,question:'¿Está disponible?'}]});
  const view = render(workspaceBar());
  fireEvent.press(view.getByLabelText('Abrir el Asistente HERA'));
  fireEvent.changeText(view.getByLabelText('Pregunta para el Asistente HERA'), '¿Está disponible?');
  fireEvent.press(view.getByLabelText('Enviar pregunta'));
  await view.findByText('Consulta si está disponible en tu cuenta.');
  expect(view.queryByText(label)).toBeNull();
  fireEvent.press(view.getByText('Soporte'));
  expect(mockDispatch).toHaveBeenCalledWith({type:'NAVIGATE', payload:{name:'ProfessionalHelp', params:{section:'help'}, pop:true}});
});

test('shows sent legal notices only inside the bell and combines their count with existing pending items', () => {
  mockWorkspace.legalNotices.items = [sentNotice];
  mockWorkspace.homeData.pendingRequests.total = 2;
  mockWorkspace.unreadSupport = 1;
  const view = render(<ProfessionalTopBar currentRoute="ProfessionalHome" onOpenMobileSidebar={jest.fn()} />);
  expect(view.queryByText(sentNotice.summary)).toBeNull();
  expect(view.UNSAFE_queryAllByType(Modal)).toHaveLength(0);
  expect(view.getByText('4')).toBeTruthy();
  fireEvent.press(view.getByLabelText('Centro de atención'));
  expect(view.getByText('4 elementos pendientes')).toBeTruthy();
  expect(view.getByText(sentNotice.summary)).toBeTruthy();
  expect(view.getByText('2 solicitudes de cita')).toBeTruthy();
  expect(view.getByText('1 respuesta nueva de soporte')).toBeTruthy();
});

test('keeps pending emails and editorial changes out of the bell', () => {
  mockWorkspace.legalNotices.items = [{ ...sentNotice, notifiedAt: null }, { ...sentNotice, id: 'editorial', kind: 'EDITORIAL' }];
  const view = render(<ProfessionalTopBar currentRoute="ProfessionalHome" onOpenMobileSidebar={jest.fn()} />);
  fireEvent.press(view.getByLabelText('Centro de atención'));
  expect(view.queryByText(sentNotice.summary)).toBeNull();
  expect(view.queryByText('Cerrar aviso')).toBeNull();
  expect(view.getAllByText('Todo al día')).toHaveLength(2);
});

test('opens the announced document and closes the popover without accepting', () => {
  mockWorkspace.legalNotices.items = [sentNotice];
  const view = render(<ProfessionalTopBar currentRoute="LegalDocument" onOpenMobileSidebar={jest.fn()} />);
  fireEvent.press(view.getByLabelText('Centro de atención'));
  fireEvent.press(view.getByText('Leer documento'));
  expect(mockNavigate).toHaveBeenCalledWith('LegalDocument', { documentKey: sentNotice.documentKey, version: sentNotice.version });
  expect(view.queryByText('Leer documento')).toBeNull();
  expect(acceptLegalDocuments).not.toHaveBeenCalled();
});

test('removes a successfully dismissed notice from the menu and counter without accepting', async () => {
  jest.mocked(dismissLegalNotice).mockResolvedValue();
  function WorkspaceBar() {
    const [items, setItems] = useState([sentNotice]);
    return <ProfessionalWorkspaceProvider currentRoute="ProfessionalHome" legalNotices={{
      items, onDismissed: id => setItems(current => current.filter(notice => notice.id !== id)),
    }}><ProfessionalTopBar currentRoute="ProfessionalHome" onOpenMobileSidebar={jest.fn()} /></ProfessionalWorkspaceProvider>;
  }
  const view = render(<WorkspaceBar />);
  fireEvent.press(view.getByLabelText('Centro de atención'));
  fireEvent.press(view.getByText('Cerrar aviso'));
  await waitFor(() => expect(dismissLegalNotice).toHaveBeenCalledWith(sentNotice.id));
  expect(view.queryByRole('alert')).toBeNull();
  await waitFor(() => expect(view.queryByText(sentNotice.summary)).toBeNull());
  expect(view.queryByText('1')).toBeNull();
  expect(view.getAllByText('Todo al día')).toHaveLength(2);
  expect(dismissLegalNotice).toHaveBeenCalledWith(sentNotice.id);
  expect(acceptLegalDocuments).not.toHaveBeenCalled();
});
