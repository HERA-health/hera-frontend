import { api } from './api';
import { getErrorMessage } from '../constants/errors';
import { Platform, Linking } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import { buildImageFormData, type UploadAsset } from '../utils/multipartUpload';
import { notifyProfessionalHomeChanged } from './dashboardService';

// ============================================================================
// TYPES
// ============================================================================

export interface BillingSummary {
  period: { year: number; month: number };
  collectedPreviousMonth: number;
  invoicedThisMonth: number;
  invoicedPreviousMonth: number;
  pendingCollectionAmount: number;
  pendingCollectionCount: number;
  activeDeliveryCount?: number;
  unsentReviewCount?: number;
  grossThisMonth: number;
  grossThisYear: number;
  refundedThisMonth: number;
  refundedThisYear: number;
  refundsAwaitingBankDate: number;
  totalThisMonth: number;
  totalThisYear: number;
  invoiceCountThisMonth: number;
  paidInvoiceCountThisMonth: number;
  pendingCount: number;
}

export interface Invoice {
  emailNotifications?: Array<{ recipientKind: 'PATIENT' | 'SPECIALIST'; status: 'PENDING' | 'FAILED' | 'SENT' | 'CANCELLED'; attemptCount: number; lastError: string | null }>;
  paymentBookingId?: string | null;
  patientPackageId?: string | null;
  id: string;
  specialistId: string;
  clientId: string;
  sessionId: string | null;
  invoiceNumber: string | null;
  invoiceKind: InvoiceKind;
  subtotal: number;
  vatRate: number;
  vatAmount: number;
  total: number;
  ivaIncluded: boolean;
  baseImponible: number | null;
  concept: string;
  sessionDate: string | null;
  durationMinutes: number | null;
  status: InvoiceStatus;
  issuedAt?: string | null;
  sentAt: string | null;
  paidAt: string | null;
  internalNotes: string | null;
  issuerPaymentConditions?: string | null;
  issuerPaymentInstructions?: string | null;
  createdAt: string;
  updatedAt: string;
  client: {
    id: string;
    firstName?: string | null;
    lastName?: string | null;
    email?: string | null;
    user: { name: string; email: string } | null;
  };
  recipientFiscalName?: string | null;
  session?: {
    id: string;
    date: string;
    type: string;
  } | null;
}

export type InvoiceKind = 'SIMPLIFIED' | 'FULL';

export interface SessionInvoiceSummary {
  id: string;
  clientId: string;
  sessionId: string | null;
  invoiceNumber: string | null;
  invoiceKind: InvoiceKind;
  status: InvoiceStatus;
}

export interface AttachableInvoiceSummary {
  issuedAt?: string | null;
  id: string;
  clientId: string;
  sessionId: string | null;
  invoiceNumber: string | null;
  invoiceKind: InvoiceKind;
  status: InvoiceStatus;
  total: number;
  concept: string;
  sessionDate: string | null;
  createdAt: string;
  sentAt: string | null;
}

export type InvoiceStatus = 'DRAFT' | 'SENT' | 'PAID' | 'CANCELLED';

export interface InvoiceFilters {
  collectionStatus?: 'pending';
  status?: InvoiceStatus;
  invoiceKind?: InvoiceKind;
  month?: number;
  year?: number;
  clientId?: string;
  clientName?: string;
  page?: number;
  limit?: number;
}

export interface PaginatedInvoices {
  invoices: Invoice[];
  total: number;
  page: number;
  totalPages: number;
}

export interface CreateInvoiceData {
  clientId: string;
  sessionId?: string;
  invoiceKind?: InvoiceKind;
  concept: string;
  subtotal: number;
  vatRate?: number;
  vatAmount?: number;
  sessionDate?: string;
  durationMinutes?: number;
  ivaIncluded?: boolean;
  baseImponible?: number;
  internalNotes?: string;
  paymentConditions?: string;
  paymentInstructions?: string;
}

export interface UpdateInvoiceData {
  clientId?: string;
  invoiceKind?: InvoiceKind;
  concept?: string;
  subtotal?: number;
  vatRate?: number;
  vatAmount?: number;
  sessionDate?: string | null;
  durationMinutes?: number | null;
  ivaIncluded?: boolean;
  baseImponible?: number;
  internalNotes?: string;
  paymentConditions?: string;
  paymentInstructions?: string;
}

export interface BillingConfig {
  invoicePrefix?: string;
  invoiceNextNumber?: number;
  simplifiedInvoicePrefix?: string;
  simplifiedInvoiceNextNumber?: number;
  fullInvoicePrefix?: string;
  fullInvoiceNextNumber?: number;
  vatRate?: number;
  vatExemptReason?: string | null;
  invoiceLogoUrl?: string | null;
  invoiceAccentColor?: string | null;
  bankIban?: string;
  paymentConditions?: string;
  paymentInstructions?: string;
  fiscalName?: string;
  fiscalAddress?: string;
  invoiceLegalDetails?: string | null;
  fiscalStreetAddress?: string;
  fiscalPostalCode?: string;
  fiscalCity?: string;
  fiscalCountry?: string;
  fiscalNif?: string;
  autoGenerateInvoice?: boolean;
  autoSendToClient?: boolean;
  sendInvoiceCopyTo?: string | null;
  applyVat?: boolean;
}

export interface TariffItem {
  id: string;
  name: string;
  price: number;
  durationMinutes: number;
  isDefault: boolean;
  isActive: boolean;
  description?: string;
}

export interface TariffsConfig {
  tariffs: TariffItem[];
  firstVisitFree: boolean;
}

export interface UnbilledSession {
  id: string;
  date: string;
  duration: number;
  type: string;
}

export interface SpecialistBillingData {
  id: string;
  invoicePrefix: string | null;
  invoiceNextNumber: number;
  simplifiedInvoicePrefix: string | null;
  simplifiedInvoiceNextNumber: number;
  fullInvoicePrefix: string | null;
  fullInvoiceNextNumber: number;
  vatRate: number | null;
  applyVat: boolean;
  vatExemptReason: string | null;
  invoiceLogoUrl: string | null;
  invoiceAccentColor: string | null;
  bankIban: string | null;
  paymentConditions: string | null;
  paymentInstructions?: string | null;
  fiscalName: string | null;
  fiscalAddress: string | null;
  invoiceLegalDetails?: string | null;
  fiscalStreetAddress?: string | null;
  fiscalPostalCode?: string | null;
  fiscalCity?: string | null;
  fiscalCountry?: string | null;
  fiscalNif: string | null;
  autoGenerateInvoice: boolean;
  autoSendToClient: boolean;
  sendInvoiceCopyTo: string | null;
}

// ============================================================================
// API CALLS
// ============================================================================

export interface FullBillingConfig {
  id: string;
  pricePerSession: number;
  firstVisitFree: boolean;
  slotDuration: number | null;
  tariffs: TariffItem[] | null;
  invoicePrefix: string | null;
  invoiceNextNumber: number;
  simplifiedInvoicePrefix: string | null;
  simplifiedInvoiceNextNumber: number;
  fullInvoicePrefix: string | null;
  fullInvoiceNextNumber: number;
  vatRate: number | null;
  applyVat: boolean;
  vatExemptReason: string | null;
  invoiceLogoUrl: string | null;
  invoiceAccentColor: string | null;
  bankIban: string | null;
  paymentConditions: string | null;
  paymentInstructions?: string | null;
  fiscalName: string | null;
  fiscalAddress: string | null;
  invoiceLegalDetails?: string | null;
  fiscalStreetAddress?: string | null;
  fiscalPostalCode?: string | null;
  fiscalCity?: string | null;
  fiscalCountry?: string | null;
  fiscalNif: string | null;
  autoGenerateInvoice: boolean;
  autoSendToClient: boolean;
  sendInvoiceCopyTo: string | null;
}

export const billingService = {
  async getConfig(): Promise<FullBillingConfig> {
    try {
      const response = await api.get('/billing/config');
      return response.data.data;
    } catch (error: unknown) {
      throw new Error(getErrorMessage(error, 'No se pudo cargar la configuraci\u00F3n'));
    }
  },

  async getSummary(): Promise<BillingSummary> {
    try {
      const response = await api.get('/billing/summary');
      return response.data.data;
    } catch (error: unknown) {
      throw new Error(getErrorMessage(error, 'No se pudo cargar el resumen de facturación'));
    }
  },

  async getInvoices(filters?: InvoiceFilters): Promise<PaginatedInvoices> {
    try {
      const params = new URLSearchParams();
      if (filters?.collectionStatus) params.append('collectionStatus', filters.collectionStatus);
      if (filters?.status) params.append('status', filters.status);
      if (filters?.invoiceKind) params.append('invoiceKind', filters.invoiceKind);
      if (filters?.month) params.append('month', String(filters.month));
      if (filters?.year) params.append('year', String(filters.year));
      if (filters?.clientId) params.append('clientId', filters.clientId);
      if (filters?.clientName) params.append('clientName', filters.clientName);
      if (filters?.page) params.append('page', String(filters.page));
      if (filters?.limit) params.append('limit', String(filters.limit));

      const query = params.toString();
      const url = `/billing/invoices${query ? `?${query}` : ''}`;
      const response = await api.get(url);
      const data = response.data.data;
      return {
        invoices: data.invoices || [],
        total: data.total ?? 0,
        page: data.page ?? 1,
        totalPages: data.totalPages ?? 1,
      };
    } catch (error: unknown) {
      throw new Error(getErrorMessage(error, 'No se pudieron cargar las facturas'));
    }
  },

  async createInvoice(data: CreateInvoiceData): Promise<Invoice> {
    try {
      const response = await api.post('/billing/invoices', data);
      notifyProfessionalHomeChanged();
      return response.data.data;
    } catch (error: unknown) {
      throw new Error(getErrorMessage(error, 'No se pudo crear la factura'));
    }
  },

  async getInvoice(invoiceId: string): Promise<Invoice> {
    try {
      const response = await api.get(`/billing/invoices/${invoiceId}`);
      return response.data.data;
    } catch (error: unknown) {
      throw new Error(getErrorMessage(error, 'No se pudo cargar la factura'));
    }
  },

  async updateInvoice(invoiceId: string, data: UpdateInvoiceData): Promise<Invoice> {
    try {
      const response = await api.put(`/billing/invoices/${invoiceId}`, data);
      notifyProfessionalHomeChanged();
      return response.data.data;
    } catch (error: unknown) {
      throw new Error(getErrorMessage(error, 'No se pudo actualizar la factura'));
    }
  },

  async issueInvoice(invoiceId: string): Promise<Invoice> {
    try {
      const response = await api.post(`/billing/invoices/${invoiceId}/issue`);
      notifyProfessionalHomeChanged();
      return response.data.data;
    } catch (error: unknown) {
      throw new Error(getErrorMessage(error, 'No se pudo emitir la factura'));
    }
  },

  async sendInvoice(invoiceId: string): Promise<Invoice> {
    try {
      const response = await api.post(`/billing/invoices/${invoiceId}/send`);
      notifyProfessionalHomeChanged();
      return response.data.data;
    } catch (error: unknown) {
      throw new Error(getErrorMessage(error, 'No se pudo enviar la factura'));
    }
  },

  async cancelInvoice(invoiceId: string): Promise<Invoice> {
    try {
      const response = await api.delete(`/billing/invoices/${invoiceId}`);
      notifyProfessionalHomeChanged();
      return response.data.data;
    } catch (error: unknown) {
      throw new Error(getErrorMessage(error, 'No se pudo cancelar la factura'));
    }
  },

  async markInvoiceAsPaid(invoiceId: string): Promise<Invoice> {
    try {
      const response = await api.patch(`/billing/invoices/${invoiceId}/paid`);
      notifyProfessionalHomeChanged();
      return response.data.data;
    } catch (error: unknown) {
      throw new Error(getErrorMessage(error, 'No se pudo marcar la factura como pagada'));
    }
  },

  async downloadInvoice(invoiceId: string, invoiceNumber?: string | null): Promise<void> {
    try {
      const response = await api.get(`/billing/invoices/${invoiceId}/pdf`, {
        responseType: 'blob',
      });

      const fileName = invoiceNumber
        ? `factura-${invoiceNumber.replace(/\//g, '-')}.pdf`
        : `borrador-${invoiceId}.pdf`;

      if (Platform.OS === 'web') {
        const blob = new Blob([response.data], { type: 'application/pdf' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = fileName;
        a.click();
        URL.revokeObjectURL(url);
      } else {
        // On native, open the PDF endpoint URL in the system browser
        // The auth token is included in the blob request above;
        // for native viewing, use expo-web-browser with the API URL
        const blob = new Blob([response.data], { type: 'application/pdf' });
        const reader = new FileReader();
        reader.onloadend = async () => {
          const dataUrl = reader.result as string;
          await WebBrowser.openBrowserAsync(dataUrl);
        };
        reader.readAsDataURL(blob);
      }
    } catch (error: unknown) {
      throw new Error(getErrorMessage(error, 'No se pudo descargar la factura'));
    }
  },

  async updateBillingConfig(config: BillingConfig): Promise<SpecialistBillingData> {
    try {
      const response = await api.put('/billing/config', config);
      notifyProfessionalHomeChanged();
      return response.data.data;
    } catch (error: unknown) {
      throw new Error(getErrorMessage(error, 'No se pudo actualizar la configuración'));
    }
  },

  async updateTariffs(data: TariffsConfig): Promise<{ id: string; tariffs: TariffItem[]; pricePerSession: number; firstVisitFree: boolean; slotDuration: number }> {
    try {
      const response = await api.put('/billing/tariffs', data);
      return response.data.data;
    } catch (error: unknown) {
      throw new Error(getErrorMessage(error, 'No se pudieron actualizar las tarifas'));
    }
  },

  async getSessionsWithoutInvoice(clientId: string): Promise<UnbilledSession[]> {
    try {
      const response = await api.get(`/billing/sessions-without-invoice?clientId=${clientId}`);
      return response.data.data || [];
    } catch (error: unknown) {
      throw new Error(getErrorMessage(error, 'No se pudieron cargar las sesiones'));
    }
  },

  async generateInvoiceFromSession(sessionId: string): Promise<SessionInvoiceSummary> {
    try {
      const response = await api.post(`/billing/sessions/${sessionId}/invoice`);
      notifyProfessionalHomeChanged();
      return response.data.data;
    } catch (error: unknown) {
      throw new Error(getErrorMessage(error, 'No se pudo generar la factura de la sesión'));
    }
  },

  async getAttachableInvoicesForSession(sessionId: string): Promise<AttachableInvoiceSummary[]> {
    try {
      const response = await api.get(`/billing/sessions/${sessionId}/attachable-invoices`);
      return response.data.data ?? [];
    } catch (error: unknown) {
      throw new Error(getErrorMessage(error, 'No se pudieron cargar las facturas disponibles'));
    }
  },

  async attachInvoiceToSession(
    sessionId: string,
    invoiceId: string,
    sendToPatient = false
  ): Promise<SessionInvoiceSummary> {
    try {
      const response = await api.post(`/billing/sessions/${sessionId}/attach-invoice`, {
        invoiceId,
        sendToPatient,
      });
      notifyProfessionalHomeChanged();
      return response.data.data;
    } catch (error: unknown) {
      throw new Error(getErrorMessage(error, 'No se pudo enlazar la factura a la sesión'));
    }
  },

  async uploadInvoiceLogo(image: UploadAsset): Promise<Pick<SpecialistBillingData, 'id' | 'invoiceLogoUrl' | 'invoiceAccentColor'>> {
    try {
      const formData = await buildImageFormData('image', image, {}, 'invoice-logo');
      const response = await api.post('/billing/config/logo', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      return response.data.data;
    } catch (error: unknown) {
      throw new Error(getErrorMessage(error, 'No se pudo subir el logo'));
    }
  },
};
