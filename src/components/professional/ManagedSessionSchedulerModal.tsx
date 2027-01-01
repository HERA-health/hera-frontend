import { PackageAssignment } from '../packages/PackageAssignment';
import { SubscriptionActionLink } from '../subscriptions/SubscriptionActionLink';
import { StackActions, useIsFocused, useNavigation } from '@react-navigation/native';
import type { AppNavigationProp } from '../../constants/types';
import { billingReadinessFromError, type BillingReadiness } from '../../services/billingReadiness';
import type { PatientPackage } from '../../services/packageService';
import { PackageCoverage, frozenPackageOptions } from '../packages/PackageCoverage';
import { VideoSetupNotice } from './VideoSetupNotice';
import { loadPrivateCatalog, getManagedBookingQuote, type PrivateServiceOption } from '../../services/privateCatalogService';
import { PrivateServicePicker } from '../scheduling/PrivateServicePicker';
import { initialPrivateOption, privateOptionForModality } from '../../utils/privateServiceSelection';
import type { ManagedBookingQuote } from '../../services/sessionsService';
import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { useTheme } from '../../contexts/ThemeContext';
import { borderRadius, spacing } from '../../constants/colors';
import { Button } from '../common/Button';
import { Card } from '../common/Card';
import { AnimatedPressable } from '../common/AnimatedPressable';
import { SchedulerDateTimeSelector } from '../scheduling/SchedulerDateTimeSelector';
import type { SchedulerOpenPanel } from '../scheduling/schedulerTypes';
import type {
  Client,
  CreateManagedClientSessionInput,
  ManagedSessionSlotOption,
  SessionType,
} from '../../services/professionalService';
import {
  getManagedSessionSlotOptions,
  isManagedSessionBufferConflictError,
} from '../../services/professionalService';
import { validateManagedSessionSchedulerInput } from '../../utils/managedSessionSchedulerValidation';
import type { ManagedSessionSchedulerField } from '../../utils/managedSessionSchedulerValidation';
import {
  isManagedSessionDurationOption,
  isManagedSessionTimeOption,
  MANAGED_SESSION_DURATION_OPTIONS,
  parseManagedSessionTimeToMinutes,
} from '../../utils/managedSessionSchedulerOptions';
import {
  formatMadridDateKey,
  getMadridDateKey,
  MADRID_TIME_ZONE,
} from '../../utils/madridTime';
import {
  formatSchedulerMinutesAsTime,
  getMadridMinutesOfDay,
  getNextMadridSchedulerValue,
} from '../../utils/schedulerDateTime';
import { createProfessionalSchedulerSlots } from './managedSessionSchedulerAdapter';
import {
  getManagedSessionClientEmail,
  getManagedSessionClientName,
  ManagedSessionPatientAvatar,
  ManagedSessionPatientSelector,
} from './ManagedSessionPatientSelector';

type IconName = keyof typeof Ionicons.glyphMap;
type FormField = ManagedSessionSchedulerField | 'form';
type BufferConflictState = {
  input: CreateManagedClientSessionInput;
  bufferMinutes: number;
};
type SchedulerMode = 'create' | 'edit';

export interface ManagedSessionSchedulerInitialValues {
  paidOnline?: boolean;
  patientPackageId?: string;
  optionId?: string | null;
  serviceName?: string | null;
  clientId: string;
  date: string;
  duration: number;
  type: SessionType;
}

interface ManagedSessionSchedulerModalProps {
  visible: boolean;
  clients: Client[];
  initialClientId?: string | null;
  editingSessionId?: string | null;
  initialValues?: ManagedSessionSchedulerInitialValues | null;
  mode?: SchedulerMode;
  title?: string;
  saving?: boolean;
  onClose: () => void;
  onSubmit: (input: CreateManagedClientSessionInput) => Promise<void>;
}

const sessionTypes: Array<{ value: SessionType; label: string; icon: IconName }> = [
  { value: 'VIDEO_CALL', label: 'Videollamada', icon: 'videocam-outline' },
  { value: 'PHONE_CALL', label: 'Teléfono', icon: 'call-outline' },
  { value: 'IN_PERSON', label: 'Presencial', icon: 'location-outline' },
];

const formatDateLabel = (dateKey: string): string => {
  const label = formatMadridDateKey(dateKey, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  return label.charAt(0).toUpperCase() + label.slice(1);
};

const getEmailNoticeText = (
  email: string | null,
  isEditing: boolean,
  hasSelectedClient: boolean,
): string => {
  if (!hasSelectedClient) {
    return 'Selecciona un paciente para indicar dónde se enviará el aviso de la cita.';
  }

  if (email) {
    return isEditing
      ? `Se enviará un aviso con los cambios a ${email}.`
      : `Se enviará un aviso de la cita a ${email}.`;
  }

  return isEditing
    ? 'Este paciente no tiene email. La cita se modificará sin aviso por correo.'
    : 'Este paciente no tiene email. La cita se creará sin aviso por correo.';
};

const getInitialClientId = (clients: Client[], initialClientId?: string | null): string => {
  if (initialClientId && clients.some((client) => client.id === initialClientId)) {
    return initialClientId;
  }

  return '';
};

export function ManagedSessionSchedulerModal({
  visible,
  clients: suppliedClients,
  initialClientId,
  editingSessionId,
  initialValues,
  mode = 'create',
  title,
  saving = false,
  onClose,
  onSubmit,
}: ManagedSessionSchedulerModalProps) {
  const focused = useIsFocused();
  const navigation = useNavigation<AppNavigationProp>();
  const [billingIssue, setBillingIssue] = useState<BillingReadiness>();
  const correctionRequested = useRef(false);
  const resumeAfterQuote = useRef(false);
  const submitAfterCorrection = useRef<() => Promise<void>>(async () => {});
  useEffect(() => {
    if (focused && correctionRequested.current) {
      correctionRequested.current = false;
      if (dateOnlyChange) void submitAfterCorrection.current();
      else {
        resumeAfterQuote.current = true;
        setQuoteRetry(value => value + 1);
      }
    }
  }, [focused]);
  const [directorySelection, setDirectorySelection] = useState<Client | null>(null);
  const clients = useMemo(() => directorySelection && !suppliedClients.some(c => c.id === directorySelection.id) ? [...suppliedClients, directorySelection] : suppliedClients, [suppliedClients, directorySelection]);
  const { theme } = useTheme();
  const { width, height } = useWindowDimensions();
  const [clientId, setClientId] = useState('');
  const [dateValue, setDateValue] = useState('');
  const [timeValue, setTimeValue] = useState('');
  const [durationValue, setDurationValue] = useState('60');
  const [catalogOptions, setCatalogOptions] = useState<PrivateServiceOption[]>([]);
  const [serviceAssignments, setServiceAssignments] = useState<Record<string, string[]>>({});
  const assignedServiceIds = Object.keys(serviceAssignments).filter(id => serviceAssignments[id].includes(clientId));
  const liveCatalogOptions = useRef<PrivateServiceOption[]>([]);
  const acquiredOptions = useRef<PrivateServiceOption[]>([]);
  const [patientPackageId, setPatientPackageId] = useState<string | undefined>();
  const [packageRevision, setPackageRevision] = useState(0);
  const [packageNotice, setPackageNotice] = useState('');
  const [selectedOptionId, setSelectedOptionId] = useState<string>();
  const [quote, setQuote] = useState<ManagedBookingQuote | null>(null);
  const [quoteError, setQuoteError] = useState('');
  const [quoteRetry, setQuoteRetry] = useState(0);
  const [sessionPhone, setSessionPhone] = useState('');
  const [type, setType] = useState<SessionType>('VIDEO_CALL');
  const [clientSelectorOpen, setClientSelectorOpen] = useState(false);
  const [openSchedulePanel, setOpenSchedulePanel] = useState<SchedulerOpenPanel>(null);
  const [timeEditedManually, setTimeEditedManually] = useState(false);
  const [errors, setErrors] = useState<Partial<Record<FormField, string>>>({});
  const [bufferConflict, setBufferConflict] = useState<BufferConflictState | null>(null);
  const [slotOptions, setSlotOptions] = useState<ManagedSessionSlotOption[]>([]);
  const [slotOptionsLoading, setSlotOptionsLoading] = useState(false);
  const [slotOptionsError, setSlotOptionsError] = useState<string | null>(null);
  const [slotOptionsRefreshKey, setSlotOptionsRefreshKey] = useState(0);
  const slotOptionsRequestKeyRef = useRef('');
  const formInitializationKeyRef = useRef<string | null>(null);
  const isEditing = mode === 'edit';
  const requestedClientId = initialValues?.clientId ?? initialClientId;
  useEffect(() => { setPackageNotice(''); acquiredOptions.current = []; setCatalogOptions(liveCatalogOptions.current); setPatientPackageId(initialValues?.clientId === clientId ? initialValues.patientPackageId : undefined); }, [clientId, initialValues?.patientPackageId]);
  const selectPackageCoverage = (id: string | undefined, row?: PatientPackage) => {
    setPatientPackageId(id);
    const options = row ? frozenPackageOptions(row) : liveCatalogOptions.current;
    acquiredOptions.current = row ? options : []; setCatalogOptions(options);
    const next = options.find(o => o.id === selectedOptionId) ?? options[0];
    if (next) { setSelectedOptionId(next.id); setType(next.modality); setDurationValue(String(next.durationMinutes)); }
  };
  const initialDate = initialValues?.date;
  const initialDuration = initialValues?.duration;
  const initialType = initialValues?.type;
  const originalOptionId = initialValues?.optionId ?? catalogOptions.find(o =>
    o.serviceKey === 'base' && o.modality === initialType && o.durationMinutes === initialDuration)?.id;
  const dateOnlyChange = isEditing && patientPackageId === initialValues?.patientPackageId && selectedOptionId === originalOptionId
    && type === initialType && (originalOptionId != null || Number(durationValue) === initialDuration);
  const selectedOption = catalogOptions.find(o => o.id === selectedOptionId && o.modality === type);
  const customVisitDuration = !dateOnlyChange && quote?.firstVisitFreeApplied && quote.duration !== selectedOption?.durationMinutes ? quote.duration : null;
  const durationOptions = customVisitDuration != null ? [customVisitDuration] : [...new Set([...catalogOptions.filter(o => o.modality === type && o.serviceId === selectedOption?.serviceId).map(o => o.durationMinutes), ...(dateOnlyChange && initialDuration ? [initialDuration] : [])])].sort((a,b) => a-b);
  useEffect(() => {
    if (!visible) return;
    let current = true;
    loadPrivateCatalog().then(value => { if (current) {
      const options = (value.services ? value.services.filter(s => !s.archivedAt).flatMap(s => s.options) : value.options).filter(o => o.isActive);
      setServiceAssignments(Object.fromEntries((value.services ?? []).filter(s => !s.archivedAt && s.options.every(o => !o.isActive || !o.isPublic)).map(s => [s.id, s.assignedClientIds ?? []])));
      liveCatalogOptions.current = options; setCatalogOptions(acquiredOptions.current.length ? acquiredOptions.current : options); setQuoteError('');
      if (acquiredOptions.current.length) return;
      const initial = isEditing
        ? initialValues?.optionId ? options.find(o => o.id === initialValues.optionId)
          : options.find(o => o.serviceKey === 'base' && o.modality === initialType && o.durationMinutes === initialDuration)
        : initialPrivateOption(options.filter(o => o.modality === (initialType ?? 'VIDEO_CALL')));
      setSelectedOptionId(isEditing ? initialValues?.optionId ?? initial?.id : initial?.id);
      if (!isEditing && initial) setDurationValue(String(initial.durationMinutes));
    } })
      .catch(() => { if (current) setQuoteError('No se pudieron cargar las tarifas. Cierra y vuelve a abrir la cita.'); });
    return () => { current = false; };
  }, [visible, editingSessionId, initialValues?.optionId]);
  useEffect(() => {
    if (!visible || isEditing || !clientId || acquiredOptions.current.length) return;
    const options = liveCatalogOptions.current;
    const assigned = options.filter(o => !o.isPublic && serviceAssignments[o.serviceId]?.includes(clientId));
    const next = assigned.find(o => o.modality === type) ?? assigned[0]
      ?? initialPrivateOption(options.filter(o => o.modality === type));
    setSelectedOptionId(next?.id);
    if (next) { setType(next.modality); setDurationValue(String(next.durationMinutes)); }
    // Apply the default only when entering/changing a patient or loading the catalogue.
    // Manual service/modality choices and acquired package conditions take precedence afterwards.
  }, [visible, isEditing, clientId, serviceAssignments]);
  useEffect(() => {
    let current = true;
    setQuote(null);
    if (!visible || !clientId || !selectedOption || dateOnlyChange) return;
    setQuoteError('');
    getManagedBookingQuote({ clientId, patientPackageId, optionId: selectedOption.id, duration: selectedOption.durationMinutes, type, ...(editingSessionId ? { sessionId: editingSessionId } : {}) })
      .then(value => { if (current) setQuote(value); })
      .catch(e => { if (current) setQuoteError(e instanceof Error ? e.message : 'No se pudo calcular el precio.'); });
    return () => { current = false; };
  }, [visible, clientId, selectedOption?.id, type, editingSessionId, dateOnlyChange, quoteRetry, patientPackageId]);
  useEffect(() => {
    if (quote && focused && resumeAfterQuote.current) {
      resumeAfterQuote.current = false;
      void submitAfterCorrection.current();
    }
  }, [quote]);
  useEffect(() => {
    if (!visible || !quote?.expiresAt) return;
    const timer = setTimeout(() => { setQuote(null); setQuoteRetry(v => v + 1); }, Math.max(0, Date.parse(quote.expiresAt) - Date.now()));
    return () => clearTimeout(timer);
  }, [visible, quote?.expiresAt]);
  const formInitializationKey = JSON.stringify([
    mode,
    editingSessionId ?? null,
    requestedClientId ?? null,
    initialDate ?? null,
    initialDuration ?? null,
    initialType ?? null,
    initialValues?.optionId ?? null,
  ]);

  useEffect(() => {
    if (!visible) {
      formInitializationKeyRef.current = null;
      return;
    }
    if (formInitializationKeyRef.current === formInitializationKey) return;
    formInitializationKeyRef.current = formInitializationKey;

    const initialStart = initialDate ? new Date(initialDate) : null;
    const initialScheduleValue = initialStart
      ? {
          date: getMadridDateKey(initialStart),
          time: formatSchedulerMinutesAsTime(getMadridMinutesOfDay(initialStart)),
        }
      : getNextMadridSchedulerValue(new Date(Date.now()));

    setClientId(getInitialClientId(clients, requestedClientId));
    setDateValue(initialScheduleValue.date);
    setTimeValue(initialScheduleValue.time);
    setDurationValue(String(initialDuration ?? 60));
    acquiredOptions.current = []; setPatientPackageId(initialValues?.patientPackageId);
    if (isEditing) setSelectedOptionId(initialValues?.optionId ?? undefined);
    setType(initialType ?? 'VIDEO_CALL');
    setSessionPhone('');
    setClientSelectorOpen(false);
    setOpenSchedulePanel(null);
    setTimeEditedManually(false);
    setErrors({});
    setBufferConflict(null);
    setSlotOptions([]);
    setSlotOptionsLoading(false);
    setSlotOptionsError(null);
    setSlotOptionsRefreshKey(0);
  }, [
    clients,
    formInitializationKey,
    initialDate,
    initialDuration,
    initialType,
    initialValues?.optionId,
    isEditing,
    requestedClientId,
    visible,
  ]);

  useEffect(() => {
    if (!visible) return;

    setClientId((currentClientId) => {
      if (currentClientId && clients.some((client) => client.id === currentClientId)) {
        return currentClientId;
      }
      return getInitialClientId(clients, requestedClientId);
    });
  }, [clients, requestedClientId, visible]);

  const selectedClient = useMemo(
    () => clients.find((client) => client.id === clientId) || null,
    [clientId, clients]
  );

  useEffect(() => { setSessionPhone(''); }, [clientId]);

  const selectedEmail = getManagedSessionClientEmail(selectedClient);
  const hasValidInitialClient = Boolean(
    initialClientId && clients.some((client) => client.id === initialClientId),
  );
  const showClientSelector = !isEditing && !hasValidInitialClient;
  const isCompact = width < 720;
  const emailNoticeText = getEmailNoticeText(selectedEmail, isEditing, Boolean(selectedClient));
  const emailNoticeColor = !selectedClient
    ? theme.textMuted
    : selectedEmail
      ? theme.primary
      : theme.warning;
  const emailNoticeBackground = !selectedClient
    ? theme.bgMuted
    : selectedEmail
      ? theme.primaryAlpha12
      : theme.warningBg;
  const emailNoticeBorder = !selectedClient
    ? theme.border
    : selectedEmail
      ? theme.primaryAlpha20
      : theme.warning;
  const todayDateKey = getMadridDateKey(new Date(Date.now()));
  const selectedDateLabel = dateValue ? formatDateLabel(dateValue) : 'Selecciona fecha';
  const selectedDurationNumber = dateOnlyChange && initialDuration != null ? initialDuration : customVisitDuration ?? Number(durationValue);
  const selectedDurationIsAllowed = durationOptions.includes(selectedDurationNumber);
  const selectedTimeIsAllowed = isManagedSessionTimeOption(timeValue);
  const schedulerSlots = useMemo(
    () => createProfessionalSchedulerSlots(dateValue, slotOptions, new Date(Date.now())),
    [dateValue, slotOptions],
  );
  const selectedSchedulerSlot = schedulerSlots.find((slot) => slot.startTime === timeValue);
  const selectedSlotIsBlocked = selectedSchedulerSlot ? !selectedSchedulerSlot.selectable : false;

  useEffect(() => {
    if (!visible || !dateValue || !selectedDurationIsAllowed) {
      slotOptionsRequestKeyRef.current = '';
      setSlotOptions([]);
      setSlotOptionsLoading(false);
      setSlotOptionsError(null);
      return;
    }

    const requestKey = `${dateValue}|${selectedDurationNumber}|${editingSessionId ?? ''}|${slotOptionsRefreshKey}`;
    slotOptionsRequestKeyRef.current = requestKey;
    let cancelled = false;
    setSlotOptions([]);
    setSlotOptionsLoading(true);
    setSlotOptionsError(null);

    getManagedSessionSlotOptions({
      date: dateValue,
      duration: selectedDurationNumber,
      sessionId: editingSessionId ?? undefined,
    })
      .then((result) => {
        if (cancelled || slotOptionsRequestKeyRef.current !== requestKey) return;
        setSlotOptions(result.slots);
      })
      .catch(() => {
        if (cancelled || slotOptionsRequestKeyRef.current !== requestKey) return;
        setSlotOptions([]);
        setSlotOptionsError('No se pudieron comprobar huecos. Se validará al guardar.');
      })
      .finally(() => {
        if (!cancelled && slotOptionsRequestKeyRef.current === requestKey) {
          setSlotOptionsLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [
    dateValue,
    editingSessionId,
    selectedDurationIsAllowed,
    selectedDurationNumber,
    slotOptionsRefreshKey,
    visible,
  ]);

  useEffect(() => {
    if (!visible || isEditing || timeEditedManually || !selectedTimeIsAllowed || slotOptions.length === 0) {
      return;
    }

    const currentSlot = slotOptions.find((slot) => slot.startTime === timeValue);
    if (currentSlot?.selectable) {
      return;
    }

    const selectedMinutes = parseManagedSessionTimeToMinutes(timeValue);
    const firstAvailableSlot = slotOptions.find((slot) => {
      if (slot.status !== 'AVAILABLE') {
        return false;
      }

      const slotMinutes = parseManagedSessionTimeToMinutes(slot.startTime);
      return selectedMinutes === null || slotMinutes === null || slotMinutes >= selectedMinutes;
    }) ?? slotOptions.find((slot) => slot.status === 'AVAILABLE');
    if (firstAvailableSlot) {
      setTimeValue(firstAvailableSlot.startTime);
      setTimeEditedManually(false);
      setBufferConflict(null);
    }
  }, [
    isEditing,
    selectedTimeIsAllowed,
    slotOptions,
    timeEditedManually,
    timeValue,
    visible,
  ]);

  const clearBufferConflict = () => {
    if (bufferConflict) {
      setBufferConflict(null);
    }
  };

  const clearFieldErrors = (...fields: FormField[]) => {
    setErrors((current) => {
      if (!fields.some((field) => current[field])) {
        return current;
      }

      const next = { ...current };
      fields.forEach((field) => {
        delete next[field];
      });
      return next;
    });
  };

  const handleSubmit = async () => {
    if (quote?.billingReadiness && !quote.billingReadiness.canBook && !dateOnlyChange) {
      setBillingIssue(quote.billingReadiness);
      setErrors({ form: `Completa: ${quote.billingReadiness.missingFields.map(field => field.label).join(', ')}.` });
      return;
    }
    const validation = validateManagedSessionSchedulerInput({
      clientId,
      date: dateValue,
      time: timeValue,
      duration: selectedDurationNumber,
      type,
    }, new Date(), durationOptions);

    if (!validation.success) {
      setErrors(validation.errors);
      return;
    }

    if (selectedSlotIsBlocked) {
      setErrors({
        time: selectedSchedulerSlot?.message ?? 'Ese hueco no está disponible. Elige otra hora.',
      });
      return;
    }

    if (!dateOnlyChange && (!selectedOption || !quote?.quoteReference || (quote.expiresAt && Date.parse(quote.expiresAt) <= Date.now()))) { setQuoteRetry(v => v + 1); setErrors({ form: quoteError || 'Selecciona un servicio y revisa el precio actualizado.' }); return; }
    if (type === 'PHONE_CALL' && !sessionPhone.trim() && !dateOnlyChange) { setErrors({ form: 'Indica el teléfono de destino para esta cita.' }); return; }
    // The option is identified by its catalog duration. The server schedules the accepted quote's minutes.
    const input = { ...validation.input, duration: dateOnlyChange ? validation.input.duration : selectedOption?.durationMinutes ?? validation.input.duration, patientPackageId: initialValues?.paidOnline ? undefined : patientPackageId ?? (isEditing ? null : undefined), ...(!dateOnlyChange ? { optionId: selectedOption?.id, quoteReference: quote?.quoteReference } : {}), ...(sessionPhone.trim() ? { sessionPhone } : {}) };
    setErrors({});
    try {
      await onSubmit(input);
      setBillingIssue(undefined);
      setBufferConflict(null);
    } catch (error: unknown) {
      setBillingIssue(billingReadinessFromError(error));
      if (isManagedSessionBufferConflictError(error)) {
        setBufferConflict({
          input,
          bufferMinutes: error.bufferMinutes,
        });
        return;
      }

      setQuoteRetry(v => v + 1);
      setErrors({
        form: error instanceof Error
          ? error.message
          : isEditing
          ? 'No se pudo modificar la cita'
          : 'No se pudo crear la cita',
      });
    }
  };

  const handleOverrideBuffer = async () => {
    if (!bufferConflict) return;

    setErrors({});
    try {
      await onSubmit({
        ...bufferConflict.input,
        overrideBuffer: true,
      });
      setBufferConflict(null);
    } catch (error: unknown) {
      setQuoteRetry(v => v + 1);
      setErrors({
        form: error instanceof Error
          ? error.message
          : isEditing
          ? 'No se pudo modificar la cita'
          : 'No se pudo crear la cita',
      });
    }
  };

  submitAfterCorrection.current = handleSubmit;

  return (
    <Modal
      visible={visible && focused}
      animationType="fade"
      transparent
      onRequestClose={saving ? undefined : onClose}
    >
      <View
        testID="managed-session-modal-overlay"
        style={[styles.overlay, { backgroundColor: theme.overlay }]}
        onTouchStart={() => {
          if (clientSelectorOpen) setClientSelectorOpen(false);
        }}
      >
        <Card
          variant="default"
          padding="none"
          style={[
            styles.modalCard,
            {
              maxHeight: Math.min(height - spacing.xl * 2, 760),
              width: isCompact ? '94%' : 680,
              backgroundColor: theme.bgCard,
            },
          ]}
        >
          <View style={[styles.header, { borderBottomColor: theme.border }]}>
            <View style={styles.headerTitleWrap}>
              <Text style={[styles.title, { color: theme.textPrimary, fontFamily: theme.fontHeading }]}>
                {title ?? (isEditing ? 'Modificar cita' : 'Nueva cita')}
              </Text>
              <Text style={[styles.subtitle, { color: theme.textSecondary, fontFamily: theme.fontSans }]}>
                {isEditing
                  ? 'Actualiza la fecha, hora, duración o modalidad de esta cita.'
                  : 'Programa una sesión confirmada para un paciente de tu consulta.'}
              </Text>
            </View>
            <AnimatedPressable
              onPress={onClose}
              disabled={saving}
              style={[styles.iconButton, { borderColor: theme.border, backgroundColor: theme.bgMuted }]}
              accessibilityLabel="Cerrar"
            >
              <Ionicons name="close" size={20} color={theme.textPrimary} />
            </AnimatedPressable>
          </View>

          <ScrollView
            style={styles.body}
            contentContainerStyle={styles.bodyContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={Platform.OS === 'web'}
          >
            {visible && type === 'VIDEO_CALL' && !isEditing && <VideoSetupNotice onClose={onClose} />}
            {showClientSelector ? (
              <ManagedSessionPatientSelector
                clients={clients}
                remote
                onSelectClient={setDirectorySelection}
                selectedClient={selectedClient}
                selectedClientId={clientId}
                open={visible && clientSelectorOpen}
                error={errors.clientId}
                onOpenChange={(open) => {
                  setClientSelectorOpen(open);
                  if (open) {
                    setOpenSchedulePanel(null);
                  }
                }}
                onSelect={(nextClientId) => {
                  setClientId(nextClientId);
                  clearBufferConflict();
                  clearFieldErrors('clientId', 'form');
                }}
              />
            ) : (
              <View style={[styles.selectedPatient, { borderColor: theme.border, backgroundColor: theme.bgAlt }]}>
                <ManagedSessionPatientAvatar
                  client={selectedClient}
                  testID="managed-session-selected-client-avatar"
                />
                <View style={styles.clientInfo}>
                  <Text style={[styles.clientName, { color: theme.textPrimary, fontFamily: theme.fontSansSemiBold }]}>
                    {getManagedSessionClientName(selectedClient)}
                  </Text>
                  <Text style={[styles.clientEmail, { color: theme.textSecondary, fontFamily: theme.fontSans }]}>
                    {selectedEmail || 'Sin email'}
                  </Text>
                </View>
              </View>
            )}

            <SchedulerDateTimeSelector
              value={{ date: dateValue, time: timeValue }}
              dateLabel={selectedDateLabel}
              minDate={todayDateKey}
              timeZone={MADRID_TIME_ZONE}
              timeZoneLabel="Hora peninsular"
              slots={schedulerSlots}
              availabilityState={slotOptionsLoading
                ? 'loading'
                : slotOptionsError
                  ? 'error'
                  : slotOptions.length > 0
                    ? 'ready'
                    : 'idle'}
              availabilityError={slotOptionsError}
              openPanel={openSchedulePanel}
              dateError={errors.date}
              timeError={errors.time ?? (!selectedTimeIsAllowed
                ? 'Selecciona una franja horaria de la lista'
                : undefined)}
              disabled={saving}
              legendLabels={{
                available: 'Disponible',
                unavailable: 'No disponible',
                caution: 'Descanso',
              }}
              testIDPrefix="managed-session"
              onDateChange={(nextDate) => {
                setClientSelectorOpen(false);
                setDateValue(nextDate);
                clearBufferConflict();
                clearFieldErrors('date', 'time', 'form');
              }}
              onTimeChange={(nextTime, source) => {
                setClientSelectorOpen(false);
                setTimeValue(nextTime);
                setTimeEditedManually(source === 'manual');
                clearBufferConflict();
                clearFieldErrors('time', 'form');
              }}
              onOpenPanelChange={(panel) => {
                setClientSelectorOpen(false);
                setOpenSchedulePanel(panel);
              }}
              onRetryAvailability={() => {
                setSlotOptionsRefreshKey((current) => current + 1);
              }}
            />


            <View style={styles.section}>
              <Text style={[styles.label, { color: theme.textPrimary, fontFamily: theme.fontSansSemiBold }]}>
                Modalidad
              </Text>
              <View style={styles.typeGrid}>
                {sessionTypes.map((option) => {
                  const active = type === option.value;
                  return (
                    <AnimatedPressable
                      key={option.value}
                      disabled={Boolean(initialValues?.paidOnline)}
                      onPress={() => {
                        if (type === option.value) return;
                        setClientSelectorOpen(false);
                        setType(option.value);
                        const next = privateOptionForModality(catalogOptions, selectedOption, option.value);
                        setSelectedOptionId(next?.id);
                        if (next) setDurationValue(String(next.durationMinutes));
                        setQuoteError('');
                        setTimeEditedManually(true);
                        if (!next) setQuoteError('El servicio o su duración no están disponibles en esta modalidad. Elige una alternativa.');
                        clearBufferConflict();
                        clearFieldErrors('type', 'form');
                      }}
                      hoverLift={false}
                      style={[
                        styles.typeOption,
                        {
                          borderColor: active ? theme.primary : theme.border,
                          backgroundColor: active ? theme.primaryAlpha12 : theme.bgMuted,
                        },
                      ]}
                    >
                      <Ionicons
                        name={option.icon}
                        size={18}
                        color={active ? theme.primary : theme.textSecondary}
                      />
                      <Text
                        style={[
                          styles.typeText,
                          {
                            color: active ? theme.primary : theme.textSecondary,
                            fontFamily: theme.fontSansSemiBold,
                          },
                        ]}
                      >
                        {option.label}
                      </Text>
                    </AnimatedPressable>
                  );
                })}
              </View>
            </View>

            <View style={styles.section}>
              {initialValues?.paidOnline && <Text style={{ color: theme.textSecondary }}>Esta cita está pagada. Puedes cambiar su fecha y hora conservando el servicio y el importe. Para cambiar las condiciones económicas, cancela y gestiona la devolución desde Cobros.</Text>}
              {dateOnlyChange && <Text style={{ color: theme.textSecondary }}>Servicio reservado: {initialValues?.serviceName ?? 'Condiciones originales'} · {initialDuration} min. Cambiar solo la fecha mantiene sus condiciones.</Text>}
              {!!clientId && <PackageCoverage key={`${clientId}:${visible}`} clientId={clientId} refreshKey={packageRevision} firstVisitFreeApplied={quote?.firstVisitFreeApplied}
                initialPackageId={patientPackageId ?? (initialValues?.clientId === clientId ? initialValues?.patientPackageId : undefined)}
                optionId={selectedOptionId} value={patientPackageId} disabled={saving || initialValues?.paidOnline} onChange={selectPackageCoverage} />}
              {!!clientId && !isEditing && <PackageAssignment key={`assignment:${clientId}:${visible}`} clientId={clientId} disabled={saving} onAcquired={row => {
                selectPackageCoverage(row.id, row); setPackageRevision(revision => revision + 1);
                setSlotOptionsRefreshKey(revision => revision + 1);
                setPackageNotice('Bono asignado y factura creada. Si cierras o falla esta cita, el bono se conserva sin consumir una sesión.');
              }} />}
              {!!packageNotice && <Text accessibilityLiveRegion="polite" style={{ color: theme.textSecondary }}>{packageNotice}</Text>}

              <PrivateServicePicker assignedServiceIds={assignedServiceIds} showDuration={false} options={catalogOptions} modality={type} value={selectedOptionId} disabled={saving || initialValues?.paidOnline} onChange={id => {
                const next = catalogOptions.find(o => o.id === id);
                if (!next) return;
                setSelectedOptionId(id); setDurationValue(String(next.durationMinutes)); setTimeEditedManually(true); clearBufferConflict();
              }} />
            </View>
            <View style={styles.section}>
              <View style={styles.sectionHeaderRow}>
                <Text style={[styles.label, { color: theme.textPrimary, fontFamily: theme.fontSansSemiBold }]}>
                  Duración
                </Text>
                {!selectedDurationIsAllowed && (
                  <Text style={[styles.currentValueText, { color: theme.warning, fontFamily: theme.fontSansSemiBold }]}>
                    {durationValue} min
                  </Text>
                )}
              </View>
              <View style={styles.optionRow}>
                {durationOptions.map((option) => {
                  const active = selectedDurationNumber === option;
                  return (
                    <AnimatedPressable
                      key={option}
                      testID={`managed-session-duration-option-${option}`}
                      disabled={Boolean(initialValues?.paidOnline)}
                      onPress={() => {
                        if (selectedDurationNumber === option) return;
                        setClientSelectorOpen(false);
                        setDurationValue(String(option));
                        setTimeEditedManually(true);
                        setSelectedOptionId(catalogOptions.find(o => o.serviceId === selectedOption?.serviceId && o.modality === type && o.durationMinutes === option)?.id);
                        clearBufferConflict();
                        clearFieldErrors('duration', 'time', 'form');
                      }}
                      hoverLift={false}
                      style={[
                        styles.pill,
                        {
                          borderColor: active ? theme.primary : theme.border,
                          backgroundColor: active ? theme.primaryAlpha12 : theme.bgMuted,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.pillText,
                          {
                            color: active ? theme.primary : theme.textSecondary,
                            fontFamily: theme.fontSansSemiBold,
                          },
                        ]}
                      >
                        {option} min
                      </Text>
                    </AnimatedPressable>
                  );
                })}
              </View>
              {(!selectedDurationIsAllowed || errors.duration) && (
                <Text style={[styles.errorText, { color: theme.error, fontFamily: theme.fontSans }]}>
                  {errors.duration ?? 'Selecciona una duración de la lista'}
                </Text>
              )}
            </View>

            <View
              style={[
                styles.notice,
                {
                  borderColor: emailNoticeBorder,
                  backgroundColor: emailNoticeBackground,
                },
              ]}
            >
              <Ionicons
                name={!selectedClient ? 'person-add-outline' : selectedEmail ? 'mail-outline' : 'mail-open-outline'}
                size={18}
                color={emailNoticeColor}
              />
              <Text style={[styles.noticeText, { color: theme.textSecondary, fontFamily: theme.fontSans }]}>
                {emailNoticeText}
              </Text>
            </View>

            {bufferConflict && (
              <View
                style={[
                  styles.bufferWarning,
                  {
                    borderColor: theme.warning,
                    backgroundColor: theme.warningBg,
                  },
                ]}
              >
                <View style={styles.bufferWarningHeader}>
                  <Ionicons name="time-outline" size={19} color={theme.warning} />
                  <View style={styles.bufferWarningCopy}>
                    <Text style={[styles.bufferWarningTitle, { color: theme.textPrimary, fontFamily: theme.fontSansSemiBold }]}>
                      Descanso entre sesiones
                    </Text>
                    <Text style={[styles.bufferWarningText, { color: theme.textSecondary, fontFamily: theme.fontSans }]}>
                      Esta cita no respeta el descanso de {bufferConflict.bufferMinutes} min configurado entre sesiones.
                    </Text>
                  </View>
                </View>
                <View style={styles.bufferWarningActions}>
                  <Button
                    variant="ghost"
                    onPress={() => setBufferConflict(null)}
                    disabled={saving}
                    style={styles.bufferWarningButton}
                  >
                    Revisar hora
                  </Button>
                  <Button
                    variant="primary"
                    onPress={handleOverrideBuffer}
                    disabled={saving}
                    loading={saving}
                    style={styles.bufferWarningButton}
                  >
                    {isEditing ? 'Guardar igualmente' : 'Crear igualmente'}
                  </Button>
                </View>
              </View>
            )}

            <View style={{ padding: 16, gap: 8, backgroundColor: theme.bgAlt, borderRadius: 12 }}>
              <Text style={{ color: theme.textPrimary, fontWeight: '600' }}>{dateOnlyChange ? 'Se conserva el precio acordado de esta cita' : quote ? (quote.firstVisitFreeApplied ? `Primera sesión gratuita · ${quote.duration} min · 0 €` : quote.patientPackageId ? 'Incluida en tu bono · Sin importe adicional' : quote.totalHidden ? (quote.recipientCents == null ? 'Precio privado' : (quote.recipientCents / 100).toLocaleString('es-ES', {style:'currency',currency:'EUR'}) + ' · Tu importe por atención') : quote.price.toLocaleString('es-ES', { style: 'currency', currency: 'EUR' }) + ' · Precio final') : quoteError || 'Selecciona paciente, modalidad y duración para consultar el precio'}</Text>
              {type === 'PHONE_CALL' && <><Text style={{ color: theme.textSecondary }}>Llamarás al número indicado a la hora de la cita.</Text><TextInput accessibilityLabel="Teléfono para esta cita" value={sessionPhone} onChangeText={setSessionPhone} placeholder={dateOnlyChange ? 'Conservar teléfono de la cita' : '+34 600 000 000'} placeholderTextColor={theme.textSecondary} keyboardType="phone-pad" style={{ color: theme.textPrimary, borderWidth: 1, borderColor: theme.border, borderRadius: 8, padding: 12, minHeight: 44 }} /></>}
            </View>
            {errors.form && (
              <Text style={[styles.errorText, { color: theme.error, fontFamily: theme.fontSans }]}>
                {errors.form}
              </Text>
            )}
            <SubscriptionActionLink message={errors.form} onLeave={onClose} />
            {billingIssue && <Button variant="outline" onPress={() => {
              correctionRequested.current = true;
              if (billingIssue.correctionTarget === 'BILLING_SETTINGS') navigation.navigate('ProfessionalBilling', { initialSection: 'fiscal' });
              // A separate route also works when the scheduler belongs to this patient's profile.
              // Going back after saving restores the mounted scheduler and its pending operation.
              else navigation.dispatch(StackActions.push('ClientProfile', { clientId: billingIssue.clientId ?? clientId, initialTab: 'summary', focusBillingEditor: true, returnAfterBillingSave: true }));
            }}>Completar datos</Button>}
          </ScrollView>

          <View style={[styles.footer, { borderTopColor: theme.border }]}>
            <Button
              variant="ghost"
              onPress={onClose}
              disabled={saving}
              style={styles.footerButton}
            >
              Cancelar
            </Button>
            <Button
              variant="primary"
              onPress={handleSubmit}
              disabled={saving || !clientId || selectedSlotIsBlocked || slotOptionsLoading || (!dateOnlyChange && (!selectedOption || !quote?.quoteReference))}
              loading={saving}
              icon={<Ionicons name="calendar-outline" size={18} color={theme.textOnPrimary} />}
              style={styles.footerButton}
            >
              {isEditing ? 'Guardar cambios' : 'Crear cita'}
            </Button>
          </View>
        </Card>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    alignItems: 'center',
    flex: 1,
    justifyContent: 'center',
    padding: spacing.md,
  },
  modalCard: {
    overflow: 'hidden',
  },
  header: {
    alignItems: 'center',
    borderBottomWidth: 1,
    flexDirection: 'row',
    gap: spacing.md,
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  headerTitleWrap: {
    flex: 1,
    gap: 4,
  },
  title: {
    fontSize: 22,
    letterSpacing: 0,
  },
  subtitle: {
    fontSize: 13,
    lineHeight: 19,
  },
  iconButton: {
    alignItems: 'center',
    borderRadius: borderRadius.md,
    borderWidth: 1,
    height: 40,
    justifyContent: 'center',
    width: 40,
  },
  body: {
    flexGrow: 0,
  },
  bodyContent: {
    gap: spacing.lg,
    padding: spacing.lg,
  },
  section: {
    gap: spacing.sm,
  },
  label: {
    fontSize: 13,
  },
  selectedPatient: {
    alignItems: 'center',
    borderRadius: borderRadius.md,
    borderWidth: 1,
    flexDirection: 'row',
    gap: spacing.sm,
    padding: spacing.md,
  },
  clientInfo: {
    flex: 1,
    minWidth: 0,
  },
  clientName: {
    fontSize: 14,
  },
  clientEmail: {
    fontSize: 12,
    marginTop: 2,
  },
  sectionHeaderRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: spacing.sm,
    justifyContent: 'space-between',
  },
  currentValueText: {
    fontSize: 12,
  },
  optionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  pill: {
    alignItems: 'center',
    borderRadius: borderRadius.md,
    borderWidth: 1,
    justifyContent: 'center',
    minHeight: 40,
    paddingHorizontal: spacing.md,
  },
  pillText: {
    fontSize: 13,
  },
  typeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  typeOption: {
    alignItems: 'center',
    borderRadius: borderRadius.md,
    borderWidth: 1,
    flexDirection: 'row',
    gap: spacing.xs,
    minHeight: 42,
    paddingHorizontal: spacing.md,
  },
  typeText: {
    fontSize: 13,
  },
  notice: {
    alignItems: 'flex-start',
    borderRadius: borderRadius.md,
    borderWidth: 1,
    flexDirection: 'row',
    gap: spacing.sm,
    padding: spacing.md,
  },
  noticeText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 19,
  },
  bufferWarning: {
    borderRadius: borderRadius.md,
    borderWidth: 1,
    gap: spacing.md,
    padding: spacing.md,
  },
  bufferWarningHeader: {
    alignItems: 'flex-start',
    flexDirection: 'row',
    gap: spacing.sm,
  },
  bufferWarningCopy: {
    flex: 1,
    gap: 3,
    minWidth: 0,
  },
  bufferWarningTitle: {
    fontSize: 14,
  },
  bufferWarningText: {
    fontSize: 13,
    lineHeight: 19,
  },
  bufferWarningActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    justifyContent: 'flex-end',
  },
  bufferWarningButton: {
    minWidth: 132,
  },
  errorText: {
    fontSize: 12,
    lineHeight: 17,
  },
  footer: {
    borderTopWidth: 1,
    flexDirection: 'row',
    gap: spacing.sm,
    justifyContent: 'flex-end',
    padding: spacing.lg,
  },
  footerButton: {
    minWidth: 128,
  },
});
