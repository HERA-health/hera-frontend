import { SimpleDropdown } from '../../../components/common/SimpleDropdown';
import React from 'react';
import { View } from 'react-native';
import { act, fireEvent, render, renderHook, waitFor } from '@testing-library/react-native';
import { BillingScreen } from '../BillingScreen';
import { useBillingInvoiceList } from '../useBillingInvoiceList';
import type { ProfessionalBillingSection } from '../../../constants/types';
import { billingService, type Invoice, type PaginatedInvoices } from '../../../services/billingService';

let mockIsFocused = true;
let mockInitialSection: ProfessionalBillingSection | undefined;
const mockSetParams = jest.fn(({ initialSection }: { initialSection?: ProfessionalBillingSection }) => {
  mockInitialSection = initialSection;
});
const mockPrepareTarget = jest.fn();
const mockListeners = new Set<() => void>();

jest.mock('@react-navigation/native', () => {
  const ReactModule = jest.requireActual<typeof React>('react');
  return {
    useNavigation: () => ({ navigate: jest.fn(), setParams: mockSetParams }),
    useRoute: () => ({ params: { initialSection: mockInitialSection } }),
    useFocusEffect: (effect: () => void | (() => void)) => ReactModule.useEffect(() => {
      if (mockIsFocused) return effect();
    }, [effect, mockIsFocused]),
  };
});
jest.mock('../../../contexts/ThemeContext', () => ({
  useTheme: () => ({ theme: jest.requireActual('../../../constants/theme').lightTheme, isDark: false }),
}));
jest.mock('../../../contexts/AuthContext', () => ({ useAuth: () => ({ user: { name: 'Profesional QA', email: 'qa@example.invalid' } }) }));
jest.mock('../../../contexts/ProfileCompletionContext', () => ({ useProfileCompletion: () => ({ refresh: jest.fn() }) }));
jest.mock('../../../components/common/alert', () => ({
  useAppAlert: () => ({ confirm: async () => true }), useAppAlertState: () => ({ isVisible: false }), showAppAlert: jest.fn(),
}));
jest.mock('../../../components/onboarding/professionalTourContext', () => ({
  useProfessionalTourAutoStart: jest.fn(), useProfessionalTourStepPreparation: jest.fn(),
}));
jest.mock('../../../components/onboarding/TourTarget', () => ({
  TourTarget: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
jest.mock('../../../components/onboarding/useProfessionalTourScrollPreparation', () => ({
  useProfessionalTourScrollPreparation: () => ({ scrollRef: { current: null }, scrollProps: {}, prepareTarget: mockPrepareTarget }),
}));
jest.mock('../../../hooks/useGeneralRateLimit', () => ({ useFocusedRateLimitRecovery: jest.fn() }));
jest.mock('../../../services/analyticsService', () => ({ trackScreen: jest.fn() }));
jest.mock('../../../services/dashboardService', () => ({
  subscribeProfessionalHomeChanges: (listener: () => void) => {
    mockListeners.add(listener);
    return () => mockListeners.delete(listener);
  },
}));
jest.mock('../../../services/billingService', () => ({
  billingService: { issueInvoice: jest.fn(), sendInvoice: jest.fn(), getInvoices: jest.fn(), getSummary: jest.fn(), getConfig: jest.fn(), updateBillingConfig: jest.fn() },
}));

const invoice: Invoice & { invoiceNumber: string } = {
  id: 'invoice-qa', specialistId: 'specialist-qa', clientId: 'client-qa', sessionId: 'session-qa',
  invoiceNumber: 'FS-2026-040', invoiceKind: 'SIMPLIFIED', subtotal: 70, vatRate: 0, vatAmount: 0,
  total: 70, ivaIncluded: true, baseImponible: 70, concept: 'Sesión sintética', sessionDate: '2026-10-01T10:00:00Z',
  durationMinutes: 60, status: 'DRAFT', sentAt: null, paidAt: null, internalNotes: null,
  createdAt: '2026-10-01T11:00:00Z', updatedAt: '2026-10-01T11:00:00Z',
  client: { id: 'client-qa', firstName: 'Ana', lastName: 'Garcia', user: null }, recipientFiscalName: 'Ana Garcia',
};
const page = (rows: Invoice[] = [invoice], current = 1): PaginatedInvoices => ({ invoices: rows, total: rows.length, page: current, totalPages: 1 });

beforeEach(() => {
  mockIsFocused = true;
  mockInitialSection = undefined;
  mockSetParams.mockClear();
  mockPrepareTarget.mockClear();
  mockListeners.clear();
  jest.mocked(billingService.getInvoices).mockReset().mockResolvedValue(page());
  jest.mocked(billingService.getConfig).mockReset().mockResolvedValue({ id: 'specialist-qa', pricePerSession: 70,
    firstVisitFree: false, slotDuration: 60, tariffs: [], invoicePrefix: 'F', invoiceNextNumber: 1,
    simplifiedInvoicePrefix: 'FS', simplifiedInvoiceNextNumber: 1, fullInvoicePrefix: 'F', fullInvoiceNextNumber: 1,
    vatRate: 0, applyVat: false, vatExemptReason: null, invoiceLogoUrl: null, invoiceAccentColor: null,
    bankIban: null, paymentConditions: null, fiscalName: 'QA', fiscalAddress: 'Dirección sintética', fiscalNif: '00000000T',
    autoGenerateInvoice: true, autoSendToClient: false, sendInvoiceCopyTo: null });
  jest.mocked(billingService.updateBillingConfig).mockReset().mockImplementation(async config => ({
    ...await billingService.getConfig(), ...config,
  }));
  jest.mocked(billingService.getSummary).mockReset().mockResolvedValue({
    period: { year: 2026, month: 10 }, collectedPreviousMonth: 100, invoicedThisMonth: 230,
    invoicedPreviousMonth: 200, pendingCollectionAmount: 60, pendingCollectionCount: 2,
    grossThisMonth: 0, grossThisYear: 0,
    refundedThisMonth: 0, refundedThisYear: 0, refundsAwaitingBankDate: 0, totalThisMonth: 0, totalThisYear: 0,
    invoiceCountThisMonth: 0, paidInvoiceCountThisMonth: 0, pendingCount: 1 });
});

it.each(['invoiceGeneration', 'invoiceDelivery'] as const)('scrolls to %s without changing billing preferences', async section => {
  mockInitialSection = section;
  render(<BillingScreen />);
  await waitFor(() => expect(mockPrepareTarget).toHaveBeenCalledWith('professional.billing.automation'));
  expect(mockSetParams).toHaveBeenCalledWith({ initialSection: undefined });
  expect(mockPrepareTarget).toHaveBeenCalledTimes(1);
  expect(billingService.updateBillingConfig).not.toHaveBeenCalled();
});

it('keeps the existing fiscal shortcut in edit mode without saving changes', async () => {
  mockInitialSection = 'fiscal';
  const view = render(<BillingScreen />);
  await waitFor(() => expect(mockPrepareTarget).toHaveBeenCalledWith('professional.billing.fiscal'));
  expect(view.getByLabelText('Guardar datos fiscales')).toBeTruthy();
  expect(mockSetParams).toHaveBeenCalledWith({ initialSection: undefined });
  expect(billingService.updateBillingConfig).not.toHaveBeenCalled();
});

it('issues a draft without sending an email and distinguishes the preview', async () => {
  jest.mocked(billingService.getInvoices).mockResolvedValue(page([{ ...invoice, invoiceNumber: null }]));
  jest.mocked(billingService.issueInvoice).mockResolvedValue({ ...invoice, issuedAt: '2026-10-02T10:00:00Z' });
  const measure = jest.spyOn(View.prototype, 'measure').mockImplementation(callback => callback(0, 0, 28, 28, 400, 40));
  const view = render(<BillingScreen />);
  expect(await view.findByText('Sin número')).toBeTruthy();
  expect(view.getByLabelText('Descargar vista previa del borrador')).toBeTruthy();
  fireEvent.press(view.getByLabelText('Acciones del borrador'));
  measure.mockRestore();
  fireEvent.press(await view.findByText('Emitir sin enviar'));
  await waitFor(() => expect(billingService.issueInvoice).toHaveBeenCalledWith(invoice.id));
  expect(billingService.sendInvoice).not.toHaveBeenCalled();
});

it('prevents a second issuance of a numbered invoice awaiting payment', async () => {
  jest.mocked(billingService.getInvoices).mockResolvedValue(page([{ ...invoice, issuedAt: '2026-10-02T10:00:00Z' }]));
  const measure = jest.spyOn(View.prototype, 'measure').mockImplementation(callback => callback(0, 0, 28, 28, 400, 40));
  const view = render(<BillingScreen />);
  expect(await view.findByText('Emitida sin enviar al paciente')).toBeTruthy();
  expect(view.getByText('Por cobrar')).toBeTruthy();
  fireEvent.press(await view.findByLabelText('Acciones de factura FS-2026-040'));
  measure.mockRestore();
  expect(await view.findByText('Marcar como pagada')).toBeTruthy();
  expect(view.queryByText('Emitir sin enviar')).toBeNull();
});

it('allows sending after recording payment for an invoice issued without email', async () => {
  const paid: Invoice = { ...invoice, status: 'PAID', issuedAt: '2026-10-02T10:00:00Z', paidAt: '2026-10-03T10:00:00Z' };
  jest.mocked(billingService.getInvoices).mockResolvedValue(page([paid]));
  jest.mocked(billingService.issueInvoice).mockClear();
  jest.mocked(billingService.sendInvoice).mockClear().mockResolvedValue({ ...paid, sentAt: '2026-10-04T10:00:00Z' });
  const view = render(<BillingScreen />);
  expect(await view.findByText('Emitida sin enviar al paciente')).toBeTruthy();
  expect(view.getByText('Pagada')).toBeTruthy();
  fireEvent.press(view.getByLabelText('Enviar factura FS-2026-040'));
  await waitFor(() => expect(billingService.sendInvoice).toHaveBeenCalledWith(paid.id));
  expect(billingService.issueInvoice).not.toHaveBeenCalled();
});

it('renders the saved invoice even when the summary fails', async () => {
  jest.mocked(billingService.getSummary).mockRejectedValue(new Error('Resumen no disponible'));
  const view = render(<BillingScreen />);
  await waitFor(() => expect(view.getByText(invoice.invoiceNumber)).toBeTruthy());
  expect(view.getByText('Resumen de facturación no disponible.')).toBeTruthy();
  expect(view.queryByText('Aún no hay borradores ni facturas')).toBeNull();
  expect(billingService.getInvoices).toHaveBeenCalledTimes(1);
});

it('shows four monetary metrics and comparisons without substituting delivery counts or net collections', async () => {
  const summary = await billingService.getSummary();
  jest.mocked(billingService.getSummary).mockResolvedValue({ ...summary, grossThisMonth: 170,
    totalThisMonth: 150, refundsAwaitingBankDate: 1, pendingCount: 99 });
  const view = render(<BillingScreen />);
  await waitFor(() => expect(view.getByText('Cobrado este mes')).toBeTruthy());
  for (const text of ['€170,00','€60,00','€230,00','2','↗ +70%','↗ +15%']) expect(view.getByText(text)).toBeTruthy();
  expect(view.queryByText('€150,00')).toBeNull();
  expect(view.queryByText('99')).toBeNull();
  expect(view.queryByText('Pendientes de envío')).toBeNull();
});

it('pending shortcut clears search and pagination and requests the collection filter', async () => {
  const view = render(<BillingScreen />);
  await waitFor(() => expect(view.getByText('Cobrado este mes')).toBeTruthy());
  fireEvent.changeText(view.getByLabelText('Buscar paciente'), 'Ana');
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 350)); });
  await waitFor(() => expect(billingService.getInvoices).toHaveBeenLastCalledWith({page:1,limit:10,clientName:'Ana'}));
  fireEvent.press(view.getByLabelText('Ver pendiente de cobro'));
  await waitFor(() => expect(billingService.getInvoices).toHaveBeenLastCalledWith({page:1,limit:10,collectionStatus:'pending'}));
  expect(view.getByLabelText('Buscar paciente').props.value).toBe('');
});

it('pending hook resets to requested page without passing the delivery status', async () => {
  const { result } = renderHook(useBillingInvoiceList);
  await act(async () => { await result.current.loadInvoices(3, 'all', ''); });
  await act(async () => { await result.current.loadInvoices(1, 'pending', ''); });
  expect(billingService.getInvoices).toHaveBeenLastCalledWith({page:1,limit:10,collectionStatus:'pending'});
});

it('refreshes existing rows silently and preserves them if the background request fails', async () => {
  const { result } = renderHook(useBillingInvoiceList);
  await act(async () => { await result.current.loadInvoices(1, 'all', ''); });
  let reject: ((reason: Error) => void) | undefined;
  jest.mocked(billingService.getInvoices).mockReturnValueOnce(new Promise((_, fail) => { reject = fail; }));
  let refresh: Promise<void> | undefined;
  await act(async () => { refresh = result.current.loadInvoices(1, 'all', '', true); });
  expect(result.current.invoicesLoading).toBe(false);
  expect(result.current.invoices).toEqual([invoice]);
  await act(async () => { reject?.(new Error('Sin conexión')); await refresh; });
  expect(result.current.invoices).toEqual([invoice]);
  expect(result.current.invoiceListError).toBeNull();
  expect(result.current.invoiceRefreshError).toBe('Sin conexión');
  await act(async () => { await result.current.loadInvoices(1, 'all', '', true); });
  expect(result.current.invoiceRefreshError).toBeNull();
});

it('does not poll before the first load or compete with a filter change', async () => {
  const { result } = renderHook(useBillingInvoiceList);
  await act(async () => { await result.current.loadInvoices(1, 'all', '', true); });
  expect(billingService.getInvoices).not.toHaveBeenCalled();
  await act(async () => { await result.current.loadInvoices(1, 'all', ''); });
  let resolve: ((value: PaginatedInvoices) => void) | undefined;
  jest.mocked(billingService.getInvoices).mockReturnValueOnce(new Promise(done => { resolve = done; }));
  let filtered: Promise<void> | undefined;
  await act(async () => { filtered = result.current.loadInvoices(1, 'pending', ''); });
  await act(async () => { await result.current.loadInvoices(1, 'all', '', true); });
  expect(billingService.getInvoices).toHaveBeenCalledTimes(2);
  await act(async () => { resolve?.(page([])); await filtered; });
  expect(result.current.invoices).toEqual([]);
});

it('keeps delivery failure separate from the collection badge', async () => {
  jest.mocked(billingService.getInvoices).mockResolvedValue(page([{ ...invoice,
    emailNotifications: [{ recipientKind: 'PATIENT', status: 'FAILED', attemptCount: 1, lastError: 'DELIVERY_FAILED' }],
  }]));
  const view = render(<BillingScreen />);
  await waitFor(() => expect(view.getByText('Envío pendiente. Revisa los datos o vuelve a intentarlo.')).toBeTruthy());
  expect(view.getByText('Por cobrar')).toBeTruthy();
  expect(view.getByText('Reintentar envío')).toBeTruthy();
  expect(view.queryByLabelText('Enviar factura FS-2026-040')).toBeNull();
});

it('does not wait for a slow summary to display invoices', async () => {
  jest.mocked(billingService.getSummary).mockReturnValue(new Promise(() => undefined));
  const view = render(<BillingScreen />);
  await waitFor(() => expect(view.getByText(invoice.invoiceNumber)).toBeTruthy());
});

it('keeps invoices visible but does not expose default settings while configuration is pending', async () => {
  const config = await billingService.getConfig();
  let resolveConfig: ((value: typeof config) => void) | undefined;
  jest.mocked(billingService.getConfig).mockReturnValueOnce(new Promise(resolve => { resolveConfig = resolve; }));
  const view = render(<BillingScreen />);
  await waitFor(() => expect(view.getByText(invoice.invoiceNumber)).toBeTruthy());
  expect(view.queryByText('Crear borradores automáticamente')).toBeNull();
  await act(async () => { resolveConfig?.(config); });
  await waitFor(() => expect(view.getByText('Crear borradores automáticamente')).toBeTruthy());
});

it('shows a configuration failure and retries without hiding invoices or editing unknown settings', async () => {
  mockInitialSection = 'invoiceDelivery';
  jest.mocked(billingService.getConfig).mockRejectedValueOnce(new Error('Configuración no disponible'));
  const view = render(<BillingScreen />);
  await waitFor(() => expect(view.getByText('No se pudo cargar la configuración de facturación')).toBeTruthy());
  expect(view.getByText(invoice.invoiceNumber)).toBeTruthy();
  expect(view.queryByText('Crear borradores automáticamente')).toBeNull();
  await waitFor(() => expect(mockPrepareTarget).toHaveBeenCalledWith('professional.billing.automation'));
  expect(mockSetParams).not.toHaveBeenCalled();
  mockPrepareTarget.mockClear();
  fireEvent.press(view.getByText('Reintentar configuración'));
  await waitFor(() => expect(view.getByText('Crear borradores automáticamente')).toBeTruthy());
  await waitFor(() => expect(mockPrepareTarget).toHaveBeenCalledWith('professional.billing.automation'));
  expect(mockSetParams).toHaveBeenCalledWith({ initialSection: undefined });
  expect(billingService.updateBillingConfig).not.toHaveBeenCalled();
  expect(billingService.getConfig).toHaveBeenCalledTimes(2);
});

it('displays a loading error instead of an empty history, then retries successfully', async () => {
  jest.mocked(billingService.getInvoices).mockRejectedValueOnce(new Error('Demasiadas solicitudes'));
  const view = render(<BillingScreen />);
  await waitFor(() => expect(view.getByText('No se pudieron cargar las facturas')).toBeTruthy());
  expect(view.queryByText('Aún no hay borradores ni facturas')).toBeNull();
  fireEvent.press(view.getByText('Reintentar'));
  await waitFor(() => expect(view.getByText(invoice.invoiceNumber)).toBeTruthy());
  expect(view.queryByText('No se pudieron cargar las facturas')).toBeNull();
  expect(billingService.getInvoices).toHaveBeenCalledTimes(2);
});

it.each(['fiscalName', 'fiscalNif', 'fiscalAddress'] as const)('blocks activation without saved %s and explains how to complete it', async field => {
  const config = await billingService.getConfig();
  jest.mocked(billingService.getConfig).mockResolvedValue({ ...config, autoGenerateInvoice: false, [field]: '   ' });
  const view = render(<BillingScreen />);
  await waitFor(() => expect(view.getByLabelText('Crear borradores automáticamente')).toBeTruthy());
  expect(view.getByLabelText('Crear borradores automáticamente')).toBeDisabled();
  expect(view.getByText(/Para crear borradores automáticamente, completa y guarda/)).toBeTruthy();
  fireEvent(view.getByLabelText('Crear borradores automáticamente'), 'valueChange', true);
  expect(billingService.updateBillingConfig).not.toHaveBeenCalled();
});

it('allows activation with saved fiscal data and keeps switches disabled until the save finishes', async () => {
  const config = await billingService.getConfig();
  jest.mocked(billingService.getConfig).mockResolvedValue({ ...config, autoGenerateInvoice: false });
  let resolveSave: ((value: Awaited<ReturnType<typeof billingService.updateBillingConfig>>) => void) | undefined;
  jest.mocked(billingService.updateBillingConfig).mockReturnValueOnce(new Promise(resolve => { resolveSave = resolve; }));
  const view = render(<BillingScreen />);
  await waitFor(() => expect(view.getByLabelText('Crear borradores automáticamente')).toBeTruthy());
  expect(view.getByLabelText('Crear borradores automáticamente')).not.toBeDisabled();
  fireEvent(view.getByLabelText('Crear borradores automáticamente'), 'valueChange', true);
  await waitFor(() => expect(billingService.updateBillingConfig).toHaveBeenCalledWith({ autoGenerateInvoice: true }));
  expect(view.getByLabelText('Crear borradores automáticamente')).toBeDisabled();
  await act(async () => { resolveSave?.({ ...config, autoGenerateInvoice: true }); });
  await waitFor(() => expect(view.getByLabelText('Crear borradores automáticamente')).not.toBeDisabled());
});

it('allows disabling legacy automatic generation even when fiscal data is missing', async () => {
  const config = await billingService.getConfig();
  jest.mocked(billingService.getConfig).mockResolvedValue({ ...config, fiscalNif: null, autoSendToClient: true });
  const view = render(<BillingScreen />);
  await waitFor(() => expect(view.getByLabelText('Crear borradores automáticamente')).toBeTruthy());
  expect(view.getByLabelText('Crear borradores automáticamente')).not.toBeDisabled();
  fireEvent(view.getByLabelText('Crear borradores automáticamente'), 'valueChange', false);
  await waitFor(() => expect(billingService.updateBillingConfig).toHaveBeenCalledWith({ autoGenerateInvoice: false, autoSendToClient: false }));
});

it('saving the fiscal form unlocks activation and does not overwrite automation or numbering', async () => {
  const config = await billingService.getConfig();
  jest.mocked(billingService.getConfig).mockResolvedValue({ ...config, fiscalNif: null, autoGenerateInvoice: false });
  const view = render(<BillingScreen />);
  await waitFor(() => expect(view.getByLabelText('Crear borradores automáticamente')).toBeDisabled());
  fireEvent.press(view.getByLabelText('Editar datos fiscales'));
  fireEvent.changeText(view.getByLabelText('NIF'), '00000000T');
  fireEvent.press(view.getByLabelText('Guardar datos fiscales'));
  await waitFor(() => expect(view.getByLabelText('Crear borradores automáticamente')).not.toBeDisabled());
  expect(billingService.updateBillingConfig).toHaveBeenCalledWith({ fiscalName: 'QA', fiscalNif: '00000000T',
    vatRate: 0, applyVat: false, bankIban: '', paymentConditions: '', paymentInstructions: '' });
});

it('keeps legacy addresses as a reference and saves structured fields without a competing full address', async () => {
  const view = render(<BillingScreen />);
  await waitFor(() => expect(view.getByLabelText('Editar datos fiscales')).toBeTruthy());
  fireEvent.press(view.getByLabelText('Editar datos fiscales'));
  expect(view.getByText('Dirección guardada')).toBeTruthy();
  expect(view.getByText('Dirección sintética')).toBeTruthy();
  for (const label of ['Calle y número', 'Código postal', 'Ciudad', 'País']) expect(view.getByLabelText(label).props.value).toBe('');
  fireEvent.changeText(view.getByLabelText('Calle y número'), 'C/ Ejemplo 12');
  fireEvent.changeText(view.getByLabelText('Código postal'), '08008');
  fireEvent.changeText(view.getByLabelText('Ciudad'), 'Barcelona');
  fireEvent.changeText(view.getByLabelText('País'), 'España');
  fireEvent.press(view.getByLabelText('Guardar datos fiscales'));
  await waitFor(() => expect(view.getByText('08008 Barcelona')).toBeTruthy());
  const payload = jest.mocked(billingService.updateBillingConfig).mock.calls.at(-1)?.[0];
  expect(payload).toEqual(expect.objectContaining({ fiscalStreetAddress: 'C/ Ejemplo 12', fiscalPostalCode: '08008', fiscalCity: 'Barcelona', fiscalCountry: 'España' }));
  expect(payload).not.toHaveProperty('fiscalAddress');
  fireEvent.press(view.getByLabelText('Editar datos fiscales'));
  expect(view.queryByText('Dirección guardada')).toBeNull();
  expect(view.getByLabelText('Código postal').props.value).toBe('08008');
  expect(view.getByLabelText('País').props.value).toBe('España');
});

it('restores the disabled automation setting when the backend rejects activation', async () => {
  const config = await billingService.getConfig();
  jest.mocked(billingService.getConfig).mockResolvedValue({ ...config, autoGenerateInvoice: false });
  jest.mocked(billingService.updateBillingConfig).mockRejectedValueOnce(new Error('Completa los datos fiscales guardados'));
  const view = render(<BillingScreen />);
  await waitFor(() => expect(view.getByLabelText('Crear borradores automáticamente')).toBeTruthy());
  fireEvent(view.getByLabelText('Crear borradores automáticamente'), 'valueChange', true);
  await waitFor(() => expect(view.getByLabelText('Crear borradores automáticamente').props.value).toBe(false));
  expect(view.getByLabelText('Crear borradores automáticamente')).not.toBeDisabled();
  expect(billingService.updateBillingConfig).toHaveBeenCalledTimes(1);
});

it('refreshes when a session changes while Facturación remains mounted', async () => {
  jest.mocked(billingService.getInvoices).mockResolvedValueOnce(page([]));
  const view = render(<BillingScreen />);
  await waitFor(() => expect(view.getByText('Aún no hay borradores ni facturas')).toBeTruthy());
  await act(async () => { mockListeners.forEach(listener => listener()); });
  await waitFor(() => expect(view.getByText(invoice.invoiceNumber)).toBeTruthy());
  expect(billingService.getInvoices).toHaveBeenCalledTimes(2);
});

it('ignores an older summary response after a newer billing refresh', async () => {
  const oldSummary = await billingService.getSummary();
  let resolveOld: ((value: typeof oldSummary) => void) | undefined;
  jest.mocked(billingService.getSummary)
    .mockReturnValueOnce(new Promise(resolve => { resolveOld = resolve; }))
    .mockResolvedValue({ ...oldSummary, totalThisMonth: 123.45, grossThisMonth: 123.45, invoiceCountThisMonth: 2 });
  const view = render(<BillingScreen />);
  await waitFor(() => expect(view.getByText(invoice.invoiceNumber)).toBeTruthy());
  await act(async () => { mockListeners.forEach(listener => listener()); });
  await waitFor(() => expect(view.getByText('€123,45')).toBeTruthy());
  await act(async () => { resolveOld?.(oldSummary); });
  expect(view.getByText('€123,45')).toBeTruthy();
});

it('reloads all invoices on reentry after selecting an empty status filter', async () => {
  const getInvoices = jest.mocked(billingService.getInvoices);
  getInvoices.mockResolvedValueOnce(page()).mockResolvedValueOnce(page([])).mockResolvedValue(page());
  const view = render(<BillingScreen />);
  await waitFor(() => expect(view.getByText(invoice.invoiceNumber)).toBeTruthy());
  fireEvent.press(view.getByText('Pendientes de cobro'));
  await waitFor(() => expect(view.getByText('No hay facturas que coincidan con estos filtros')).toBeTruthy());
  mockIsFocused = false;
  view.rerender(<BillingScreen />);
  mockIsFocused = true;
  view.rerender(<BillingScreen />);
  await waitFor(() => expect(view.getByText(invoice.invoiceNumber)).toBeTruthy());
  expect(getInvoices.mock.calls.at(-1)?.[0]).toEqual({ page: 1, limit: 10 });
});

it('ignores an older successful response after a newer filtered request', async () => {
  let resolveOld: ((value: PaginatedInvoices) => void) | undefined;
  jest.mocked(billingService.getInvoices).mockReturnValueOnce(new Promise(resolve => { resolveOld = resolve; }));
  const { result } = renderHook(useBillingInvoiceList);
  let old: Promise<void> | undefined;
  await act(async () => { old = result.current.loadInvoices(1, 'all', ''); });
  await act(async () => { await result.current.loadInvoices(1, 'DRAFT', ' Ana Garcia '); });
  await act(async () => { resolveOld?.(page([])); await old; });
  expect(result.current.invoices).toEqual([invoice]);
  expect(result.current.invoiceListError).toBeNull();
  expect(billingService.getInvoices).toHaveBeenLastCalledWith({ page: 1, limit: 10, status: 'DRAFT', clientName: 'Ana Garcia' });
});

it('ignores an older failed request after a successful retry', async () => {
  let rejectOld: ((reason: Error) => void) | undefined;
  jest.mocked(billingService.getInvoices).mockReturnValueOnce(new Promise((_, reject) => { rejectOld = reject; }));
  const { result } = renderHook(useBillingInvoiceList);
  let old: Promise<void> | undefined;
  await act(async () => { old = result.current.loadInvoices(1, 'all', ''); });
  await act(async () => { await result.current.loadInvoices(1, 'all', ''); });
  await act(async () => { rejectOld?.(new Error('Respuesta antigua')); await old; });
  expect(result.current.invoices).toEqual([invoice]);
  expect(result.current.invoiceListError).toBeNull();
  expect(result.current.invoicesLoading).toBe(false);
});

it.each([
  { generate: false, send: false, message: 'Tú decides cuándo crear, emitir y enviar cada factura.' },
  { generate: true, send: false, message: 'El borrador queda sin número y sin enviar. Puedes revisarlo antes de emitirlo.' },
  { generate: true, send: true, message: 'Al completar una sesión, HERA asigna el número definitivo y envía la factura al paciente.' },
])('explains the outcome of completing a session with generation=$generate and sending=$send', async ({ generate, send, message }) => {
  const config = await billingService.getConfig();
  jest.mocked(billingService.getConfig).mockResolvedValue({ ...config, autoGenerateInvoice: generate, autoSendToClient: send });
  const view = render(<BillingScreen />);
  expect(await view.findByText(message)).toBeTruthy();
});

it('keeps the email copy independent of automatic issuance', async () => {
  const view = render(<BillingScreen />);
  await waitFor(() => expect(view.getByLabelText('Crear borradores automáticamente')).toBeTruthy());
  expect(view.getByLabelText('Crear borradores automáticamente').props.value).toBe(true);
  expect(view.getByLabelText('Emitir y enviar automáticamente').props.value).toBe(false);
  expect(view.getByLabelText('Recibir una copia por correo').props.value).toBe(false);
  fireEvent(view.getByLabelText('Recibir una copia por correo'), 'valueChange', true);
  await waitFor(() => expect(billingService.updateBillingConfig).toHaveBeenCalledWith({ sendInvoiceCopyTo: 'qa@example.invalid' }));
  await waitFor(() => expect(view.getByLabelText('Recibir una copia por correo')).not.toBeDisabled());
  expect(view.getByLabelText('Emitir y enviar automáticamente').props.value).toBe(false);
  expect(view.getByText(/El borrador queda sin número y sin enviar/)).toBeTruthy();
  fireEvent(view.getByLabelText('Emitir y enviar automáticamente'), 'valueChange', true);
  await waitFor(() => expect(billingService.updateBillingConfig).toHaveBeenCalledWith({ autoSendToClient: true }));
  expect(await view.findByText(/HERA asigna el número definitivo y envía la factura al paciente/)).toBeTruthy();
});


it('saves the selected payment method and patient-facing instructions', async () => {
  const view = render(<BillingScreen />);
  await waitFor(() => expect(view.getByLabelText('Editar datos fiscales')).toBeTruthy());
  fireEvent.press(view.getByLabelText('Editar datos fiscales'));
  expect(view.getByText(/Las simplificadas no muestran este domicilio/)).toBeTruthy();
  expect(view.getByLabelText('Establecimiento y registro').props.value).toBe('');
  fireEvent.changeText(view.getByLabelText('Establecimiento y registro'), 'Consulta de ejemplo, Barcelona');
  const paymentDropdown = view.UNSAFE_getAllByType(SimpleDropdown).find(node => node.props.accessibilityLabel === 'Métodos de pago');
  if (!paymentDropdown) throw new Error('Payment dropdown missing');
  fireEvent(paymentDropdown, 'select', 'Bizum');
  fireEvent.changeText(view.getByLabelText('Instrucciones de pago'), '600000000');
  fireEvent.press(view.getByLabelText('Guardar datos fiscales'));
  await waitFor(() => expect(billingService.updateBillingConfig).toHaveBeenCalledWith(expect.objectContaining({ paymentConditions: 'Bizum', paymentInstructions: '600000000', invoiceLegalDetails: 'Consulta de ejemplo, Barcelona' })));
});


it('preserves legacy payment text when saving unrelated fiscal fields', async () => {
  const config = await billingService.getConfig();
  jest.mocked(billingService.getConfig).mockResolvedValue({ ...config, paymentConditions: 'Transferencia a 30 días', bankIban: 'LEGACY-IBAN' });
  const view = render(<BillingScreen />);
  await waitFor(() => expect(view.getByLabelText('Editar datos fiscales')).toBeTruthy());
  fireEvent.press(view.getByLabelText('Editar datos fiscales'));
  expect(view.getByText('Transferencia a 30 días')).toBeTruthy();
  fireEvent.press(view.getByLabelText('Guardar datos fiscales'));
  await waitFor(() => expect(billingService.updateBillingConfig).toHaveBeenCalledWith(expect.objectContaining({ paymentConditions: 'Transferencia a 30 días', bankIban: 'LEGACY-IBAN', paymentInstructions: '' })));
});


it('explains numbering and previews both series while editing without saving automatically', async () => {
  const year = new Date().getFullYear();
  const view = render(<BillingScreen />);
  await waitFor(() => expect(view.getByLabelText('Editar numeración')).toBeTruthy());
  expect(view.queryByText('Cómo leer una factura · ejemplo')).toBeNull();
  expect(view.queryByLabelText('Prefijo de factura simplificada')).toBeNull();
  expect(view.getByLabelText(`Siguiente factura simplificada: FS-${year}-001`)).toBeTruthy();
  fireEvent.press(view.getByLabelText('Editar numeración'));
  fireEvent.changeText(view.getByLabelText('Prefijo de factura simplificada'), 'era');
  fireEvent.changeText(view.getByLabelText('Siguiente número de factura simplificada'), '9');
  expect(view.getByLabelText(`Vista previa simplificada: ERA-${year}-009`)).toBeTruthy();
  expect(view.getByLabelText(`Vista previa completa: F-${year}-001`)).toBeTruthy();
  expect(billingService.updateBillingConfig).not.toHaveBeenCalled();
  fireEvent.press(view.getByLabelText('Cancelar edición de numeración'));
  expect(view.getByLabelText(`Siguiente factura simplificada: FS-${year}-001`)).toBeTruthy();
  expect(view.queryByText('Cómo leer una factura · ejemplo')).toBeNull();
});

it('saves numbering through the existing contract and rejects duplicate series', async () => {
  const view = render(<BillingScreen />);
  await waitFor(() => expect(view.getByLabelText('Editar numeración')).toBeTruthy());
  fireEvent.press(view.getByLabelText('Editar numeración'));
  fireEvent.changeText(view.getByLabelText('Prefijo de factura simplificada'), 'F');
  expect(view.getByLabelText('Guardar numeración')).toBeDisabled();
  fireEvent.changeText(view.getByLabelText('Prefijo de factura simplificada'), 'ERA');
  fireEvent.changeText(view.getByLabelText('Siguiente número de factura simplificada'), '296');
  expect(view.getByLabelText('Guardar numeración')).not.toBeDisabled();
  await act(async () => { fireEvent.press(view.getByLabelText('Guardar numeración')); });
  expect(billingService.updateBillingConfig).toHaveBeenCalled();
  await waitFor(() => expect(view.queryByLabelText('Guardar numeración')).toBeNull());
  expect(billingService.updateBillingConfig).toHaveBeenCalledWith({ simplifiedInvoicePrefix: 'ERA', simplifiedInvoiceNextNumber: 296, fullInvoicePrefix: 'F', fullInvoiceNextNumber: 1 });
});


it('keeps the numbering modal open on save failure and allows dismissal without changing the summary', async () => {
  jest.mocked(billingService.updateBillingConfig).mockRejectedValueOnce(new Error('No se pudo guardar'));
  const view = render(<BillingScreen />);
  await waitFor(() => expect(view.getByLabelText('Editar numeración')).toBeTruthy());
  fireEvent.press(view.getByLabelText('Editar numeración'));
  fireEvent.changeText(view.getByLabelText('Prefijo de factura simplificada'), 'NEW');
  fireEvent.press(view.getByLabelText('Guardar numeración'));
  await waitFor(() => expect(view.getByText('No se pudo guardar')).toBeTruthy());
  fireEvent.press(view.getByLabelText('Cerrar formulario'));
  expect(view.queryByLabelText('Guardar numeración')).toBeNull();
  expect(view.getByLabelText(`Siguiente factura simplificada: FS-${new Date().getFullYear()}-001`)).toBeTruthy();
});
