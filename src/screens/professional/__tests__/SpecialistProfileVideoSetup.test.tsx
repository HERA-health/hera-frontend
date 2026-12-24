import { AddressAutocomplete } from '../../../components/location';
import React from 'react';
import { useWindowDimensions } from 'react-native';
import * as Clipboard from 'expo-clipboard';
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn() }));
import * as DocumentPicker from 'expo-document-picker';
jest.mock('expo-document-picker', () => ({ getDocumentAsync: jest.fn() }));
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import type { RootStackParamList } from '../../../constants/types';
import { SpecialistProfileScreen } from '../SpecialistProfileScreen';
import * as professionalService from '../../../services/professionalService';
import { listReviewSources } from '../../../services/reviewSourceService';
import { getMyReviews } from '../../../services/reviewsService';
import * as calendarService from '../../../services/googleCalendarService';
import { showAppAlert } from '../../../components/common/alert';

const mockNavigation = { dispatch: jest.fn(), navigate: jest.fn(), setParams: jest.fn() };
const mockRefreshCompletion = jest.fn(async () => undefined);
const mockUpdateUser = jest.fn();
let mockCompletion: import('../../../services/profileCompletionService').ProfileCompletionSnapshot | null;
let mockRouteParams: RootStackParamList['ProfessionalProfile'];
jest.mock('@react-navigation/native', () => ({
  CommonActions: { navigate: (payload: unknown) => ({ type: 'NAVIGATE', payload }) },
  useNavigation: () => mockNavigation,
  useIsFocused: () => true,
  useRoute: () => ({ params: mockRouteParams }),
  usePreventRemove: jest.fn(),
  useFocusEffect: (callback: () => void) => require('react').useEffect(callback, [callback]),
}));
jest.mock('../../../services/productUpdates', () => ({
  readUpdatePreference: jest.fn(async () => ({ subscribed: false, canInvite: false })),
  updateSubscription: jest.fn(async (value: boolean) => value),
}));
jest.mock('../../../components/professional/ProfileEditorPages', () => ({
  ProfileEditorPages: ({children, onPageChange}: {
    children: React.ReactElement;
    onPageChange: (navigation: object, tab?: string) => void;
  }) => {
    const ReactModule = jest.requireActual<typeof React>('react');
    const [tab, setTab] = ReactModule.useState<string>();
    const navigation = ReactModule.useMemo(() => ({
      navigate: (_route: string, params: {tab: string}) => setTab(params.tab),
      popToTop: () => setTab(undefined),
    }), []);
    ReactModule.useLayoutEffect(() => onPageChange(navigation, tab), [navigation, onPageChange, tab]);
    return children;
  },
}));
jest.mock('../../../contexts/ThemeContext', () => ({ useTheme: () => ({ theme: require('../../../constants/theme').lightTheme, isDark: false }) }));
jest.mock('../../../contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'professional', name: 'Especialista de prueba' }, updateUser: mockUpdateUser }) }));
jest.mock('../../../contexts/ProfileCompletionContext', () => ({ useProfileCompletion: () => ({ snapshot: mockCompletion, refresh: mockRefreshCompletion }) }));
jest.mock('../../../components/common/alert', () => ({ useAppAlert: () => ({}), useAppAlertState: () => ({ isVisible: false }), showAppAlert: jest.fn() }));
jest.mock('../../../hooks/useGeneralRateLimit', () => ({ useFocusedRateLimitRecovery: jest.fn() }));
jest.mock('../../../components/onboarding/professionalTourContext', () => ({ useProfessionalTourAutoStart: jest.fn(), useProfessionalTourStepPreparation: jest.fn() }));
jest.mock('../../../components/onboarding/TourTarget', () => ({ TourTarget: ({ children }: { children: React.ReactNode }) => children }));
jest.mock('../../../components/professional/ProfessionalMatchingEditor', () => ({
  ProfessionalMatchingEditor: ({perspective, onPerspectiveChange, reviewAction}: {reviewAction?: React.ReactNode; perspective: import('../../../utils/perspective').PerspectiveDraft; onPerspectiveChange: (value: import('../../../utils/perspective').PerspectiveDraft) => void}) => {
    const {Button} = require('react-native');
    return <>{reviewAction}<Button title="Retirar perspectiva de prueba" onPress={() => onPerspectiveChange({...perspective, religionCode: '', religionOtherText: '', publish: false, noticeVersion: null})} /></>;
  },
}));
jest.mock('../../../components/professional/PublicProfileSlugEditor', () => ({ PublicProfileSlugEditor: () => null }));
jest.mock('../../../components/professional/DirectoryVisibilityStatus', () => ({ DirectoryVisibilityStatus: () => null }));
jest.mock('../../../components/professional/ClinicalPinManager', () => ({ ClinicalPinManager: () => null }));
jest.mock('../../../components/common/PrivacyPreferences', () => ({ PrivacyPreferencesButton: () => null }));
jest.mock('../../../components/location', () => ({ AddressAutocomplete: jest.fn(() => null), LocationMapPreview: () => null }));
jest.mock('../../../services/professionalService', () => ({ uploadInsuranceDocument: jest.fn(), deleteInsuranceDocument: jest.fn(), searchMunicipalities: jest.fn(), getComprehensiveProfile: jest.fn(), updateComprehensiveProfile: jest.fn(), getVerificationStatus: jest.fn() }));
jest.mock('../../../services/authService', () => ({}));
jest.mock('../../../services/reviewSourceService', () => ({ listReviewSources: jest.fn() }));
jest.mock('../../../services/reviewsService', () => ({ getMyReviews: jest.fn() }));
jest.mock('../../../services/billingService', () => ({ billingService: { getConfig: jest.fn(async () => null) } }));
jest.mock('../../../services/legalService', () => ({ getLegalCatalog: jest.fn(async () => [{ key: 'PRIVACY_POLICY', version: '2026-09-27' }]) }));
jest.mock('../../../services/googleCalendarService', () => ({ getGoogleCalendarStatus: jest.fn(), connectGoogleCalendar: jest.fn() }));

const profile: professionalService.SpecialistProfileData = {
  id: 'specialist', fullName: 'Especialista de prueba', professionalTitle: 'Psicólogo', professionalType: 'PSYCHOLOGIST_HEALTH',
  bio: 'Descripción profesional de prueba.', avatar: null, specialties: ['anxiety'], therapeuticApproaches: [], languages: ['spanish'], education: [], experience: [],
  identityVerified: false, insuranceUploaded: false, insuranceReviewStatus: 'NOT_UPLOADED', insuranceReviewedAt: null, insuranceRejectedReason: null,
  locationVisibleToPatients: false, certificates: [], priceStandard: 65, email: 'professional@example.invalid', emailVerified: true, phone: '',
  phoneVerified: false, twoFactorEnabled: false, profileVisible: true, showReviewCount: true, showLastOnline: false,
  autoConfirmSessionRequests: true, emailSessionRequestsEnabled: true, emailSessionCancellationsEnabled: true, emailSessionReminder24hEnabled: false,
  rating: 0, reviewCount: 0, officeAddress: '', officeCity: '', officePostalCode: '', officeCountry: 'Spain', officeLat: null, officeLng: null,
  offersOnline: false, offersInPerson: false,
};

beforeEach(() => {
  jest.spyOn(require('react-native'), 'useWindowDimensions').mockReturnValue({ width: 1440, height: 900, scale: 1, fontScale: 1 } satisfies ReturnType<typeof useWindowDimensions>);
  jest.clearAllMocks();
  mockRouteParams = undefined;
  mockCompletion = null;
  jest.mocked(professionalService.getComprehensiveProfile).mockResolvedValue(profile);
  jest.mocked(getMyReviews).mockResolvedValue([]);
  jest.mocked(listReviewSources).mockResolvedValue([]);
  jest.mocked(professionalService.getVerificationStatus).mockResolvedValue({ verificationStatus: 'NOT_SUBMITTED' });
  jest.mocked(calendarService.getGoogleCalendarStatus).mockResolvedValue({
    enabled: true, meetAssignmentsEnabled: true, status: 'DISCONNECTED', email: null, pending: 0, failed: 0,
    lastSyncedAt: null, errorCode: null, reconciling: false, videoProviderPreference: 'DAILY', meetEnabled: false, videoSetupCompleted: false,
  });
});

test('a missing bio shows guidance at its field in the continuous form', async () => {
  mockCompletion = { role: 'PROFESSIONAL', scopeId: 'demo', items: [{ code: 'PROFILE_BIO', state: 'ACTION_REQUIRED', severity: 'WARNING' }] };
  render(<SpecialistProfileScreen />);
  fireEvent.press(await screen.findByRole('button', { name: 'Descripción profesional incompleta' }));
  expect(showAppAlert).toHaveBeenCalledWith(expect.anything(), 'Descripción profesional incompleta', expect.stringContaining('150'));
  expect(screen.getByRole('header', {name: 'Trayectoria profesional'})).toBeTruthy();
  expect(screen.queryByRole('button', {name: 'Modalidad pendiente'})).toBeNull();
  expect(screen.queryByText(/Te queda.*apartado/)).toBeNull();
});

function useMobileViewport() {
  jest.mocked(useWindowDimensions).mockReturnValue({width: 390, height: 844, fontScale: 1, scale: 1});
}

test('the review editor includes the HERA score without marking the professional profile as changed', async () => {
  const opinions = ['Paciente anónimo', 'Irene', 'A. M.', 'Laura'].map((authorName, index) => ({
    id: String(index), authorName, text: 'Opinión de ' + authorName, rating: 5, date: '2026-12-11T12:15:00Z',
  }));
  jest.mocked(getMyReviews).mockResolvedValue(opinions);
  jest.mocked(professionalService.getComprehensiveProfile).mockResolvedValue({ ...profile, rating: 5, reviewCount: 4 });
  jest.mocked(listReviewSources).mockResolvedValue([{
    provider: 'DOCTORALIA', url: 'https://www.doctoralia.es/ana-ejemplo', rating: 4.5, reviewCount: 6,
    declaredAt: '2026-01-01T10:00:00Z',
  }]);
  render(<SpecialistProfileScreen />);
  expect(getMyReviews).not.toHaveBeenCalled();
  fireEvent.press(await screen.findByRole('button', { name: 'Reseñas' }));
  expect(await screen.findByText('10 valoraciones')).toBeTruthy();
  expect(screen.getByLabelText('4,7 sobre 5')).toBeTruthy();
  expect(await screen.findByText('Opiniones recibidas en HERA (4)')).toBeTruthy();
  expect(screen.getByText('Opinión de Paciente anónimo')).toBeTruthy();
  expect(screen.getByText('Opinión de Irene')).toBeTruthy();
  expect(screen.queryByText('Opinión de A. M.')).toBeNull();
  fireEvent.press(screen.getByText('Ver todas las opiniones'));
  expect(screen.getByText('Opinión de A. M.')).toBeTruthy();
  expect(screen.getByText('Opinión de Laura')).toBeTruthy();
  fireEvent.press(screen.getByText('Ver menos opiniones'));
  expect(screen.queryByText('Opinión de Laura')).toBeNull();
  expect(screen.getByLabelText('Editar Doctoralia')).toBeTruthy();
  expect(getMyReviews).toHaveBeenCalledTimes(1);
  expect(screen.queryByText('Cambios sin guardar')).toBeNull();
  expect(professionalService.updateComprehensiveProfile).not.toHaveBeenCalled();
});

test('mobile can open reviews directly, retry independently and read opinions hidden from the public', async () => {
  useMobileViewport();
  mockRouteParams = { initialTab: 'reviews' };
  jest.mocked(professionalService.getComprehensiveProfile).mockResolvedValue({ ...profile, showReviewCount: false, rating: 4, reviewCount: 1 });
  jest.mocked(getMyReviews).mockRejectedValueOnce(new Error('private')).mockResolvedValueOnce([{
    id: 'one', authorName: 'Paciente anónimo', text: 'Me sentí en confianza.', rating: 4, date: '2026-12-11T12:00:00Z',
  }]);
  render(<SpecialistProfileScreen />);
  expect(await screen.findByText('No hemos podido cargar tus opiniones.')).toBeTruthy();
  expect(screen.getByText('Añadir plataforma')).toBeTruthy();
  expect(screen.queryByText('private')).toBeNull();
  fireEvent.press(screen.getByText('Reintentar'));
  expect(await screen.findByText('Me sentí en confianza.')).toBeTruthy();
  expect(screen.getByText(/Tus valoraciones están ocultas/)).toBeTruthy();
  expect(screen.queryByText('Ver todas las opiniones')).toBeNull();
  expect(screen.queryByText('Tu perfil actual')).toBeNull();
});

test('an empty review history still allows adding external ratings', async () => {
  render(<SpecialistProfileScreen />);
  fireEvent.press(await screen.findByRole('button', { name: 'Reseñas' }));
  expect(await screen.findByText(/Cuando tus pacientes compartan/)).toBeTruthy();
  fireEvent.press(screen.getByText('Añadir plataforma'));
  expect(screen.getByLabelText('Número de valoraciones')).toBeTruthy();
  expect(screen.queryByText(/Cuando tus pacientes compartan/)).toBeNull();
  fireEvent.press(screen.getByText('Cancelar'));
  expect(await screen.findByText(/Cuando tus pacientes compartan/)).toBeTruthy();
  expect(getMyReviews).toHaveBeenCalledTimes(1);
});

test('mobile opens the section index and keeps edits across the index and other destinations', async () => {
  useMobileViewport();
  render(<SpecialistProfileScreen />);
  await screen.findByRole('header', {name: 'Secciones del perfil'});
  for (const name of ['Información profesional', 'Mi Espacio', 'Credenciales', 'Facturación', 'Privacidad', 'Google', 'Reseñas', 'Cuenta']) {
    expect(screen.getByRole('button', {name})).toBeTruthy();
  }
  expect(screen.queryByLabelText('Título profesional (opcional)')).toBeNull();
  fireEvent.press(screen.getByRole('button', {name: 'Información profesional'}));
  fireEvent.changeText(screen.getByLabelText('Título profesional (opcional)'), 'Título ficticio');
  fireEvent.press(screen.getByText('Volver a secciones'));
  fireEvent.press(screen.getByRole('button', {name: 'Google'}));
  await screen.findByText('Google Calendar');
  fireEvent.press(screen.getByText('Volver a secciones'));
  fireEvent.press(screen.getByRole('button', {name: 'Información profesional'}));
  expect(screen.getByLabelText('Título profesional (opcional)').props.value).toBe('Título ficticio');
  expect(professionalService.updateComprehensiveProfile).not.toHaveBeenCalled();
});

test('online profiles can save and remove a professional city independently of consultation details', async () => {
  const online = { ...profile, offersOnline: true, officeCity: 'Madrid', officeMunicipalityCode: '28079' };
  jest.mocked(professionalService.getComprehensiveProfile).mockResolvedValue(online);
  const write = jest.mocked(professionalService.updateComprehensiveProfile);
  write.mockImplementation(async data => Object.assign(online, data, data.officeMunicipalityCode
    ? {officeCity: 'Lisbon', officeCountry: 'Portugal'} : {officeCity: ''}));
  jest.mocked(professionalService.searchMunicipalities).mockResolvedValue([{code: 'gn-2267057', name: 'Lisbon', country: 'Portugal', region: 'Lisbon'}]);
  render(<SpecialistProfileScreen />);
  const label = 'Ciudad o municipio (opcional)';
  expect((await screen.findByLabelText(label)).props.value).toBe('Madrid');
  expect(screen.getAllByLabelText('País: España')).toHaveLength(1);
  expect(screen.queryByText('Recomendado')).toBeNull();
  expect(screen.queryByText('Dirección de la consulta')).toBeNull();
  fireEvent.changeText(screen.getByLabelText(label), '');
  await act(async () => fireEvent.press(screen.getByText('Guardar')));
  expect(write).toHaveBeenLastCalledWith({officeMunicipalityCode: null});
  expect(screen.getByText('Recomendado')).toBeTruthy();
  fireEvent.changeText(screen.getByLabelText(label), 'Lisboa');
  fireEvent.press(screen.getByText('Guardar'));
  expect(write).toHaveBeenCalledTimes(1);
  fireEvent.press(await screen.findByRole('button', {name: 'Lisbon · Portugal'}));
  await act(async () => fireEvent.press(screen.getByText('Guardar')));
  expect(write).toHaveBeenLastCalledWith({officeMunicipalityCode: 'gn-2267057'});
  expect(screen.queryByText('Recomendado')).toBeNull();
  await act(async () => fireEvent.press(screen.getByRole('checkbox', {name: /Sesiones presenciales/})));
  expect(screen.getAllByText('Portugal')).toHaveLength(1);
  expect(screen.getByText('Dirección de la consulta')).toBeTruthy();
  expect(screen.getByLabelText('Ciudad o municipio', {exact: true}).props.accessibilityHint).toBe('Campo obligatorio');
});

test('a recommended online city becomes required when enabling in-person sessions', async () => {
  jest.mocked(professionalService.getComprehensiveProfile).mockResolvedValue({...profile, offersOnline: true, insuranceUploaded: true});
  render(<SpecialistProfileScreen />);
  expect((await screen.findByLabelText('Ciudad o municipio (opcional)')).props.value).toBe('');
  expect(screen.queryByLabelText(/^País:/)).toBeNull();
  expect(screen.getByText('Recomendado')).toBeTruthy();
  expect(screen.getByText(/aunque solo atiendas online/)).toBeTruthy();
  fireEvent.press(screen.getByRole('checkbox', {name: /Sesiones presenciales/}));
  expect(screen.getByLabelText('Ciudad o municipio').props.accessibilityHint).toBe('Campo obligatorio');
  expect(screen.queryByText('Recomendado')).toBeNull();
  fireEvent.press(screen.getByText('Guardar'));
  expect(showAppAlert).toHaveBeenCalledWith(expect.anything(), 'Falta el municipio', expect.any(String));
  expect(professionalService.updateComprehensiveProfile).not.toHaveBeenCalled();
  fireEvent.press(screen.getByRole('checkbox', {name: /Sesiones presenciales/}));
  expect(screen.getByLabelText('Ciudad o municipio (opcional)')).toBeTruthy();
});

test('a saved international city without a catalogue code does not prompt the specialist', async () => {
  jest.mocked(professionalService.getComprehensiveProfile).mockResolvedValue({...profile, offersOnline: true, officeCity: 'Lisboa', officeCountry: 'Portugal'});
  render(<SpecialistProfileScreen />);
  expect((await screen.findByLabelText('Ciudad o municipio (opcional)')).props.value).toBe('Lisboa');
  expect(screen.getByLabelText('País: Portugal')).toBeTruthy();
  expect(screen.queryByText('Recomendado')).toBeNull();
  expect(professionalService.updateComprehensiveProfile).not.toHaveBeenCalled();
});

test('clearing an existing municipality requires switching off in-person sessions', async () => {
  const office = {...profile, offersOnline: true, offersInPerson: true, insuranceUploaded: true, officeCity: 'Lisboa', officeCountry: 'Portugal'};
  jest.mocked(professionalService.getComprehensiveProfile).mockResolvedValue(office);
  jest.mocked(professionalService.updateComprehensiveProfile).mockResolvedValue({...office, offersInPerson: false, officeCity: ''});
  render(<SpecialistProfileScreen />);
  fireEvent.changeText(await screen.findByLabelText('Ciudad o municipio'), '');
  fireEvent.press(screen.getByText('Guardar'));
  expect(showAppAlert).toHaveBeenCalledWith(expect.anything(), 'Falta el municipio', expect.any(String));
  expect(professionalService.updateComprehensiveProfile).not.toHaveBeenCalled();
  fireEvent.press(screen.getByRole('checkbox', {name: /Sesiones presenciales/}));
  await act(async () => fireEvent.press(screen.getByText('Guardar')));
  expect(professionalService.updateComprehensiveProfile).toHaveBeenCalledWith({offersInPerson: false, officeMunicipalityCode: null});
});

test('choosing the saved municipality again keeps the historical spelling and map pin', async () => {
  const office = { ...profile, offersInPerson: true, insuranceUploaded: true, officeCity: 'Gerona', officeCountry: 'Spain',
    officeMunicipalityCode: '17079', officeAddress: 'Carrer Major 1', officePostalCode: '17001', officeLat: 41.98, officeLng: 2.82 };
  jest.mocked(professionalService.getComprehensiveProfile).mockResolvedValue(office);
  jest.mocked(professionalService.updateComprehensiveProfile).mockResolvedValue(office);
  jest.mocked(professionalService.searchMunicipalities).mockResolvedValue([{code: '17079', name: 'Girona', region: 'Girona', country: 'España'}]);
  render(<SpecialistProfileScreen />);
  const label = 'Ciudad o municipio';
  fireEvent.changeText(await screen.findByLabelText(label), 'Gir');
  fireEvent.press(await screen.findByRole('button', {name: 'Girona · España'}));
  expect(screen.getByLabelText(label).props.value).toBe('Gerona');
  fireEvent.changeText(screen.getByLabelText('Título profesional (opcional)'), 'Título editado');
  await act(async () => fireEvent.press(screen.getByText('Guardar')));
  expect(professionalService.updateComprehensiveProfile).toHaveBeenLastCalledWith({professionalTitle: 'Título editado'});
});

test('a Spanish office address resolves its municipality before the profile is saved', async () => {
  const office = { ...profile, offersInPerson: true, insuranceUploaded: true };
  jest.mocked(professionalService.getComprehensiveProfile).mockResolvedValue(office);
  jest.mocked(professionalService.searchMunicipalities).mockResolvedValue([
    {code: '08001', name: 'Abrera', region: 'Barcelona', country: 'España'},
  ]);
  jest.mocked(professionalService.updateComprehensiveProfile).mockResolvedValue(office);
  render(<SpecialistProfileScreen />);
  await screen.findByText('Dirección de la consulta');
  const input = jest.mocked(AddressAutocomplete).mock.lastCall?.[0];
  expect(input?.international).toBe(true);
  act(() => input?.onAddressSelect({address: 'Carrer Major 1', city: 'Abrera', country: 'España', postalCode: '08630', lat: 41.5, lng: 1.9}));
  await waitFor(() => expect(professionalService.searchMunicipalities).toHaveBeenCalledWith('Abrera, España'));
  await act(async () => fireEvent.press(screen.getByText('Guardar')));
  expect(professionalService.updateComprehensiveProfile).toHaveBeenCalledWith({
    officeMunicipalityCode: '08001', officeAddress: 'Carrer Major 1', officePostalCode: '08630', officeLat: 41.5, officeLng: 1.9,
  });
});

test('optional experience years loads empty, saves a number, and can be cleared', async () => {
  jest.mocked(professionalService.updateComprehensiveProfile).mockImplementation(async data => ({ ...profile, yearsInPractice: data.yearsInPractice }));
  render(<SpecialistProfileScreen />);
  const input = await screen.findByLabelText('Años de experiencia (opcional)');
  expect(input.props.value).toBe('');
  fireEvent.changeText(input, '3');
  await act(async () => fireEvent.press(screen.getByText('Guardar')));
  expect(professionalService.updateComprehensiveProfile).toHaveBeenLastCalledWith(expect.objectContaining({ yearsInPractice: 3 }));
  expect(screen.getByLabelText('Años de experiencia (opcional)').props.value).toBe('3');
  fireEvent.changeText(screen.getByLabelText('Años de experiencia (opcional)'), '');
  await act(async () => fireEvent.press(screen.getByText('Guardar')));
  expect(professionalService.updateComprehensiveProfile).toHaveBeenLastCalledWith(expect.objectContaining({ yearsInPractice: null }));
  expect(screen.getByLabelText('Años de experiencia (opcional)').props.value).toBe('');
});

test.each(['-1', '3.5', '61', 'abc'])('invalid experience input %s is not saved', async value => {
  render(<SpecialistProfileScreen />);
  fireEvent.changeText(await screen.findByLabelText('Años de experiencia (opcional)'), value);
  fireEvent.press(screen.getByText('Guardar'));
  expect(professionalService.updateComprehensiveProfile).not.toHaveBeenCalled();
  expect(showAppAlert).toHaveBeenCalledWith(expect.anything(), 'Revisa los años de experiencia', expect.any(String));
});

test('a failed experience save preserves the draft for retry', async () => {
  jest.mocked(professionalService.getComprehensiveProfile).mockResolvedValue({ ...profile, yearsInPractice: 8 });
  jest.mocked(professionalService.updateComprehensiveProfile).mockRejectedValueOnce(new Error('Error de prueba'));
  render(<SpecialistProfileScreen />);
  const input = await screen.findByLabelText('Años de experiencia (opcional)');
  expect(input.props.value).toBe('8');
  fireEvent.changeText(input, '9');
  await act(async () => fireEvent.press(screen.getByText('Guardar')));
  expect(screen.getByLabelText('Años de experiencia (opcional)').props.value).toBe('9');
  jest.mocked(professionalService.updateComprehensiveProfile).mockResolvedValue({ ...profile, yearsInPractice: 9 });
  await act(async () => fireEvent.press(screen.getByText('Reintentar')));
  expect(professionalService.updateComprehensiveProfile).toHaveBeenCalledTimes(2);
});

test('enabling online sessions persists the modality before opening the Google tab', async () => {
  let finishSave: (value: professionalService.SpecialistProfileData) => void = () => { throw new Error('Save not started'); };
  jest.mocked(professionalService.updateComprehensiveProfile).mockImplementation(() => new Promise(resolve => { finishSave = resolve; }));
  render(<SpecialistProfileScreen />);
  fireEvent.press(await screen.findByText('Sesiones online'));
  fireEvent.press(await screen.findByText('Guardar y configurar Google Meet'));
  expect(professionalService.updateComprehensiveProfile).toHaveBeenCalledWith({ offersOnline: true });
  expect(screen.queryByText('Paso 1 de 2 · Conecta tu cuenta de Google')).toBeNull();
  await act(async () => { finishSave({ ...profile, offersOnline: true }); });
  await screen.findByText('Paso 1 de 2 · Conecta tu cuenta de Google');
  expect(screen.getByRole('button', { name: 'Google', selected: true })).toBeTruthy();
  expect(calendarService.connectGoogleCalendar).not.toHaveBeenCalled();
  expect(showAppAlert).not.toHaveBeenCalled();
});

test('a rejected profile save keeps the selected modality and does not advance to Google setup', async () => {
  const spy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
  try {
    jest.mocked(professionalService.updateComprehensiveProfile).mockRejectedValue(new Error('No se pudo guardar.'));
    render(<SpecialistProfileScreen />);
    fireEvent.press(await screen.findByText('Sesiones online'));
    fireEvent.press(await screen.findByText('Guardar y configurar Google Meet'));
    await waitFor(() => expect(showAppAlert).toHaveBeenCalledWith(expect.anything(), 'No se pudo guardar el perfil', 'No se pudo guardar.'));
    expect(screen.getByText('Guardar y configurar Google Meet')).toBeTruthy();
    expect(screen.queryByText('Paso 1 de 2 · Conecta tu cuenta de Google')).toBeNull();
    expect(calendarService.connectGoogleCalendar).not.toHaveBeenCalled();
  } finally { spy.mockRestore(); }
});

test('account settings exclude Google and switching tabs preserves unsaved account edits', async () => {
  render(<SpecialistProfileScreen />);
  fireEvent.press(await screen.findByRole('button', { name: 'Cuenta' }));
  expect(screen.getByText('Acceso y contacto')).toBeTruthy();
  expect(screen.queryByText('Google Calendar')).toBeNull();
  fireEvent.changeText(screen.getByLabelText('Teléfono'), '+34 600 123 456');
  fireEvent.press(screen.getByRole('button', { name: 'Google' }));
  await screen.findByText('Google Calendar');
  expect(screen.queryByText('Acceso y contacto')).toBeNull();
  expect(calendarService.connectGoogleCalendar).not.toHaveBeenCalled();
  expect(professionalService.updateComprehensiveProfile).not.toHaveBeenCalled();
  fireEvent.press(screen.getByRole('button', { name: 'Cuenta' }));
  expect(screen.getByLabelText('Teléfono').props.value).toBe('+34 600 123 456');
});

test('Account shows a recommended phone badge until saving, including on incomplete existing profiles', async () => {
  const incomplete = { ...profile, professionalType: null, specialties: [], offersInPerson: true, insuranceUploaded: false };
  jest.mocked(professionalService.getComprehensiveProfile).mockResolvedValue(incomplete);
  jest.mocked(professionalService.updateComprehensiveProfile).mockImplementation(async data => ({ ...incomplete, phone: data.phone ?? '' }));
  render(<SpecialistProfileScreen />);
  await screen.findByLabelText('Teléfono recomendado pendiente');
  expect(screen.queryByText(/Añade un teléfono para que el equipo/)).toBeNull();
  fireEvent.press(screen.getByRole('button', { name: 'Cuenta' }));
  expect(screen.getByText('Recomendado')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Cuenta', selected: true })).toBeTruthy();
  expect(screen.queryByText('Pendiente')).toBeNull();
  fireEvent.changeText(screen.getByLabelText('Teléfono'), '600 123 456');
  expect(screen.getByLabelText('Teléfono recomendado pendiente')).toBeTruthy();
  await act(async () => fireEvent.press(screen.getByText('Guardar')));
  expect(professionalService.updateComprehensiveProfile).toHaveBeenLastCalledWith({ phone: '600 123 456' });
  expect(mockUpdateUser).toHaveBeenCalledWith({ phone: '600 123 456' });
  fireEvent.press(screen.getByRole('button', { name: 'Información profesional' }));
  expect(screen.queryByLabelText('Teléfono recomendado pendiente')).toBeNull();
  fireEvent.press(screen.getByRole('button', { name: 'Cuenta' }));
  fireEvent.changeText(screen.getByLabelText('Teléfono'), '');
  await act(async () => fireEvent.press(screen.getByText('Guardar')));
  expect(professionalService.updateComprehensiveProfile).toHaveBeenLastCalledWith({ phone: '' });
  expect(screen.getByLabelText('Teléfono recomendado pendiente')).toBeTruthy();
});

test('a failed phone save keeps the recommendation and the draft for retry', async () => {
  jest.mocked(professionalService.updateComprehensiveProfile).mockRejectedValueOnce(new Error('Error de prueba'));
  render(<SpecialistProfileScreen />);
  fireEvent.press(await screen.findByRole('button', { name: 'Cuenta' }));
  fireEvent.changeText(screen.getByLabelText('Teléfono'), '600 123 456');
  await act(async () => fireEvent.press(screen.getByText('Guardar')));
  expect(screen.getByLabelText('Teléfono recomendado pendiente')).toBeTruthy();
  expect(screen.getByLabelText('Teléfono').props.value).toBe('600 123 456');
  expect(showAppAlert).toHaveBeenCalledWith(expect.anything(), 'No se pudo guardar el perfil', 'Error de prueba');
});

test('a saved phone does not show a recommendation', async () => {
  jest.mocked(professionalService.getComprehensiveProfile).mockResolvedValue({ ...profile, phone: '+34600123456' });
  render(<SpecialistProfileScreen />);
  fireEvent.press(await screen.findByRole('button', { name: 'Cuenta' }));
  expect(screen.queryByLabelText('Teléfono recomendado pendiente')).toBeNull();
  expect(screen.queryByText('Recomendado')).toBeNull();
  expect(screen.getByLabelText('Teléfono').props.value).toBe('+34600123456');
});

test('editing more than the phone still validates incomplete professional fields', async () => {
  jest.mocked(professionalService.getComprehensiveProfile).mockResolvedValue({ ...profile, professionalType: null, specialties: [] });
  render(<SpecialistProfileScreen />);
  const experience = await screen.findByLabelText('Años de experiencia (opcional)');
  fireEvent.changeText(experience, '3');
  fireEvent.press(screen.getByRole('button', { name: 'Cuenta' }));
  fireEvent.changeText(screen.getByLabelText('Teléfono'), '600 123 456');
  fireEvent.press(screen.getByText('Guardar'));
  expect(professionalService.updateComprehensiveProfile).not.toHaveBeenCalled();
  expect(showAppAlert).toHaveBeenCalledWith(expect.anything(), 'Falta el tipo profesional', expect.any(String));
});

test('a Google navigation entry opens the new tab without exposing account settings', async () => {
  mockRouteParams = { initialTab: 'google' };
  render(<SpecialistProfileScreen />);
  await screen.findByText('Google Calendar');
  expect(screen.getByRole('button', { name: 'Google', selected: true })).toBeTruthy();
  expect(screen.queryByText('Acceso y contacto')).toBeNull();
  expect(mockNavigation.setParams).toHaveBeenCalledWith({ initialTab: undefined, initialSection: undefined });
});

test('a location reminder opens Consultation even when in-person sessions are still off', async () => {
  mockRouteParams = { initialTab: 'information', initialSection: 'location' };
  render(<SpecialistProfileScreen />);
  await screen.findByText('Sesiones presenciales');
  expect(screen.getByRole('header', { name: 'Consulta' })).toBeTruthy();
  expect(mockNavigation.setParams).toHaveBeenCalledWith({ initialTab: undefined, initialSection: undefined });
});

test('an insurance reminder opens Credentials and the policy upload', async () => {
  useMobileViewport();
  mockRouteParams = { initialSection: 'insurance' };
  render(<SpecialistProfileScreen />);
  await screen.findByText('Subir póliza PDF');
  expect(screen.getByRole('header', {name: 'Credenciales'})).toBeTruthy();
  expect(screen.queryByRole('header', {name: 'Secciones del perfil'})).toBeNull();
});

test('existing account navigation still opens account settings', async () => {
  mockRouteParams = { initialTab: 'account' };
  render(<SpecialistProfileScreen />);
  await screen.findByText('Acceso y contacto');
  const updates = await screen.findByLabelText('Recibir novedades de HERA por correo');
  expect(updates.props.value).toBe(false);
  expect(screen.getByRole('button', { name: 'Cuenta', selected: true })).toBeTruthy();
  expect(screen.queryByText('Google Calendar')).toBeNull();
});

test('withdrawing alone bypasses unrelated incomplete profile fields and saves once', async () => {
  const incomplete = {...profile, specialties: [], professionalType: null, perspective: {religionCode: 'catholic', hasPublication: true, hasDeclaration: true}};
  jest.mocked(professionalService.getComprehensiveProfile).mockResolvedValue(incomplete);
  let finishSave: (value: professionalService.SpecialistProfileData) => void = () => {throw new Error('Not started');};
  jest.mocked(professionalService.updateComprehensiveProfile).mockImplementation(() => new Promise(resolve => {finishSave = resolve;}));
  render(<SpecialistProfileScreen />);
  fireEvent.press(await screen.findByText('Retirar perspectiva de prueba'));
  const saveButton = screen.getByText('Guardar');
  fireEvent.press(saveButton);
  fireEvent.press(saveButton);
  expect(professionalService.updateComprehensiveProfile).toHaveBeenCalledTimes(1);
  expect(professionalService.updateComprehensiveProfile).toHaveBeenCalledWith({perspectiveOperation: {action: 'delete'}});
  await act(async () => {finishSave({...incomplete, perspective: {religionCode: null, hasPublication: false, hasDeclaration: false}});});
});

test('a rejected withdrawal keeps the draft available to retry', async () => {
  jest.mocked(professionalService.getComprehensiveProfile).mockResolvedValue({...profile, perspective: {religionCode: 'catholic', hasPublication: true, hasDeclaration: true}});
  jest.mocked(professionalService.updateComprehensiveProfile).mockRejectedValue(new Error('Error de prueba'));
  render(<SpecialistProfileScreen />);
  fireEvent.press(await screen.findByText('Retirar perspectiva de prueba'));
  fireEvent.press(screen.getByText('Guardar'));
  await waitFor(() => expect(showAppAlert).toHaveBeenCalledWith(expect.anything(), 'No se pudo guardar el perfil', 'Error de prueba'));
  await act(async () => fireEvent.press(screen.getByText('Reintentar')));
  expect(professionalService.updateComprehensiveProfile).toHaveBeenCalledTimes(2);
});

test('a migrated profile can acknowledge its review without changing valid selections', async () => {
  jest.mocked(professionalService.getComprehensiveProfile).mockResolvedValue({...profile, matchingNeedsReview: true});
  jest.mocked(professionalService.updateComprehensiveProfile).mockResolvedValue({...profile, matchingNeedsReview: false});
  render(<SpecialistProfileScreen />);
  await screen.findByLabelText('Título profesional (opcional)');
  expect(screen.queryByText('Guardar')).toBeNull();
  fireEvent.press(screen.getByRole('checkbox', {name: 'He revisado mis especialidades y enfoques'}));
  await act(async () => fireEvent.press(screen.getByText('Guardar')));
  expect(professionalService.updateComprehensiveProfile).toHaveBeenCalledWith({
    specialties: profile.specialties, customSpecialties: [],
    therapeuticApproaches: profile.therapeuticApproaches, customTherapeuticApproaches: [],
  });
  expect(screen.queryByText('Guardar')).toBeNull();
});

test('saving an unrelated change locks the review checkbox and keeps the acknowledgement available afterwards', async () => {
  const legacy = { ...profile, matchingNeedsReview: true };
  jest.mocked(professionalService.getComprehensiveProfile).mockResolvedValue(legacy);
  let complete: (saved: professionalService.SpecialistProfileData) => void = () => { throw new Error('Save did not start'); };
  jest.mocked(professionalService.updateComprehensiveProfile).mockImplementationOnce(() => new Promise(resolve => { complete = resolve; }));
  render(<SpecialistProfileScreen />);
  fireEvent.changeText(await screen.findByLabelText('Título profesional (opcional)'), 'Título de prueba');
  fireEvent.press(screen.getByText('Guardar'));
  const checkbox = () => screen.getByRole('checkbox', {name: 'He revisado mis especialidades y enfoques'});
  expect(checkbox()).toBeDisabled();
  fireEvent.press(checkbox());
  expect(professionalService.updateComprehensiveProfile).toHaveBeenCalledWith({professionalTitle: 'Título de prueba'});
  await act(async () => complete({...legacy, professionalTitle: 'Título de prueba'}));
  expect(checkbox()).toBeEnabled();
  fireEvent.press(checkbox());
  expect(checkbox()).toBeChecked();
  expect(screen.getByText('Guardar')).toBeTruthy();
});

test('legacy agenda settings navigation redirects to Agenda and clears the old tab', async () => {
  mockRouteParams = { initialTab: 'agenda' };
  render(<SpecialistProfileScreen />);
  await waitFor(() => expect(mockNavigation.dispatch).toHaveBeenCalledWith({ type: 'NAVIGATE', payload: { name: 'ProfessionalSessions', params: { openAgendaSettings: true }, pop: true } }));
  expect(mockNavigation.setParams).toHaveBeenCalledWith({ initialTab: undefined });
  expect(screen.queryByRole('button', { name: 'Agenda y reservas' })).toBeNull();
});


test('age can be hidden or birth date cleared without completing unrelated profile fields', async () => {
  const incomplete = {...profile, professionalType: null, specialties: [], birthDate: '1990-10-28', showAge: true};
  jest.mocked(professionalService.getComprehensiveProfile).mockResolvedValue(incomplete);
  jest.mocked(professionalService.updateComprehensiveProfile).mockImplementation(async data => ({...incomplete, ...data}));
  render(<SpecialistProfileScreen />);
  fireEvent.press(await screen.findByLabelText('Mostrar mi edad en el perfil'));
  await act(async () => fireEvent.press(screen.getByText('Guardar')));
  expect(professionalService.updateComprehensiveProfile).toHaveBeenLastCalledWith({showAge: false});
  expect(screen.getByText('28/10/1990')).toBeTruthy();
  fireEvent.press(screen.getByLabelText('Borrar fecha de nacimiento'));
  await act(async () => fireEvent.press(screen.getByText('Guardar')));
  expect(professionalService.updateComprehensiveProfile).toHaveBeenLastCalledWith({birthDate: null});
});

test('a private PDF upload preserves the consultation draft and permits a partial save before approval', async () => {
  const pending = { ...profile, insuranceUploaded: true, insuranceReviewStatus: 'PENDING' as const };
  jest.mocked(DocumentPicker.getDocumentAsync).mockResolvedValue({
    canceled: false, assets: [{ lastModified: 0, name: 'poliza-ficticia.pdf', uri: 'file:///poliza-ficticia.pdf', mimeType: 'application/pdf' }],
  });
  jest.mocked(professionalService.uploadInsuranceDocument).mockResolvedValue(pending);
  jest.mocked(professionalService.updateComprehensiveProfile).mockImplementation(async changes => ({ ...pending, ...changes }));
  render(<SpecialistProfileScreen />);
  fireEvent.changeText(await screen.findByLabelText('Título profesional (opcional)'), 'Edición de prueba');
  fireEvent.press(screen.getByText('Sesiones presenciales'));
  jest.mocked(professionalService.searchMunicipalities).mockResolvedValue([{code: '28079', name: 'Madrid', country: 'España', region: 'Madrid'}]);
  fireEvent.changeText(screen.getByLabelText('Ciudad o municipio'), 'Madr');
  fireEvent.press(await screen.findByRole('button', {name: 'Madrid · España'}));
  fireEvent.press(screen.getByText('Guardar'));
  expect(showAppAlert).toHaveBeenCalledWith(expect.anything(), 'Falta la póliza', expect.any(String), expect.any(Array));
  fireEvent.press(screen.getByText('Subir póliza en Credenciales'));
  await act(async () => fireEvent.press(screen.getByText('Subir póliza PDF')));
  expect(screen.getByText('Póliza subida · En revisión')).toBeTruthy();
  expect(professionalService.updateComprehensiveProfile).not.toHaveBeenCalled();
  fireEvent.press(screen.getByText('Continuar con la ubicación'));
  expect(screen.getByLabelText('Ciudad o municipio').props.value).toBe('Madrid');
  await act(async () => fireEvent.press(screen.getByText('Guardar')));
  expect(professionalService.updateComprehensiveProfile).toHaveBeenCalledWith({
    offersInPerson: true, professionalTitle: 'Edición de prueba', officeMunicipalityCode: '28079',
  });
  expect(screen.getByText('La ubicación sigue oculta para los pacientes.')).toBeTruthy();
});

test('rejected insurance keeps the reason and only confirmed deletion disables the saved modality', async () => {
  jest.mocked(professionalService.getComprehensiveProfile).mockResolvedValue({
    ...profile, offersOnline: true, offersInPerson: true, insuranceUploaded: true, insuranceReviewStatus: 'REJECTED',
    insuranceRejectedReason: 'Documento de prueba caducado',
  });
  jest.mocked(professionalService.deleteInsuranceDocument).mockResolvedValue({
    insuranceUploaded: false, offersInPerson: false, insuranceReviewStatus: 'NOT_UPLOADED',
  });
  render(<SpecialistProfileScreen />);
  fireEvent.changeText(await screen.findByLabelText('Título profesional (opcional)'), 'Otro título');
  expect(screen.getByText(/Documento de prueba caducado/)).toBeTruthy();
  fireEvent.press(screen.getByText('Revisar póliza en Credenciales'));
  fireEvent.press(screen.getByText('Eliminar póliza'));
  const actions = jest.mocked(showAppAlert).mock.lastCall?.[3] ?? [];
  expect(actions.map(action => action.text)).toEqual(['Cancelar', 'Eliminar']);
  expect(professionalService.deleteInsuranceDocument).not.toHaveBeenCalled();
  await act(async () => actions.find(action => action.text === 'Eliminar')?.onPress?.());
  fireEvent.press(screen.getByText('Volver a Consulta'));
  expect(screen.getByRole('checkbox', { name: /Sesiones presenciales/ }).props.accessibilityState.checked).toBe(false);
  expect(screen.getByRole('checkbox', { name: /Sesiones online/ }).props.accessibilityState.checked).toBe(true);
  expect(screen.getByLabelText('Título profesional (opcional)').props.value).toBe('Otro título');
});

test('clipboard denial shows the saved URL and does not announce a successful copy', async () => {
  jest.mocked(professionalService.getVerificationStatus).mockResolvedValue({verificationStatus: 'VERIFIED'});
  jest.mocked(Clipboard.setStringAsync).mockResolvedValue(false);
  render(<SpecialistProfileScreen />);
  fireEvent.press(await screen.findByRole('button', {name: 'Enlace público'}));
  await act(async () => fireEvent.press(screen.getByText('Copiar enlace')));
  expect(showAppAlert).toHaveBeenCalledWith(expect.anything(), 'No se pudo copiar el enlace', expect.stringContaining('/especialista/'));
  expect(screen.queryByText('Enlace copiado al portapapeles')).toBeNull();
});
