// The delivery status stays DRAFT until email acceptance, even after issuance.
// Historical drafts can already have a reserved number, so it is not a status.
interface InvoiceState {
  status: string;
  issuedAt?: string | null;
  sentAt?: string | null;
  paidAt?: string | null;
  patientPackageId?: string | null;
  paymentBookingId?: string | null;
  emailNotifications?: readonly unknown[];
}

export const isEditableInvoiceDraft = (invoice: InvoiceState) =>
  invoice.status === 'DRAFT' && !invoice.issuedAt && !invoice.sentAt && !invoice.paidAt
  && !invoice.patientPackageId && !invoice.paymentBookingId && !invoice.emailNotifications?.length;

export function invoiceStatusLabel(invoice: InvoiceState) {
  if (invoice.status === 'CANCELLED') return 'Cancelada';
  if (invoice.status === 'PAID' || invoice.paidAt) return 'Pagada';
  if (isEditableInvoiceDraft(invoice)) return 'Borrador';
  return 'Emitida';
}
