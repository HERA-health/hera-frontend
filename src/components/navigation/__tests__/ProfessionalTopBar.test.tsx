import React, { useState } from 'react';
import { act, fireEvent, render, waitFor, within } from '@testing-library/react-native';
import { Modal, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AssistantSessionProvider } from '../../professional/AssistantSession';
import { AssistantButton, AssistantHost } from '../AssistantButton';
import { ProfessionalTopBar } from '../ProfessionalTopBar';
import { UpdateDialog } from '../../updates/UpdateDialog';
import { askAssistant, getAssistantLocalOnly } from '../../../services/professionalAssistantService';
import { ProfessionalWorkspaceProvider } from '../../../contexts/ProfessionalWorkspaceContext';
import { acceptLegalDocuments, dismissLegalNotice, type LegalNotice } from '../../../services/legalService';

const mockNavigate = jest.fn();
let mockOptionalFeatures = true;
jest.mock('../../../config/sessionPayments', () => ({ get SESSION_PAYMENTS_VISIBLE() { return mockOptionalFeatures; } }));
jest.mock('../../../config/resources', () => ({ get RESOURCES_VISIBLE() { return mockOptionalFeatures; } }));
jest.mock('../../../services/professionalAssistantService', () => ({
  askAssistant: jest.fn(), getAssistantLocalOnly: jest.fn(),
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
  jest.mocked(getAssistantLocalOnly).mockResolvedValue(false);
  jest.mocked(AsyncStorage.getItem).mockResolvedValue(null);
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
  fireEvent.press(view.getByText('Invitación pendiente'));
  expect(mockNavigate).toHaveBeenCalledWith('Collaborations',{id:'red-link'});
});

test('routes expiring, expired and version-specific updates from the attention centre',()=>{
  mockNetwork.items=[
    {kind:'UPDATED',id:'agreement',versionId:'v2',date:'2026-12-19T13:00:00.000Z'},
    {kind:'EXPIRING',id:'case-one',date:'2026-12-18T10:00:00.000Z'},
    {kind:'EXPIRED',id:'case-two',date:'2026-12-17T10:00:00.000Z'},
  ];
  const view=render(<ProfessionalTopBar currentRoute="ProfessionalHome" onOpenMobileSidebar={jest.fn()}/>);
  const click=(title:string)=>{
    fireEvent.press(view.getByLabelText('Centro de atención'));
    fireEvent.press(view.getByText(title));
  };
  click('Nuevo reparto de colaboración');
  expect(mockNavigate).toHaveBeenCalledWith('Collaborations',{id:'agreement',tab:'patients',versionId:'v2'});
  click('Derivación próxima a caducar');
  expect(mockNavigate).toHaveBeenCalledWith('Referrals',{id:'case-one'});
  click('Derivación caducada · Volver a enviar');
  expect(mockNavigate).toHaveBeenCalledWith('Referrals',{id:'case-two'});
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
  expect(askAssistant).toHaveBeenCalledWith(question, [], 'ProfessionalHome', expect.anything(), false, undefined, 'openai-v2', []);
  fireEvent.press(view.getByText(label));
  expect(mockDispatch).toHaveBeenCalledWith({type:'NAVIGATE', payload:{name, params, pop:true}});
  expect(view.queryByLabelText('Pregunta para el Asistente HERA')).toBeNull();
});

test.each(['', 'Dra. Ejemplo', 'Clínica Ejemplo', 'ejemplo@example.invalid', 'Equipo HERA'])('uses a neutral greeting for %s', name => {
  mockDisplayName = name;
  const view = render(workspaceBar());
  fireEvent.press(view.getByLabelText('Abrir el Asistente HERA'));
  expect(view.getByText('¡Hola! ¿En qué puedo ayudarte hoy?')).toBeTruthy();
  expect(view.getByText('Soy el asistente de IA de HERA.')).toBeTruthy();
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
  expect(view.getByText('Soy el asistente de IA de HERA.')).toBeTruthy();
  expect(view.queryByLabelText('Solo HERA')).toBeNull();
  expect(view.getByText(/hasta diez mensajes recientes con OpenAI/)).toBeTruthy();
  const memory = {goal:'PER-14', covered:['PER-08']};
  jest.mocked(askAssistant)
    .mockResolvedValueOnce({kind:'generated', text:'Puedes empezar por el directorio.', facts:'Tienes 4 plazas disponibles.', sources:[{id:'PER-14',question:'Visibilidad'}],choices:[]})
    .mockResolvedValueOnce({kind:'guides', text:'Copia tu enlace.', sources:[{id:'PER-08',question:'Enlace'}], choices:[], memory})
    .mockResolvedValueOnce({kind:'privacy', text:'Omite los datos privados.', sources:[], choices:[]})
    .mockResolvedValueOnce({kind:'guides', text:'¡De nada!', sources:[], choices:[]});
  const send = (q: string) => {
    fireEvent.changeText(view.getByLabelText('Pregunta para el Asistente HERA'), q);
    fireEvent.press(view.getByLabelText('Enviar pregunta'));
  };
  send('Cómo consigo nuevos pacientes');
  await view.findByText('Puedes empezar por el directorio.');
  expect(view.getByText('Datos de HERA')).toBeTruthy();
  expect(view.getByText('Tienes 4 plazas disponibles.')).toBeTruthy();
  send('¿Y ahora?');
  await view.findByText('Copia tu enlace.');
  expect(view.queryByText(/guía completa/i)).toBeNull();
  send('prueba@example.invalid');
  await view.findByText('Omite los datos privados.');
  send('gracias');
  await view.findByText('¡De nada, Hera!');
  const calls = jest.mocked(askAssistant).mock.calls;
  expect(calls.map(args => args[5])).toEqual([undefined, undefined, memory, undefined]);
  expect(calls[3][1]).toEqual([]);
  expect(JSON.stringify(calls)).not.toContain('Hera');
});

test('only personalises a standalone acknowledgement on screen, preserving the original exchange', async () => {
  mockDisplayName = 'Lucía Ramos';
  const exchange = { question: 'Gracias', answer: '¡De nada! 😊' };
  const guidance = '¡De nada! Abre **Agenda** para continuar.';
  jest.mocked(askAssistant)
    .mockResolvedValueOnce({kind:'generated',text:exchange.answer,sources:[],choices:[],exchange})
    .mockResolvedValueOnce({kind:'generated',text:guidance,sources:[],choices:[]});
  const view = render(workspaceBar());
  fireEvent.press(view.getByLabelText('Abrir el Asistente HERA'));
  const send = (question: string) => {
    fireEvent.changeText(view.getByLabelText('Pregunta para el Asistente HERA'), question);
    fireEvent.press(view.getByLabelText('Enviar pregunta'));
  };
  send(exchange.question);
  await view.findByText('¡De nada, Lucía! 😊');
  send('Gracias, ¿dónde sigo?');
  await view.findByText('¡De nada! Abre Agenda para continuar.');
  expect(view.getByText('Agenda')).toHaveStyle({fontFamily:'HeraSans-Bold'});
  const calls = jest.mocked(askAssistant).mock.calls;
  expect(calls[1][7]).toEqual([{question:'Gracias',answer:'¡De nada! 😊'}]);
  expect(JSON.stringify(calls)).not.toContain('Lucía');
});

test('accepts a question immediately without a mode selector or provider notices', async () => {
  const view = render(workspaceBar());
  fireEvent.press(view.getByLabelText('Abrir el Asistente HERA'));
  expect(view.queryByRole('switch')).toBeNull();
  expect(view.queryByText(/No incluyas datos|Activar para este chat/)).toBeNull();
  fireEvent.changeText(view.getByLabelText('Pregunta para el Asistente HERA'), '¿Cómo bloqueo vacaciones?');
  expect(askAssistant).not.toHaveBeenCalled();
  jest.mocked(askAssistant)
    .mockResolvedValueOnce({kind:'guides', text:'Selección remota', sources:[], choices:[]});
  fireEvent.press(view.getByLabelText('Enviar pregunta'));
  await view.findByText('Selección remota');
  expect(jest.mocked(askAssistant).mock.calls[0][6]).toBe('openai-v2');
  expect(AsyncStorage.setItem).not.toHaveBeenCalled();
  expect(view.queryByText(/OpenAI|Solo HERA|Privacidad del chat|La IA puede equivocarse/i)).toBeNull();
  expect(view.queryByRole('switch')).toBeNull();
});

test('respects a pending device objection only for the corresponding account', async () => {
  jest.mocked(AsyncStorage.getItem).mockImplementation(async key => key === 'hera_assistant_local_pro-ficticio' ? 'local' : null);
  jest.mocked(askAssistant)
    .mockResolvedValueOnce({kind:'guides', text:'Local', sources:[], choices:[]})
    .mockResolvedValueOnce({kind:'guides', text:'Otra cuenta', sources:[], choices:[]});
  const view = render(workspaceBar());
  const ask = () => {
    fireEvent.press(view.getByLabelText('Abrir el Asistente HERA'));
    fireEvent.press(view.getByText('¿Cómo bloqueo vacaciones?'));
  };
  ask();
  await view.findByText('Local');
  fireEvent.press(view.getByLabelText('Cerrar el Asistente HERA'));
  mockAccount = 'otra-cuenta';
  view.rerender(workspaceBar());
  ask();
  await view.findByText('Otra cuenta');
  expect(jest.mocked(askAssistant).mock.calls.map(call => call[6])).toEqual(['local','openai-v2']);
  expect(AsyncStorage.removeItem).not.toHaveBeenCalled();
});

test('a quick suggestion cannot bypass an objection made on another device', async () => {
  jest.mocked(getAssistantLocalOnly).mockResolvedValueOnce(true);
  jest.mocked(askAssistant).mockResolvedValueOnce({kind:'guides', text:'Local', sources:[], choices:[]});
  const view = render(workspaceBar());
  fireEvent.press(view.getByLabelText('Abrir el Asistente HERA'));
  fireEvent.press(view.getByText('¿Cómo bloqueo vacaciones?'));
  await view.findByText('Local');
  expect(jest.mocked(askAssistant).mock.calls[0][6]).toBe('local');
  expect(view.queryByText(/OpenAI|Solo HERA/i)).toBeNull();
});

test.each(['account', 'device'])('keeps questions local if the %s preference is unavailable', async source => {
  const check = source === 'account' ? jest.mocked(getAssistantLocalOnly) : jest.mocked(AsyncStorage.getItem);
  check.mockRejectedValueOnce(new Error('unavailable'));
  jest.mocked(askAssistant).mockResolvedValueOnce({kind:'guides', text:'Local', sources:[], choices:[]});
  const view = render(workspaceBar());
  fireEvent.press(view.getByLabelText('Abrir el Asistente HERA'));
  fireEvent.press(view.getByText('¿Cómo bloqueo vacaciones?'));
  await view.findByText('Local');
  expect(jest.mocked(askAssistant).mock.calls[0][6]).toBe('local');
  expect(view.queryByText(/OpenAI|Solo HERA|Privacidad del chat/i)).toBeNull();
});

test('rechecks for a pending objection in another tab before each send', async () => {
  const view = render(workspaceBar());
  fireEvent.press(view.getByLabelText('Abrir el Asistente HERA'));
  jest.mocked(askAssistant)
    .mockResolvedValueOnce({kind:'guides', text:'Primera respuesta', sources:[], choices:[]})
    .mockResolvedValueOnce({kind:'guides', text:'Segunda respuesta', sources:[], choices:[]});
  fireEvent.press(view.getByText('¿Cómo bloqueo vacaciones?'));
  await view.findByText('Primera respuesta');
  jest.mocked(AsyncStorage.getItem).mockResolvedValueOnce('local');
  fireEvent.changeText(view.getByLabelText('Pregunta para el Asistente HERA'), '¿Y mañana?');
  fireEvent.press(view.getByLabelText('Enviar pregunta'));
  await view.findByText('Segunda respuesta');
  expect(jest.mocked(askAssistant).mock.calls.map(call => call[6])).toEqual(['openai-v2','local']);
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
  expect(askAssistant).toHaveBeenLastCalledWith('la que tengo yo', [plan.id], 'Collaborations', expect.anything(), false, undefined, 'openai-v2', []);
  ask('y cómo lo cambio');
  await view.findByText('Pulsa Cambiar plan.');
  expect(askAssistant).toHaveBeenLastCalledWith('y cómo lo cambio', [plan.id], 'Collaborations', expect.anything(), false, undefined, 'openai-v2', []);
  fireEvent.press(view.getAllByText('Ver mi suscripción')[2]);
  expect(mockDispatch).toHaveBeenCalledWith({type:'NAVIGATE', payload:{name:'ProfessionalSubscription', pop:true}});
  fireEvent.press(view.getByLabelText('Abrir el Asistente HERA'));
  expect(view.getByLabelText('Pregunta para el Asistente HERA')).toBeTruthy();
  expect(view.queryByText('Calma')).toBeNull();
});

test('preserves a failed question for retry, clarifies and clears the conversation on close', async () => {
  const question = '¿Me devuelven el dinero?';
  const option = {id:'SER-14',question:'¿Era un bono?'};
  jest.mocked(askAssistant).mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce({kind:'clarify', text:'Aclara el tipo de pago.', choices:[option], sources:[]})
    .mockResolvedValueOnce({kind:'generated', text:'Revisa los movimientos del bono.', choices:[], sources:[option]});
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
  expect(view.queryByText(/guía completa/i)).toBeNull();
  expect(askAssistant).toHaveBeenLastCalledWith(option.question, [option.id], 'ProfessionalHome', expect.anything(), true, undefined, 'openai-v2', []);
  expect(view.getByDisplayValue('Mi siguiente pregunta')).toBeTruthy();
  fireEvent.press(view.getByLabelText('Cerrar el Asistente HERA'));
  fireEvent.press(view.getByLabelText('Abrir el Asistente HERA'));
  expect(view.getByLabelText('Pregunta para el Asistente HERA')).toBeTruthy();
  expect(view.queryByText(question)).toBeNull();
});

test('keeps the session price topic without repeating the generated instructions', async () => {
  const price = '¿Cómo cambio el precio de una sesión?';
  const followUp = 'Y como la hago gratuita?';
  jest.mocked(askAssistant)
    .mockResolvedValueOnce({kind:'generated', text:'Pulsa **Editar** en el servicio.', choices:[],
      sources:[{id:'SER-01',question:price}]})
    .mockResolvedValueOnce({kind:'guides', text:'Elige **Tarifa privada** e indica 0 €.', choices:[],
      sources:[{id:'SER-17',question:'¿Cómo hago una sesión gratuita?'}]});
  const view = render(workspaceBar());
  fireEvent.press(view.getByLabelText('Abrir el Asistente HERA'));
  fireEvent.press(view.getByText(price));
  await view.findByText('Pulsa Editar en el servicio.');
  expect(view.queryByText('Respuesta generada')).toBeNull();
  expect(view.queryByText(/guía completa/i)).toBeNull();
  expect(view.queryByText(/OpenAI|No incluyas datos personales/i)).toBeNull();
  fireEvent.changeText(view.getByLabelText('Pregunta para el Asistente HERA'), followUp);
  fireEvent.press(view.getByLabelText('Enviar pregunta'));
  expect(await view.findByText('Tarifa privada')).toHaveStyle({fontFamily:'HeraSans-Bold'});
  expect(askAssistant).toHaveBeenLastCalledWith(followUp, ['SER-01'], 'ProfessionalHome', expect.anything(), false, undefined, 'openai-v2', []);
  expect(view.queryByText('Ver mi suscripción')).toBeNull();
  fireEvent.press(view.getAllByText('Abrir Servicios y bonos')[1]);
  expect(mockDispatch).toHaveBeenCalledWith({type:'NAVIGATE', payload:{name:'ProfessionalTariffs', pop:true}});
});

test('shows a single plan comparison and one subscription action even with multiple references', async () => {
  const view = render(workspaceBar());
  const text = 'Tienes **Calma**, **Crecimiento** y **Horizonte**. También puedes empezar con **Directorio** sin cuota fija.';
  jest.mocked(askAssistant).mockResolvedValueOnce({
    kind: 'generated', text, choices: [],
    sources: [{ id: 'SUS-11', question: '¿Qué plan me conviene?' }, { id: 'SUS-20', question: '¿Qué incluye cada plan?' }],
  });
  fireEvent.press(view.getByLabelText('Abrir el Asistente HERA'));
  fireEvent.changeText(view.getByLabelText('Pregunta para el Asistente HERA'), 'CUales mas hay?');
  fireEvent.press(view.getByLabelText('Enviar pregunta'));
  await view.findByText(text.replaceAll('**', ''));
  expect(view.getAllByText('Calma')).toHaveLength(1);
  expect(view.queryByText(/guía completa/i)).toBeNull();
  fireEvent.press(view.getByText('Ver mi suscripción'));
  expect(mockDispatch).toHaveBeenCalledWith({type:'NAVIGATE', payload:{name:'ProfessionalSubscription', pop:true}});
});

test('renders inline bold in the complete answer, preserving the question and line breaks', async () => {
  const question = '¿Dónde está **Google**?';
  const answer = '1. Abre **Editar perfil → Google** y pulsa **Activar Google Meet**.\n2. Comprueba **Conectado**.\n* Nota: **pendiente';
  jest.mocked(askAssistant).mockResolvedValueOnce({
    kind: 'guides', text: answer, choices: [],
    sources: [{ id: 'GOO-01', question: '¿Cómo conecto Google Calendar?' }],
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
  expect(view.queryByText(/guía completa/i)).toBeNull();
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

test('minimising and navigating keep the active conversation, queued messages use only the last safe exchange', async () => {
  const panel = (route: string) => <AssistantSessionProvider key={mockAccount}>{workspaceBar(route)}</AssistantSessionProvider>;
  const view = render(panel('ProfessionalHome'));
  const open = () => fireEvent.press(view.getByLabelText('Abrir el Asistente HERA'));
  const send = (q: string) => {
    fireEvent.changeText(view.getByLabelText('Pregunta para el Asistente HERA'), q);
    fireEvent.press(view.getByLabelText('Enviar pregunta'));
  };
  const safe = {question:'Mi plan',answer:'Consulta del plan propio'};
  let complete!: () => void;
  jest.mocked(askAssistant).mockImplementationOnce(() => new Promise(resolve => {
    complete = () => resolve({kind:'generated',text:'Plan privado',sources:[],choices:[],exchange:safe});
  })).mockResolvedValueOnce({kind:'guides',text:'Bloquea el periodo',sources:[],choices:[],protected:true})
    .mockResolvedValueOnce({kind:'generated',text:'Después',sources:[],choices:[]});
  open();
  send('Mi plan');
  send('Mi plan');
  send('Texto protegido');
  await waitFor(()=>expect(askAssistant).toHaveBeenCalledTimes(1));
  await act(async()=>complete());
  await view.findByText('Bloquea el periodo');
  expect(jest.mocked(askAssistant).mock.calls[1][7]).toEqual([safe]);
  expect(view.queryByText('Texto protegido')).toBeNull();
  fireEvent.press(view.getByLabelText('Minimizar el Asistente HERA'));
  view.rerender(panel('ProfessionalSessions'));
  open();
  expect(view.getByText('Plan privado')).toBeTruthy();
  send('¿Y dos días?');
  await view.findByText('Después');
  expect(jest.mocked(askAssistant).mock.calls[0][7]).toEqual([]);
  expect(jest.mocked(askAssistant).mock.calls[2][7]).toBeNull();
  expect(JSON.stringify(jest.mocked(askAssistant).mock.calls[2])).not.toContain('Texto protegido');
  fireEvent.press(view.getByText('Nueva conversación'));
  expect(view.queryByText('Plan privado')).toBeNull();
  expect(view.queryByText('Después')).toBeNull();
});

test('cancellation discards queued and late results, then checks privacy again after a temporary failure', async () => {
  const view=render(<View><AssistantSessionProvider key={mockAccount}>{workspaceBar()}</AssistantSessionProvider></View>);
  jest.mocked(getAssistantLocalOnly).mockRejectedValueOnce(new Error('offline')).mockResolvedValue(false);
  let complete!: () => void;
  jest.mocked(askAssistant).mockImplementationOnce(() => new Promise(resolve => {
    complete = () => resolve({kind:'generated',text:'Tardía',sources:[],choices:[]});
  })).mockResolvedValueOnce({kind:'generated',text:'Recuperado',sources:[],choices:[]});
  fireEvent.press(view.getByLabelText('Abrir el Asistente HERA'));
  fireEvent.press(view.getByText('¿Cómo bloqueo vacaciones?'));
  await waitFor(()=>expect(askAssistant).toHaveBeenCalledTimes(1));
  fireEvent.changeText(view.getByLabelText('Pregunta para el Asistente HERA'),'Otra');
  fireEvent.press(view.getByLabelText('Enviar pregunta'));
  fireEvent.press(view.getByText('Cancelar envío'));
  expect(jest.mocked(askAssistant).mock.calls[0][3].aborted).toBe(true);
  await act(async()=>complete());
  expect(view.queryByText('Tardía')).toBeNull();
  fireEvent.press(view.getByText('¿Cómo bloqueo vacaciones?'));
  await view.findByText('Recuperado');
  expect(jest.mocked(askAssistant).mock.calls.map(call=>call[6])).toEqual(['local','openai-v2']);
  mockAccount = 'different';
  view.rerender(<View><AssistantSessionProvider key={mockAccount}>{workspaceBar()}</AssistantSessionProvider></View>);
  fireEvent.press(view.getByLabelText('Abrir el Asistente HERA'));
  expect(view.queryByText('Recuperado')).toBeNull();
});

test('forgets the draft and messages after 30 minutes idle while minimised', async () => {
  jest.useFakeTimers();
  try {
    const view = render(<AssistantSessionProvider>{workspaceBar()}</AssistantSessionProvider>);
    jest.mocked(askAssistant).mockResolvedValueOnce({kind:'guides',text:'Respuesta temporal',sources:[],choices:[]});
    fireEvent.press(view.getByLabelText('Abrir el Asistente HERA'));
    fireEvent.press(view.getByText('¿Cómo bloqueo vacaciones?'));
    await view.findByText('Respuesta temporal');
    fireEvent.changeText(view.getByLabelText('Pregunta para el Asistente HERA'),'Borrador temporal');
    fireEvent.press(view.getByLabelText('Minimizar el Asistente HERA'));
    act(()=>{ jest.advanceTimersByTime(30 * 60 * 1000); });
    fireEvent.press(view.getByLabelText('Abrir el Asistente HERA'));
    expect(view.queryByText('Respuesta temporal')).toBeNull();
    expect(view.queryByDisplayValue('Borrador temporal')).toBeNull();
  } finally { jest.useRealTimers(); }
});

test('sends a single-digit answer but never revives a stale topic after a failed turn', async () => {
  const view = render(<AssistantSessionProvider>{workspaceBar()}</AssistantSessionProvider>);
  const exchange = { question: 'El bono', answer: '¿Cuántas sesiones?' };
  jest.mocked(askAssistant)
    .mockResolvedValueOnce({kind:'generated',text:exchange.answer,sources:[],choices:[],topicId:'SER-08',exchange})
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce({kind:'generated',text:'En tu perfil.',sources:[],choices:[]});
  fireEvent.press(view.getByLabelText('Abrir el Asistente HERA'));
  const send = (q: string) => {
    fireEvent.changeText(view.getByLabelText('Pregunta para el Asistente HERA'), q);
    fireEvent.press(view.getByLabelText('Enviar pregunta'));
  };
  send(exchange.question);
  await view.findByText(exchange.answer);
  send('8');
  await view.findByText('Reintentar');
  expect(askAssistant).toHaveBeenLastCalledWith('8',['SER-08'],'ProfessionalHome',expect.anything(),false,undefined,'openai-v2',[exchange]);
  send('¿Dónde cambio la foto?');
  await view.findByText('En tu perfil.');
  expect(askAssistant).toHaveBeenLastCalledWith('¿Dónde cambio la foto?',[],'ProfessionalHome',expect.anything(),false,undefined,'openai-v2',null);
});

test('does not offer a duplicate guide or a duplicate support action after a fallback', async () => {
  const view = render(workspaceBar());
  const text = 'Abre **Ayuda y comentarios**.';
  jest.mocked(askAssistant).mockResolvedValueOnce({
    kind:'unavailable', text, choices:[], sources:[{id:'AYU-01', question:'¿Cómo pido ayuda?'}],
  });
  fireEvent.press(view.getByLabelText('Abrir el Asistente HERA'));
  fireEvent.press(view.getByText('¿Cómo bloqueo vacaciones?'));
  await view.findByText('Ayuda y comentarios');
  expect(view.queryByText('Ver guía completa')).toBeNull();
  expect(view.getAllByText('Solicitar ayuda')).toHaveLength(1);
});
