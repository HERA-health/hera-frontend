import { isEditableInvoiceDraft, invoiceStatusLabel } from '../../utils/invoiceStatus';
import { fixedAmount } from '../../screens/collaborations/agreementShare';
import { paymentAmount } from '../../services/sessionPaymentService';
import { usePatientContinuity } from '../../screens/specialists/DirectoryContinuity';
import { SESSION_PAYMENTS_VISIBLE } from '../../config/sessionPayments';
import { useNavigation } from '@react-navigation/native';
import type { AppNavigationProp } from '../../constants/types';
import React, { useMemo } from 'react';
import {
  ActivityIndicator,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Button } from '../common/Button';
import { SessionMeetingControls } from '../professional/SessionMeetingControls';
import { downloadPackageInvoice } from '../../services/packageService';
import { showAppAlert, useAppAlert } from '../common/alert';
import { spacing } from '../../constants/colors';
import type { Theme } from '../../constants/theme';
import { useTheme } from '../../contexts/ThemeContext';
import type { ClinicSessionDetail } from '../../services/clinicService';
import type { ProfessionalSessionDetail } from '../../services/professionalService';
import {
  getSessionStatusLabel,
  getSessionStatusThemeKey,
  getSessionTypeLabel,
} from './sessionPresentation';

type AppointmentDetailMode = 'clinic-admin' | 'professional';

interface AppointmentDetailSheetProps {
  visible: boolean;
  embedded?: boolean;
  mode: AppointmentDetailMode;
  clinicSession?: ClinicSessionDetail | null;
  professionalSession?: ProfessionalSessionDetail | null;
  loading?: boolean;
  error?: string;
  processing?: boolean;
  onClose: () => void;
  onRetry?: () => void;
  onDirectoryReturned?: () => void;
  onCancel?: () => void;
  onConfirm?: () => void;
  onReschedule?: () => void;
  onComplete?: () => void;
  onJoinVideo?: () => void;
  onOpenNotes?: () => void;
  onOpenPatient?: () => void;
  onProposeReferral?: () => void;
  onOpenInvoice?: () => void;
}

const FINANCIAL_SOURCE_LABELS: Record<ClinicSessionDetail['financials']['source'], string> = {
  ACTIVE_INVOICE: 'Factura activa',
  CURRENT_SPECIALIST_CONFIG: 'Configuración actual',
  UNCONFIGURED: 'Sin porcentaje configurado',
};

const formatMoney = (amount?: number | null, currency = 'EUR'): string =>
  typeof amount === 'number'
    ? new Intl.NumberFormat('es-ES', {
        style: 'currency',
        currency,
        minimumFractionDigits: 2,
      }).format(amount)
    : 'Sin importe';

const formatPercentage = (value?: number | null): string =>
  typeof value === 'number' ? `${value.toFixed(2).replace(/\.00$/, '')}%` : 'Sin porcentaje';

const formatDate = (value?: string | null): string =>
  value
    ? new Date(value).toLocaleDateString('es-ES', {
        weekday: 'long',
        day: '2-digit',
        month: 'long',
        year: 'numeric',
      })
    : 'Sin fecha';

const formatTime = (value?: string | null): string =>
  value
    ? new Date(value).toLocaleTimeString('es-ES', {
        hour: '2-digit',
        minute: '2-digit',
      })
    : '--:--';

const formatTimeRange = (date?: string | null, duration = 0): string => {
  if (!date) return 'Sin hora';
  const start = new Date(date);
  const end = new Date(start.getTime() + duration * 60 * 1000);
  return `${formatTime(date)} - ${formatTime(end.toISOString())}`;
};

export function AppointmentDetailSheet({
  visible,
  embedded = false,
  mode,
  clinicSession,
  professionalSession,
  loading = false,
  error = '',
  processing = false,
  onClose,
  onRetry,
  onDirectoryReturned,
  onCancel,
  onConfirm,
  onReschedule,
  onComplete,
  onJoinVideo,
  onOpenNotes,
  onOpenPatient,
  onProposeReferral,
  onOpenInvoice,
}: AppointmentDetailSheetProps): React.ReactElement | null {
  const { theme } = useTheme();
  const navigation = useNavigation<AppNavigationProp>();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const detail = mode === 'clinic-admin' ? clinicSession : professionalSession;
  const statusThemeKey = detail ? getSessionStatusThemeKey(detail.status) : null;
  const statusPalette = statusThemeKey ? theme.status[statusThemeKey] : null;

  const patient = mode === 'clinic-admin'
    ? clinicSession?.patient
    : professionalSession?.client;
  const patientName = mode === 'clinic-admin'
    ? clinicSession?.patient.displayName
    : professionalSession?.client?.displayName
      || professionalSession?.client?.user?.name
      || 'Paciente';
  const patientEmail = mode === 'clinic-admin'
    ? clinicSession?.patient.email
    : professionalSession?.client?.primaryEmail
      || professionalSession?.client?.user?.email
      || professionalSession?.client?.email
      || null;
  const patientPhone = mode === 'clinic-admin'
    ? clinicSession?.patient.phone
    : professionalSession?.client?.primaryPhone
      || professionalSession?.client?.phone
      || null;
  const professionalName = mode === 'clinic-admin'
    ? clinicSession?.specialist.displayName
    : professionalSession?.professional.displayName;
  const professionalTitle = mode === 'clinic-admin'
    ? clinicSession?.specialist.professionalTitle
    : professionalSession?.professional.professionalTitle;
  const duration = detail?.bookedDuration ?? detail?.duration ?? 0;
  const priceAmount = mode === 'clinic-admin'
    ? clinicSession?.financials.priceAmount
    : professionalSession?.price.amount;
  const priceCurrency = mode === 'clinic-admin'
    ? clinicSession?.financials.currency
    : professionalSession?.price.currency;
  const isClinicManagedProfessionalSession = mode === 'professional'
    && professionalSession?.origin === 'CLINIC';
  const bookingLabel = mode === 'clinic-admin' || isClinicManagedProfessionalSession
    ? 'Servicio'
    : 'Tarifa';
  const bookingName = mode === 'clinic-admin'
    ? clinicSession?.bookedService?.name ?? 'Sin servicio asociado'
    : isClinicManagedProfessionalSession
      ? professionalSession?.bookedServiceName ?? 'Sin servicio asociado'
      : professionalSession?.price.tariffName ?? 'Sin tarifa';
  const canShowNotes = mode === 'professional'
    && Boolean(professionalSession?.clinicalTarget)
    && Boolean(onOpenNotes);
  const invoice = mode === 'clinic-admin' ? clinicSession?.invoice : professionalSession?.invoice;
  const packageUse = professionalSession?.packageUses?.[0];
  const packageAlert = useAppAlert();
  const canOpenInvoice = mode === 'professional'
    && professionalSession?.status === 'COMPLETED'
    && Boolean(professionalSession.invoice)
    && Boolean(onOpenInvoice);

  const directorySession = visible && !loading && !error && mode === 'professional'
    && !isClinicManagedProfessionalSession && professionalSession?.actions?.canCancel
    && ['CONFIRMED', 'PENDING'].includes(professionalSession.status)
    ? professionalSession : undefined;
  const directory = usePatientContinuity(directorySession?.clientId, directorySession ? {
    sessionId: directorySession.id,
    patientName: patientName ?? 'Paciente',
    date: directorySession.date,
    paymentId: directorySession.paymentBooking?.id,
    onDone: onDirectoryReturned ?? onRetry,
  } : undefined);

  if (!visible) return null;

  const sheet = (
    <View style={styles.backdrop}>
      <View
        style={styles.sheet}
        role="dialog"
        accessibilityViewIsModal
        aria-modal
        accessibilityLabel={mode === 'clinic-admin' ? 'Detalle de cita' : 'Tu cita'}
      >
          <View style={styles.header}>
            <View style={styles.headerIcon}>
              <Ionicons name="calendar-clear-outline" size={20} color={theme.primary} />
            </View>
            <View style={styles.headerCopy}>
              <Text style={styles.eyebrow}>
                {mode === 'clinic-admin' ? 'Detalle de cita' : 'Tu cita'}
              </Text>
              <Text style={styles.title} numberOfLines={2}>
                {patientName ?? 'Cita'}
              </Text>
            </View>
            <Button variant="ghost" size="small" onPress={onClose} disabled={processing}>
              Cerrar
            </Button>
          </View>

          {loading ? (
            <View style={styles.state}>
              <ActivityIndicator color={theme.primary} />
              <Text style={styles.stateText}>Cargando cita</Text>
            </View>
          ) : error ? (
            <View style={styles.state}>
              <Ionicons name="alert-circle-outline" size={24} color={theme.warning} />
              <Text style={styles.stateTitle}>No se pudo cargar la cita</Text>
              <Text style={styles.stateText}>{error}</Text>
              {onRetry ? (
                <Button variant="outline" size="medium" onPress={onRetry}>
                  Reintentar
                </Button>
              ) : null}
            </View>
          ) : detail ? (
            <>
              <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
                {mode === 'professional' && professionalSession?.status !== 'CANCELLED' && professionalSession?.invoiceCompletionIssue ? (
                  <Section title="Datos fiscales pendientes" icon="alert-circle-outline">
                    <Text style={styles.stateText}>{professionalSession.invoiceCompletionIssue}</Text>
                    <Button variant="outline" onPress={() => {
                      onClose();
                      if (professionalSession.billingReadiness?.correctionTarget === 'BILLING_SETTINGS') navigation.navigate('ProfessionalBilling', { initialSection: 'fiscal' });
                      else navigation.navigate('ClientProfile', { clientId: professionalSession.clientId, initialTab: 'summary', focusBillingEditor: true, returnAfterBillingSave: true });
                    }}>Completar datos</Button>
                  </Section>
                ) : null}
                <View style={styles.summaryBand}>
                  <View
                    style={[
                      styles.statusPill,
                      {
                        borderColor: statusPalette?.border ?? theme.border,
                        backgroundColor: statusPalette?.bg ?? theme.surface,
                      },
                    ]}
                  >
                    <View
                      style={[
                        styles.statusDot,
                        { backgroundColor: statusPalette?.text ?? theme.textMuted },
                      ]}
                    />
                    <Text
                      style={[
                        styles.statusText,
                        { color: statusPalette?.text ?? theme.textMuted },
                      ]}
                    >
                      {getSessionStatusLabel(detail.status)}
                    </Text>
                  </View>
                  {professionalSession?.origin === 'CLINIC' ? (
                    <View style={styles.contextPill}>
                      <Ionicons name="business-outline" size={14} color={theme.textSecondary} />
                      <Text style={styles.contextPillText}>Gestionada por clínica</Text>
                    </View>
                  ) : null}
                </View>
                {directory.action && !processing && (
                  <Button variant="outline" size="small" onPress={directory.action.onPress}>{directory.action.label}</Button>
                )}

                <Section title="Horario" icon="time-outline">
                  <InfoRow label="Fecha" value={formatDate(detail.date)} />
                  <InfoRow label="Hora" value={formatTimeRange(detail.date, duration)} />
                  <InfoRow label="Duración" value={`${duration} min`} />
                  <InfoRow label="Modalidad" value={getSessionTypeLabel(detail.type)} />
                  {mode === 'professional' && detail.type === 'PHONE_CALL' && <InfoRow label="Teléfono confirmado para esta cita" value={professionalSession?.sessionPhone ?? 'Confirma el destino con el paciente'} />}
                </Section>

                <Section title="Paciente" icon="person-outline">
                  <InfoRow label="Nombre" value={patientName ?? 'Sin nombre'} />
                  <InfoRow label="Email" value={patientEmail ?? 'Sin email'} />
                  <InfoRow label="Teléfono" value={patientPhone ?? 'Sin teléfono'} />
                  {patient && 'status' in patient ? (
                    <InfoRow label="Estado" value={patient.status === 'ACTIVE' ? 'Activo' : 'Archivado'} />
                  ) : null}
                </Section>

                {mode === 'professional' && detail.type === 'VIDEO_CALL' && detail.status === 'CONFIRMED' && <Section title="Videollamada" icon="videocam-outline"><SessionMeetingControls sessionId={detail.id} /></Section>}

                <Section title="Profesional" icon="medkit-outline">
                  <InfoRow label="Nombre" value={professionalName ?? 'Sin profesional'} />
                  <InfoRow label="Título" value={professionalTitle ?? 'Sin título informado'} />
                  {professionalSession?.clinicContext ? (
                    <InfoRow label="Clínica" value={professionalSession.clinicContext.clinicName} />
                  ) : null}
                </Section>

                {mode === 'professional' && professionalSession?.networkShare ? (
                  <Section title="Red profesional" icon="people-outline">
                    {professionalSession.networkShare.percentBps !== undefined && <InfoRow label="Reparto" value={'Versión ' + professionalSession.networkShare.version + ' · ' + (professionalSession.networkShare.fixedFeeCents == null ? professionalSession.networkShare.percentBps / 100 + '%' : 'Fijo por atención hasta ' + fixedAmount(professionalSession.networkShare.fixedFeeCents))} />}
                    {professionalSession.networkShare.originCents !== undefined && <InfoRow label="Comisión" value={paymentAmount(professionalSession.networkShare.originCents)} />}
    {professionalSession.networkShare.settledCents!=null && <InfoRow label="En periodos cerrados" value={paymentAmount(professionalSession.networkShare.settledCents)} />}
                    {professionalSession.networkShare.recipientCents !== null && <InfoRow label="Por atención" value={paymentAmount(professionalSession.networkShare.recipientCents)} />}
                    {professionalSession.networkShare.recipientCents === null && professionalSession.status === 'CONFIRMED' &&
                      <InfoRow label="Por atención" value="Pendiente de confirmar la asistencia" />}
                    <Button variant="outline" size="small" onPress={() => { onClose(); navigation.navigate('Collaborations', { id: professionalSession.networkShare!.agreementId, tab:'sessions' }); }}>Ver reparto de las sesiones</Button>
                  </Section>
                ) : null}
                {SESSION_PAYMENTS_VISIBLE && professionalSession?.paymentBooking && <Button variant="outline" onPress={() => { onClose(); navigation.navigate('SessionPayment', { bookingId: professionalSession.paymentBooking!.id }); }}>Ver cobro, devoluciones y documentos</Button>}
                <Section title="Precio" icon="cash-outline">
            <InfoRow label="Importe" value={professionalSession?.networkShare?.totalHidden ? 'Privado' : formatMoney(priceAmount, priceCurrency ?? 'EUR')} />
            {professionalSession?.networkShare?.invoicedByOrigin && (
              <InfoRow label="Factura" value="La emite quien derivó al paciente" />
            )}
            {professionalSession?.networkShare?.paymentManagedByOrigin && (
              <InfoRow label="Pago online" value="Lo gestiona quien derivó al paciente" />
            )}
                  <InfoRow
                    label={bookingLabel}
                    value={bookingName}
                  />
                  {invoice ? (
                    <InfoRow
                      label="Factura"
                      value={`${invoice.invoiceNumber ?? 'Sin número'} · ${invoiceStatusLabel(invoice)}`}
                    />
                  ) : null}
                </Section>

                {mode === 'clinic-admin' && clinicSession ? (
                  <Section title="Reparto" icon="pie-chart-outline">
                    <InfoRow
                      label="Base"
                      value={formatMoney(
                        clinicSession.financials.shareBaseAmount,
                        clinicSession.financials.currency
                      )}
                    />
                    <InfoRow
                      label="Profesional"
                      value={`${formatPercentage(clinicSession.financials.professionalSharePercentage)} · ${formatMoney(
                        clinicSession.financials.professionalShareAmount,
                        clinicSession.financials.currency
                      )}`}
                    />
                    <InfoRow
                      label="Clínica"
                      value={`${formatPercentage(clinicSession.financials.clinicSharePercentage)} · ${formatMoney(
                        clinicSession.financials.clinicShareAmount,
                        clinicSession.financials.currency
                      )}`}
                    />
                    <InfoRow
                      label="Origen"
                      value={FINANCIAL_SOURCE_LABELS[clinicSession.financials.source]}
                    />
                  </Section>
                ) : null}
              </ScrollView>

              <View style={styles.footer}>
                {mode === 'clinic-admin' ? (
                  <>
                    {clinicSession?.actions.canCancel && onCancel ? (
                      <Button
                        variant="outline"
                        size="medium"
                        onPress={onCancel}
                        disabled={processing}
                      >
                        Cancelar cita
                      </Button>
                    ) : null}
                    {clinicSession?.actions.canComplete && onComplete ? (
                      <Button
                        variant="primary"
                        size="medium"
                        onPress={onComplete}
                        disabled={processing}
                      >
                        Completar cita
                      </Button>
                    ) : null}
                  </>
                ) : (
                  <>

                    {!isClinicManagedProfessionalSession && professionalSession?.status === 'PENDING' && professionalSession.actions?.canConfirm && onConfirm ? <Button variant="primary" size="small" onPress={onConfirm} disabled={processing}>Confirmar</Button> : null}
                    {!isClinicManagedProfessionalSession && ['PENDING', 'CONFIRMED'].includes(professionalSession?.status ?? '') && professionalSession?.actions?.canCancel && onCancel ? <Button variant="outline" size="small" onPress={onCancel} disabled={processing}>{professionalSession.status === 'PENDING' ? 'Rechazar' : 'Cancelar cita'}</Button> : null}
                    {!isClinicManagedProfessionalSession && professionalSession?.status === 'CONFIRMED' && professionalSession.actions?.canModifySchedule && onReschedule ? <Button variant="outline" size="small" onPress={onReschedule} disabled={processing}>Modificar horario</Button> : null}
                    {onOpenPatient ? (
                      <Button
                        variant="outline"
                        size="medium"
                        onPress={onOpenPatient}
                        icon={<Ionicons name="person-circle-outline" size={18} color={theme.primary} />}
                      >
                        Ver ficha
                      </Button>
                    ) : null}
                    {onProposeReferral ? <Button variant="outline" size="small" onPress={onProposeReferral}>Derivar o colaborar</Button> : null}
                    {packageUse && <><Text style={{ color: theme.textPrimary }}>Incluida en bono · Sin importe adicional</Text><Button variant="outline" onPress={() => { void downloadPackageInvoice(packageUse.patientPackageId).catch(() => showAppAlert(packageAlert, 'Factura no disponible', 'No se pudo descargar la factura del bono. Reintenta desde la ficha del paciente.')); }}>Ver factura del bono</Button></>}
                    {canOpenInvoice && !packageUse ? (
                      <Button
                        variant="outline"
                        size="medium"
                        onPress={() => {
                          onOpenInvoice?.();
                        }}
                        icon={<Ionicons name="receipt-outline" size={18} color={theme.primary} />}
                      >
                        {professionalSession?.invoice && isEditableInvoiceDraft(professionalSession.invoice) ? 'Editar borrador' : 'Ver factura'}
                      </Button>
                    ) : null}
                    {canShowNotes ? (
                      <Button
                        variant="secondary"
                        size="medium"
                        onPress={() => {
                          onOpenNotes?.();
                        }}
                        icon={<Ionicons name="document-text-outline" size={18} color={theme.primary} />}
                      >
                        Abrir notas
                      </Button>
                    ) : null}
                    {professionalSession?.actions?.canJoinVideo && onJoinVideo ? (
                      <Button
                        variant="primary"
                        size="medium"
                        onPress={onJoinVideo}
                        icon={<Ionicons name="videocam-outline" size={18} color={theme.actionPrimaryText} />}
                      >
                        Unirse
                      </Button>
                    ) : null}
                  </>
                )}
              </View>
            </>
          ) : (
            <View style={styles.state}>
              <Ionicons name="calendar-outline" size={24} color={theme.textMuted} />
              <Text style={styles.stateText}>Selecciona una cita para ver su detalle.</Text>
            </View>
          )}
      </View>
    </View>
  );

  const content = (
    <>
      {!directory.showingDialog && sheet}
      {directory.dialog}
    </>
  );
  if (embedded) {
    return <View style={styles.embeddedLayer}>{content}</View>;
  }

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      {content}
    </Modal>
  );
}

function Section({
  title,
  icon,
  children,
}: {
  title: string;
  icon: keyof typeof Ionicons.glyphMap;
  children: React.ReactNode;
}): React.ReactElement {
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);

  return (
    <View style={styles.section}>
      <View style={styles.sectionHeader}>
        <Ionicons name={icon} size={17} color={theme.primary} />
        <Text style={styles.sectionTitle}>{title}</Text>
      </View>
      <View style={styles.rows}>{children}</View>
    </View>
  );
}

function InfoRow({
  label,
  value,
}: {
  label: string;
  value: string;
}): React.ReactElement {
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);

  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue}>{value}</Text>
    </View>
  );
}

const createStyles = (theme: Theme) =>
  StyleSheet.create({
    backdrop: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.overlay,
      padding: spacing.lg,
    },
    embeddedLayer: {
      ...StyleSheet.absoluteFill,
      zIndex: 10,
    },
    sheet: {
      width: '100%',
      maxWidth: 680,
      maxHeight: '92%',
      borderWidth: 1,
      borderColor: theme.border,
      borderRadius: 8,
      backgroundColor: theme.bgCard,
      overflow: 'hidden',
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      borderBottomWidth: 1,
      borderBottomColor: theme.border,
      padding: spacing.lg,
    },
    headerIcon: {
      width: 38,
      height: 38,
      borderRadius: 8,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.primaryAlpha12,
      borderWidth: 1,
      borderColor: theme.borderLight,
    },
    headerCopy: {
      flex: 1,
      minWidth: 0,
      gap: 2,
    },
    eyebrow: {
      color: theme.textMuted,
      fontFamily: theme.fontSansSemiBold,
      fontSize: 12,
      lineHeight: 16,
      textTransform: 'uppercase',
    },
    title: {
      color: theme.textPrimary,
      fontFamily: theme.fontSansBold,
      fontSize: 20,
      lineHeight: 26,
    },
    body: {
      padding: spacing.lg,
      gap: spacing.md,
    },
    summaryBand: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: spacing.sm,
      alignItems: 'center',
    },
    statusPill: {
      minHeight: 30,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
      borderWidth: 1,
      borderRadius: 8,
      paddingHorizontal: spacing.sm,
      paddingVertical: 5,
    },
    statusDot: {
      width: 8,
      height: 8,
      borderRadius: 4,
    },
    statusText: {
      fontFamily: theme.fontSansSemiBold,
      fontSize: 13,
      lineHeight: 18,
    },
    contextPill: {
      minHeight: 30,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
      borderWidth: 1,
      borderColor: theme.border,
      borderRadius: 8,
      backgroundColor: theme.bgMuted,
      paddingHorizontal: spacing.sm,
      paddingVertical: 5,
    },
    contextPillText: {
      color: theme.textSecondary,
      fontFamily: theme.fontSansSemiBold,
      fontSize: 13,
      lineHeight: 18,
    },
    section: {
      borderWidth: 1,
      borderColor: theme.border,
      borderRadius: 8,
      backgroundColor: theme.bg,
      overflow: 'hidden',
    },
    sectionHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      borderBottomWidth: 1,
      borderBottomColor: theme.borderLight,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      backgroundColor: theme.bgMuted,
    },
    sectionTitle: {
      color: theme.textPrimary,
      fontFamily: theme.fontSansBold,
      fontSize: 15,
      lineHeight: 21,
    },
    rows: {
      paddingHorizontal: spacing.md,
    },
    row: {
      minHeight: 40,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.md,
      borderBottomWidth: 1,
      borderBottomColor: theme.borderLight,
      paddingVertical: spacing.sm,
    },
    rowLabel: {
      color: theme.textMuted,
      fontFamily: theme.fontSansSemiBold,
      fontSize: 12,
      lineHeight: 17,
    },
    rowValue: {
      flex: 1,
      color: theme.textPrimary,
      fontFamily: theme.fontSans,
      fontSize: 14,
      lineHeight: 20,
      textAlign: 'right',
    },
    footer: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'flex-end',
      gap: spacing.sm,
      borderTopWidth: 1,
      borderTopColor: theme.border,
      padding: spacing.lg,
    },
    state: {
      minHeight: 260,
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.md,
      padding: spacing.xl,
    },
    stateTitle: {
      color: theme.textPrimary,
      fontFamily: theme.fontSansBold,
      fontSize: 18,
      lineHeight: 24,
      textAlign: 'center',
    },
    stateText: {
      color: theme.textSecondary,
      fontFamily: theme.fontSans,
      fontSize: 14,
      lineHeight: 21,
      textAlign: 'center',
    },
  });

export default AppointmentDetailSheet;
