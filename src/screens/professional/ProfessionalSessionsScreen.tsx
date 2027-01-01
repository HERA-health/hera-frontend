import { isEditableInvoiceDraft } from '../../utils/invoiceStatus';
import { calendarVerificationNeedsAttention, PROFESSIONAL_CALENDAR_WARNING } from '../../services/externalCalendarContracts';
import { getPatientDirectory } from '../../services/patientDirectoryService';
import { getPayment, paymentAmount, cancelPayment, type SessionPayment } from '../../services/sessionPaymentService';
import { openSessionMeeting } from '../../utils/openSessionMeeting';
import { navigateProfessionalSection } from '../../navigation/professionalNavigation';
import { useGeneralRateLimit } from '../../hooks/useGeneralRateLimit';
import { rateLimitMessage } from '../../services/generalRateLimit';
import { showAppAlert, useAppAlert, useAppAlertState } from '../../components/common/alert';
import { NetworkStatistics } from '../collaborations/NetworkStatistics';
import { DetailDialog } from '../../components/professional/patient-detail/PatientDetailPrimitives';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useNavigation, useRoute } from '@react-navigation/native';
import {
  borderRadius,
  spacing,
  typography,
} from '../../constants/colors';
import { Theme } from '../../constants/theme';
import { AppNavigationProp, AppRouteProp, ProfessionalSession } from '../../constants/types';
import { AnimatedPressable, Button } from '../../components/common';
import { TourTarget } from '../../components/onboarding/TourTarget';
import {
  useProfessionalTourAutoStart,
  useProfessionalTourStepPreparation,
} from '../../components/onboarding/professionalTourContext';
import { ManagedSessionSchedulerModal } from '../../components/professional/ManagedSessionSchedulerModal';
import { AppointmentDetailSheet } from '../../components/sessions/AppointmentDetailSheet';
import { useTheme } from '../../contexts/ThemeContext';
import { getErrorMessage } from '../../constants/errors';
import { trackProfessionalWorkspaceEvent } from '../../services/professionalWorkspaceAnalytics';
import { billingService } from '../../services/billingService';
import * as professionalService from '../../services/professionalService';
import { ProfessionalAgendaSettings } from './components/agenda/ProfessionalAgendaSettings';
import { ProfessionalAgendaDatePicker } from './components/agenda/ProfessionalAgendaDatePicker';
import { useAuth } from '../../contexts/AuthContext';
import { formatMadridInstant } from '../../utils/madridTime';
import { ProfessionalAgendaToolbar } from './components/agenda/ProfessionalAgendaToolbar';
import { ProfessionalAgendaSessionCard } from './components/agenda/ProfessionalAgendaSessionCard';
import { ProfessionalAgendaDayView } from './components/agenda/ProfessionalAgendaDayView';
import { ProfessionalAgendaWeekView } from './components/agenda/ProfessionalAgendaWeekView';
import { ProfessionalAgendaMonthView } from './components/agenda/ProfessionalAgendaMonthView';
import { ProfessionalAgendaListView } from './components/agenda/ProfessionalAgendaListView';
import { useProfessionalAgendaController } from './components/agenda/useProfessionalAgendaController';
import {
  type SessionStatusTone,
  getAgendaStatusPalette,
  getSessionDisplayStatus as resolveSessionDisplayStatus,
} from './components/agenda/professionalAgendaUtils';
import {
  getVideoCallButtonLabel,
  getVideoCallButtonState,
  getVideoCallButtonStyle,
  isVideoCallButtonClickable,
} from '../../utils/videoCallUtils';


function getFirstNonBlank(...values: Array<string | null | undefined>): string | null {
  for (const value of values) {
    const trimmed = value?.trim();
    if (trimmed) {
      return trimmed;
    }
  }

  return null;
}

function getSchedulerClientEmail(client?: professionalService.Client | null): string | null {
  return getFirstNonBlank(client?.primaryEmail, client?.user?.email, client?.email);
}

function getSchedulerClientAvatar(client?: professionalService.Client | null): string | null {
  return getFirstNonBlank(client?.user?.avatar);
}

function isProfessionalVideoSession(session: ProfessionalSession): boolean {
  return session.type === 'video';
}

function getProfessionalVideoCallSession(session: ProfessionalSession) {
  return {
    status: 'CONFIRMED',
    type: 'VIDEO_CALL',
    date: session.date,
    duration: session.duration,
    meetingLink: session.meetingLink,
    meetingStatus: session.meetingStatus,
  };
}

function toSchedulerSessionType(type: ProfessionalSession['type']): professionalService.SessionType {
  switch (type) {
    case 'audio':
      return 'PHONE_CALL';
    case 'in_person':
      return 'IN_PERSON';
    case 'video':
    case 'chat':
      return 'VIDEO_CALL';
  }
}

function buildSchedulerClientFromSession(session: ProfessionalSession): professionalService.Client {
  const email = session.clientEmail ?? null;

  return {
    id: session.clientId,
    userId: session.clientUserId ?? null,
    source: session.clientSource ?? 'MANAGED',
    firstName: session.clientName,
    lastName: '',
    email,
    phone: null,
    primaryEmail: email,
    displayName: session.clientName,
    user: {
      id: session.clientUserId ?? null,
      email: email ?? '',
      name: session.clientName,
      userType: 'CLIENT',
      avatar: session.clientAvatar ?? null,
    },
  };
}

function hydrateSchedulerClientFromSession(
  client: professionalService.Client,
  session: ProfessionalSession
): professionalService.Client {
  const sessionClient = buildSchedulerClientFromSession(session);
  const email = getSchedulerClientEmail(client) ?? getSchedulerClientEmail(sessionClient);
  const avatar = getSchedulerClientAvatar(client) ?? getSchedulerClientAvatar(sessionClient);
  const existingUser = client.user ?? sessionClient.user;

  return {
    ...client,
    firstName: client.firstName || sessionClient.firstName,
    lastName: client.lastName ?? sessionClient.lastName,
    email,
    primaryEmail: email,
    displayName: client.displayName || sessionClient.displayName,
    user: {
      ...existingUser,
      id: existingUser.id ?? sessionClient.user.id,
      email: existingUser.email || email || '',
      name: existingUser.name || sessionClient.user.name,
      userType: existingUser.userType || sessionClient.user.userType,
      avatar,
    },
  };
}


export function ProfessionalSessionsScreen() {
  const retryAt = useGeneralRateLimit();
  const navigation = useNavigation<AppNavigationProp>();
  const route = useRoute<AppRouteProp<'ProfessionalSessions'>>();
  const appAlert = useAppAlert();
  const { isVisible: isAppAlertVisible } = useAppAlertState();
  const { width } = useWindowDimensions();
  const { theme } = useTheme();
  const dayScrollRef = useRef<ScrollView | null>(null);
  const isTablet = width >= 768 && width < 1180;
  const isMobile = width < 768;
  const styles = useMemo(() => createStyles(theme, isMobile), [theme, isMobile]);

  const { user } = useAuth();
  const agenda = useProfessionalAgendaController(user?.id ?? null, isMobile ? 'day' : 'week');
  const [networkOpen, setNetworkOpen] = useState(false);
  useEffect(() => navigation.addListener('blur', () => setNetworkOpen(false)), [navigation]);
  const [settingsVisible, setSettingsVisible] = useState(false);
  const [settingsAnchor, setSettingsAnchor] = useState<{ x: number; y: number } | null>(null);
  const [datePickerVisible, setDatePickerVisible] = useState(false);
  useEffect(() => {
    if (route.params?.openAgendaSettings) {
      setSettingsVisible(true);
      navigation.setParams({ openAgendaSettings: undefined });
    }
  }, [navigation, route.params?.openAgendaSettings]);
  const {
    viewMode,
    setViewMode,
    selectedDate,
    setSelectedDate,
    initialLoading,
    refreshing,
    hasLoadedOnce,
    loadError,
    loadErrorMessage,
    sessions,
    nextUpcomingSession,
    jumpToNextSession,
    originFilter,
    setOriginFilter,
    statusFilter, setStatusFilter, resetFilters, rawSessionCount, preferenceError,
    dayScrollPosition, weekScrollPosition, listScrollPosition, monthScrollPosition, scrollRequest, scrollTarget, dataReady,
    currentTime,
    weekDays,
    sessionsForDate,
    sessionsForWeek,
    sessionsByDate,
    refreshAgenda,
    refreshAfterMutation,
    focusCreatedSession,
    navigateDate,
    goToToday,
  } = agenda;
  const agendaLoading = initialLoading || refreshing;
  const directoryRequests=sessions.filter(session=>session.status==='pending' && session.provenance==='DIRECTORY');
  const [processingSessionId, setProcessingSessionId] = useState<string | null>(null);
  const [schedulableClients, setSchedulableClients] = useState<professionalService.Client[]>([]);
  const [loadingSchedulableClients, setLoadingSchedulableClients] = useState(false);
  const [schedulerVisible, setSchedulerVisible] = useState(false);
  const [schedulerSaving, setSchedulerSaving] = useState(false);
  const [replacement,setReplacement]=useState<{id:string;date?:string;duration?:number;type?:'VIDEO_CALL'|'PHONE_CALL'|'IN_PERSON'}>();
  const [referralPatient,setReferralPatient]=useState<string>();
  const [editingSession, setEditingSession] = useState<ProfessionalSession | null>(null);
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);
  const [selectedSessionDetail, setSelectedSessionDetail] =
    useState<professionalService.ProfessionalSessionDetail | null>(null);
  const [selectedSessionDetailLoading, setSelectedSessionDetailLoading] = useState(false);
  const [selectedSessionDetailError, setSelectedSessionDetailError] = useState('');
  const [showRefreshIndicator, setShowRefreshIndicator] = useState(false);
  const sessionDetailLoadSeqRef = useRef(0);

  useEffect(() => {
    if (!refreshing) {
      setShowRefreshIndicator(false);
      return undefined;
    }

    const timer = setTimeout(() => setShowRefreshIndicator(true), 150);
    return () => clearTimeout(timer);
  }, [refreshing]);

  const loadSchedulableClients = useCallback(async (): Promise<professionalService.Client[]> => {
    try {
      setLoadingSchedulableClients(true);
      const { items: clients } = await getPatientDirectory({ archive: 'OPEN' });
      setSchedulableClients(clients);
      return clients;
    } catch {
      showAppAlert(appAlert, 'Error', 'No se pudieron cargar tus pacientes');
      return [];
    } finally {
      setLoadingSchedulableClients(false);
    }
  }, [appAlert]);

  const openManagedSessionScheduler = useCallback(async () => {
    setEditingSession(null);
    const clients = schedulableClients.length > 0
      ? schedulableClients
      : await loadSchedulableClients();

    if (clients.length === 0) {
      showAppAlert(
        appAlert,
        'Sin pacientes disponibles',
        'Primero añade, vincula o atiende a un paciente desde tu panel para poder programar una cita.'
      );
      return;
    }

    setSchedulerVisible(true);
  }, [appAlert, loadSchedulableClients, schedulableClients]);

  const openManagedSessionEditor = useCallback(async (session: Pick<ProfessionalSession, 'id' | 'clientName' | 'clientAvatar'>) => {
    if (processingSessionId) return false;
    setProcessingSessionId(session.id);
    try {
      const detail = await professionalService.getProfessionalSessionDetail(session.id);
      if (detail.origin === 'CLINIC' || detail.clinicContext || !detail.actions?.canModifySchedule) throw new Error('Esta cita ya no permite modificar su horario.');
      const clientEmail = getFirstNonBlank(
        detail.client?.primaryEmail,
        detail.client?.user?.email,
        detail.client?.email,
      );
      setEditingSession({
        ...session,
        clientId: detail.clientId,
        clientInitial: session.clientName[0] ?? 'P',
        date: new Date(detail.date),
        duration: detail.duration,
        status: detail.status === 'CONFIRMED' ? 'scheduled' : 'pending',
        type: detail.type === 'IN_PERSON' ? 'in_person' : detail.type === 'PHONE_CALL' ? 'audio' : 'video',
        paymentBooking: detail.paymentBooking,
        paymentManagedByOrigin: detail.networkShare?.paymentManagedByOrigin,
        privateOptionId: detail.privateOptionId,
        packageUses: detail.packageUses,
        bookedPrivateServiceName: detail.bookedServiceName,
        clientEmail,
        clientSource: detail.client?.source,
        clientUserId: detail.client?.userId ?? null,
        clientAvatar: detail.client?.user?.avatar ?? session.clientAvatar,
      });
      setSchedulerVisible(true);
      return true;
    } catch (error: unknown) {
      showAppAlert(appAlert, 'No se pudo abrir la cita', getErrorMessage(error, 'Inténtalo de nuevo.'));
      return false;
    } finally {
      setProcessingSessionId(null);
    }
  }, [appAlert, processingSessionId]);

  const closeManagedSessionScheduler = useCallback(() => {
    if (schedulerSaving) {
      return;
    }

    setSchedulerVisible(false);
    setReferralPatient(undefined);setReplacement(undefined);
    setEditingSession(null);
  }, [schedulerSaving]);

  const openSessionDetail = useCallback(async (sessionId: string) => {
    const requestSeq = sessionDetailLoadSeqRef.current + 1;
    sessionDetailLoadSeqRef.current = requestSeq;
    setSelectedSessionId(sessionId);
    setSelectedSessionDetail(null);
    setSelectedSessionDetailError('');
    setSelectedSessionDetailLoading(true);

    try {
      const detail = await professionalService.getProfessionalSessionDetail(sessionId);
      if (sessionDetailLoadSeqRef.current !== requestSeq) return;
      setSelectedSessionDetail(detail);
    } catch (error: unknown) {
      if (sessionDetailLoadSeqRef.current !== requestSeq) return;
      setSelectedSessionDetailError(getErrorMessage(error, 'No se pudo cargar el detalle de la cita'));
    } finally {
      if (sessionDetailLoadSeqRef.current === requestSeq) {
        setSelectedSessionDetailLoading(false);
      }
    }
  }, []);

  const closeSessionDetail = useCallback(() => {
    sessionDetailLoadSeqRef.current += 1;
    setSelectedSessionId(null);
    setSelectedSessionDetail(null);
    setSelectedSessionDetailLoading(false);
    setSelectedSessionDetailError('');
  }, []);

  const retrySessionDetail = useCallback(() => {
    if (!selectedSessionId) return;
    void openSessionDetail(selectedSessionId);
  }, [openSessionDetail, selectedSessionId]);

  const openSelectedSessionPatient = useCallback(() => {
    if (!selectedSessionDetail) return;
    const { clientId } = selectedSessionDetail;
    closeSessionDetail();
    navigation.navigate('ClientProfile', { clientId });
  }, [closeSessionDetail, navigation, selectedSessionDetail]);

  const openSelectedSessionNotes = useCallback(() => {
    const target = selectedSessionDetail?.clinicalTarget;
    if (!target) return;

    closeSessionDetail();
    navigation.navigate('ClientProfile', {
      clientId: target.clientId,
      initialTab: 'clinical',
      clinicalWorkspace: 'sessions',
      focusSessionId: target.sessionId,
    });
  }, [closeSessionDetail, navigation, selectedSessionDetail]);

  const openSelectedSessionInvoice = useCallback(async () => {
    const invoice = selectedSessionDetail?.invoice;
    if (!invoice) return;

    if (isEditableInvoiceDraft(invoice)) {
      closeSessionDetail();
      navigation.navigate('CreateInvoice', { invoiceId: invoice.id });
      return;
    }

    try {
      await billingService.downloadInvoice(invoice.id, invoice.invoiceNumber);
    } catch (error: unknown) {
      showAppAlert(appAlert, 'Error', getErrorMessage(error, 'No se pudo abrir la factura'));
    }
  }, [appAlert, closeSessionDetail, navigation, selectedSessionDetail]);

  const handleCreateManagedSession = useCallback(
    async (input: professionalService.CreateManagedClientSessionInput) => {
      try {
        setSchedulerSaving(true);
        const session = await professionalService.createManagedClientSession(replacement ? {...input,replacesEventId:replacement.id} : input);
        setSchedulerVisible(false);
    setReferralPatient(undefined);setReplacement(undefined);
        setEditingSession(null);
        const date = new Date(session.date);
        focusCreatedSession(date);
        const when = formatMadridInstant(date, { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
        showAppAlert(appAlert, 'Cita creada', `Cita programada para el ${when}.`);
      } catch (error) {
        if (professionalService.isManagedSessionBufferConflictError(error)) {
          throw error;
        }

        const message = error instanceof Error ? error.message : 'No se pudo crear la cita';
        showAppAlert(appAlert, 'No se pudo crear la cita', message);
      } finally {
        setSchedulerSaving(false);
      }
    },
    [appAlert, focusCreatedSession, replacement],
  );

  const handleUpdateManagedSession = useCallback(
    async (input: professionalService.CreateManagedClientSessionInput) => {
      if (!editingSession) {
        return;
      }

      try {
        setSchedulerSaving(true);
        await professionalService.updateManagedSessionSchedule(editingSession.id, {
          date: input.date,
          duration: input.duration,
          type: input.type,
          overrideBuffer: input.overrideBuffer,
        });
        setSchedulerVisible(false);
    setReferralPatient(undefined);setReplacement(undefined);
        setEditingSession(null);
        showAppAlert(appAlert, 'Cita modificada', 'La cita se ha actualizado correctamente.');
        await refreshAfterMutation();
      } catch (error) {
        if (professionalService.isManagedSessionBufferConflictError(error)) {
          throw error;
        }

        const message = error instanceof Error ? error.message : 'No se pudo modificar la cita';
        showAppAlert(appAlert, 'No se pudo modificar la cita', message);
      } finally {
        setSchedulerSaving(false);
      }
    },
    [appAlert, editingSession, refreshAfterMutation],
  );

  useEffect(() => {
    trackProfessionalWorkspaceEvent({
      event: 'professional_agenda_opened',
      properties: {},
    });
  }, []);

  useEffect(() => {
    if (route.params?.openCreateSession && !loadingSchedulableClients) {
      setReferralPatient(route.params.referralClientId);
      setReplacement(route.params.replacementSlot);
      navigation.setParams({ openCreateSession: undefined,referralClientId:undefined,replacementSlot:undefined });
      void openManagedSessionScheduler();
    }
  }, [navigation, openManagedSessionScheduler, route.params?.openCreateSession, route.params?.referralClientId,route.params?.replacementSlot, loadingSchedulableClients]);

  useEffect(() => {
    const sessionId = route.params?.focusSessionId;
    if (!sessionId) return;
    navigation.setParams({ focusSessionId: undefined });
    void openSessionDetail(sessionId);
  }, [navigation, openSessionDetail, route.params?.focusSessionId]);

  useProfessionalTourAutoStart(
    'professional_sessions_v1',
    !agendaLoading && !loadError && !schedulerVisible && !settingsVisible && !route.params?.openAgendaSettings && !isAppAlertVisible,
  );

  const prepareSessionsListStep = useCallback(() => {
    dayScrollRef.current?.scrollTo({ y: 0, animated: false });
  }, []);

  useProfessionalTourStepPreparation(
    'professional.sessions.list',
    prepareSessionsListStep,
  );

  const schedulerClients = useMemo(
    () => {
      if (!editingSession) {
        return schedulableClients;
      }

      const existingClient = schedulableClients.find((client) => client.id === editingSession.clientId);
      return [
        existingClient
          ? hydrateSchedulerClientFromSession(existingClient, editingSession)
          : buildSchedulerClientFromSession(editingSession),
      ];
    },
    [editingSession, schedulableClients],
  );

  const schedulerInitialValues = useMemo(
    () => editingSession
      ? {
          clientId: editingSession.clientId,
          optionId: editingSession.privateOptionId, patientPackageId: editingSession.packageUses?.[0]?.patientPackageId,
          serviceName: editingSession.bookedPrivateServiceName,
          paidOnline: Boolean(editingSession.paymentBooking || editingSession.paymentManagedByOrigin),
          date: editingSession.date.toISOString(),
          duration: editingSession.duration,
          type: toSchedulerSessionType(editingSession.type),
        }
      : referralPatient && replacement?.date && replacement.type && replacement.duration
        ? {clientId:referralPatient,date:replacement.date,duration:replacement.duration,type:replacement.type} : null,
    [editingSession,referralPatient,replacement],
  );

  const getSessionDisplayStatus = useCallback(
    (session: ProfessionalSession): SessionStatusTone => resolveSessionDisplayStatus(session, currentTime),
    [currentTime],
  );

  const getStatusColor = useCallback(
    (status: SessionStatusTone) => getAgendaStatusPalette(theme, status).text,
    [theme],
  );

  const handleConfirmSession = useCallback(
    async (sessionId: string, clientName: string) => {
      if (processingSessionId) return;
      try {
        setProcessingSessionId(sessionId);
        await professionalService.updateSessionStatus(sessionId, 'CONFIRMED');
        showAppAlert(appAlert, 'Sesión confirmada', `Sesión con ${clientName} confirmada correctamente`);
        if (selectedSessionId === sessionId) closeSessionDetail();
        await refreshAfterMutation();
      } catch {
        showAppAlert(appAlert, 'Error', 'No se pudo confirmar la sesión');
      } finally {
        setProcessingSessionId(null);
      }
    },
    [appAlert, processingSessionId, refreshAfterMutation, selectedSessionId, closeSessionDetail],
  );

  const handleRejectSession = useCallback(
    async (sessionId: string, clientName: string) => {
      if (processingSessionId) return;
      let cancellationPayment: SessionPayment | undefined;
      let message = `¿Seguro que quieres rechazar la sesión con ${clientName}?`;
      try {
        const detail = await professionalService.getProfessionalSessionDetail(sessionId);
        if (detail.paymentBooking) {
          cancellationPayment = await getPayment(detail.paymentBooking.id, false);
          message += ` Se solicitará una devolución de ${paymentAmount(cancellationPayment.cancellationRefundCents)}.`;
        } else if (detail.networkShare?.paymentManagedByOrigin) {
          message += ' Se solicitará la devolución del saldo pendiente al paciente. El cobro lo gestiona quien lo derivó.';
        }
      } catch {
        showAppAlert(appAlert, 'Error', 'No se pudo comprobar la devolución. Vuelve a intentarlo.');
        return;
      }
      showAppAlert(appAlert, 'Rechazar sesión', message, [
        { text: 'No', style: 'cancel' },
        {
          text: 'Sí, rechazar',
          style: 'destructive',
          onPress: async () => {
            try {
              setProcessingSessionId(sessionId);
              if (cancellationPayment) await cancelPayment(cancellationPayment.id, false, cancellationPayment.cancellationRefundCents); else await professionalService.updateSessionStatus(sessionId, 'CANCELLED');
              if (selectedSessionId === sessionId) closeSessionDetail();
              await refreshAfterMutation();
            } catch {
              showAppAlert(appAlert, 'Error', 'No se pudo rechazar la sesión');
            } finally {
              setProcessingSessionId(null);
            }
          },
        },
      ]);
    },
    [appAlert, processingSessionId, refreshAfterMutation, selectedSessionId, closeSessionDetail],
  );

  const handleCancelSession = useCallback(
    async (sessionId: string, clientName: string) => {
      if (processingSessionId) return;
      let cancellationPayment: SessionPayment | undefined;
      let message = `¿Seguro que quieres cancelar la cita con ${clientName}?`;
      try {
        const detail = await professionalService.getProfessionalSessionDetail(sessionId);
        if (detail.paymentBooking) {
          cancellationPayment = await getPayment(detail.paymentBooking.id, false);
          message += ` Se solicitará una devolución de ${paymentAmount(cancellationPayment.cancellationRefundCents)}.`;
        } else if (detail.networkShare?.paymentManagedByOrigin) {
          message += ' Se solicitará la devolución del saldo pendiente al paciente. El cobro lo gestiona quien lo derivó.';
        }
      } catch {
        showAppAlert(appAlert, 'Error', 'No se pudo comprobar la devolución. Vuelve a intentarlo.');
        return;
      }
      showAppAlert(appAlert, 'Cancelar cita', message, [
        { text: 'No', style: 'cancel' },
        {
          text: 'Sí, cancelar',
          style: 'destructive',
          onPress: async () => {
            try {
              setProcessingSessionId(sessionId);
              if (cancellationPayment) await cancelPayment(cancellationPayment.id, false, cancellationPayment.cancellationRefundCents); else await professionalService.updateSessionStatus(sessionId, 'CANCELLED');
              showAppAlert(appAlert, 'Cita cancelada', 'La cita se ha cancelado correctamente.');
              if (selectedSessionId === sessionId) closeSessionDetail();
              await refreshAfterMutation();
            } catch {
              showAppAlert(appAlert, 'Error', 'No se pudo cancelar la cita');
            } finally {
              setProcessingSessionId(null);
            }
          },
        },
      ]);
    },
    [appAlert, processingSessionId, refreshAfterMutation, selectedSessionId, closeSessionDetail],
  );

  const handleJoinSession = useCallback(async (sessionId: string) => {
    try {
      await openSessionMeeting(sessionId, () => professionalService.getMeetingLink(sessionId));
    } catch (error) {
      showAppAlert(appAlert, 'Videollamada', error instanceof Error ? error.message : 'No se pudo abrir la videollamada.');
    }
  }, [appAlert]);

  const renderSessionActions = useCallback(
    (session: ProfessionalSession) => {
      if (session.origin === 'CLINIC') {
        return (
          <View style={styles.clinicManagedNotice}>
            <Ionicons name="business-outline" size={16} color={theme.textSecondary} />
            <Text style={styles.clinicManagedText}>
              Gestionada por clínica
            </Text>
            <View style={styles.clinicManagedAction}>
              <Button
                variant="outline"
                size="small"
                onPress={() => void openSessionDetail(session.id)}
                icon={<Ionicons name="calendar-clear-outline" size={16} color={theme.primary} />}
                fullWidth
              >
                Ver detalle
              </Button>
            </View>
          </View>
        );
      }

      const actions = session.actions;
      const canConfirmPending = actions?.canConfirm ?? session.status === 'pending';
      const canCancelPending = actions?.canCancel ?? true;

      if (session.status === 'pending' && canConfirmPending) {
        return (
          <View style={styles.actionRow}>
            <View style={styles.actionHalf}>
              <Button
                variant="primary"
                size="small"
                onPress={() => handleConfirmSession(session.id, session.clientName)}
                loading={processingSessionId === session.id}
                fullWidth
              >
                Confirmar
              </Button>
            </View>
            <View style={styles.actionHalf}>
              <Button
                variant="outline"
                size="small"
                onPress={() => handleRejectSession(session.id, session.clientName)}
                disabled={processingSessionId === session.id || !canCancelPending}
                fullWidth
              >
                Rechazar
              </Button>
            </View>
          </View>
        );
      }

      if (session.status === 'scheduled') {
        const isVideoSession = isProfessionalVideoSession(session);
        const videoCallSession = getProfessionalVideoCallSession(session);
        const buttonState = getVideoCallButtonState(videoCallSession);
        const buttonLabel = getVideoCallButtonLabel(buttonState, videoCallSession);
        const buttonStyle = getVideoCallButtonStyle(buttonState);
        const canJoin = isVideoCallButtonClickable(buttonState);
        const sessionStarted = session.date.getTime() <= currentTime.getTime();
        const sessionEnded = session.date.getTime() + session.duration * 60 * 1000 <= currentTime.getTime();
        const canModifySession = !sessionStarted && (actions?.canModifySchedule ?? false);
        const canCancelSession = !sessionEnded && (actions?.canCancel ?? true);
        const canJoinSession = Boolean(actions?.canJoinVideo) && canJoin;

        return (
          <View style={styles.actionStack}>
            {isVideoSession ? (
              <AnimatedPressable
                onPress={canJoinSession ? () => handleJoinSession(session.id) : undefined}
                disabled={!canJoinSession}
                hoverLift={false}
                pressScale={0.98}
                style={[
                  styles.joinButton,
                  {
                    backgroundColor: buttonStyle.backgroundColor,
                    borderColor: buttonStyle.borderColor || buttonStyle.backgroundColor,
                    opacity: buttonStyle.disabled || !canJoinSession ? 0.75 : 1,
                  },
                ]}
              >
                <Ionicons name={buttonLabel.icon as keyof typeof Ionicons.glyphMap} size={16} color={buttonStyle.textColor} />
                <Text style={[styles.joinButtonText, { color: buttonStyle.textColor }]}>
                  {buttonLabel.primary}
                </Text>
              </AnimatedPressable>
            ) : null}

            <View style={styles.actionRow}>
              {canModifySession ? (
                <View style={styles.actionHalf}>
                  <Button
                    variant="outline"
                    size="small"
                    onPress={() => openManagedSessionEditor(session)}
                    disabled={processingSessionId === session.id}
                    icon={<Ionicons name="create-outline" size={16} color={theme.primary} />}
                    fullWidth
                  >
                    Modificar
                  </Button>
                </View>
              ) : null}
              {canCancelSession ? (
                <View style={styles.actionHalf}>
                  <Button
                    variant="outline"
                    size="small"
                    onPress={() => handleCancelSession(session.id, session.clientName)}
                    disabled={processingSessionId === session.id}
                    fullWidth
                  >
                    Cancelar
                  </Button>
                </View>
              ) : null}
              <View style={styles.actionHalf}>
                <Button
                  variant="outline"
                  size="small"
                  onPress={() => void openSessionDetail(session.id)}
                  icon={<Ionicons name="person-circle-outline" size={16} color={theme.primary} />}
                  fullWidth
                >
                  Ver detalle
                </Button>
              </View>
            </View>
          </View>
        );
      }

      return (
        <View style={styles.actionRow}>
          <View style={styles.actionHalf}>
            <Button
              variant="outline"
              size="small"
              onPress={() => void openSessionDetail(session.id)}
              icon={<Ionicons name="person-circle-outline" size={16} color={theme.primary} />}
              fullWidth
            >
              Ver detalle
            </Button>
          </View>
        </View>
      );
    },
    [
      currentTime,
      handleConfirmSession,
      handleCancelSession,
      handleJoinSession,
      openManagedSessionEditor,
      openSessionDetail,
      handleRejectSession,
      processingSessionId,
      styles,
      theme.primary,
      theme.textSecondary,
    ],
  );

  const renderSessionCard = useCallback(
    (session: ProfessionalSession, compact = false) => {
      const status = getSessionDisplayStatus(session);
      const accentColor = getStatusColor(status);
      const conflict = session.status !== 'cancelled' && agenda.externalEvents.some(e => e.busy && Date.parse(e.startsAt) < session.date.getTime() + session.duration * 60_000 && Date.parse(e.endsAt) > session.date.getTime());
      return (<View key={session.id} style={{ gap: 4 }}>
        {conflict && <Text style={{ color: theme.warning, fontFamily: theme.fontSansSemiBold, fontSize: 12 }}>Coincide con otro compromiso</Text>}
        <ProfessionalAgendaSessionCard
          key={session.id}
          session={session}
          status={status}
          accentColor={accentColor}
          compact={compact}
          actions={compact ? undefined : renderSessionActions(session)}
          onOpen={(sessionId) => { void openSessionDetail(sessionId); }}
        /></View>
      );
    },
    [
      getSessionDisplayStatus,
      getStatusColor,
      openSessionDetail,
      renderSessionActions, agenda.externalEvents, theme,
    ],
  );

  const renderLoadErrorNotice = () => {
    if (!loadError || !hasLoadedOnce) {
      return null;
    }

    return (
      <View style={styles.loadErrorNotice}>
        <View style={styles.loadErrorTextBlock}>
          <Ionicons name="alert-circle-outline" size={20} color={theme.warning} />
          <View style={styles.loadErrorCopy}>
            <Text style={styles.loadErrorTitle}>No se pudieron actualizar las sesiones</Text>
            <Text style={styles.loadErrorMessage}>{retryAt ? rateLimitMessage(retryAt) : loadErrorMessage}</Text>
          </View>
        </View>
        <View style={styles.loadErrorAction}>
          <Button
            variant="outline"
            size="small"
            disabled={retryAt > 0}
            onPress={() => { void refreshAgenda(); }}
            loading={refreshing}
            fullWidth={isMobile}
          >
            Reintentar
          </Button>
        </View>
      </View>
    );
  };

  const renderLoadErrorState = () => (
    <View style={styles.loadErrorState}>
      <Ionicons name="cloud-offline-outline" size={44} color={theme.warning} />
      <Text style={styles.loadErrorStateTitle}>No se pudieron cargar las sesiones</Text>
      <Text style={styles.loadErrorStateSubtitle}>{retryAt ? rateLimitMessage(retryAt) : loadErrorMessage}</Text>
      <Button
        variant="primary"
        size="medium"
        disabled={retryAt > 0}
            onPress={() => { void refreshAgenda(); }}
        loading={initialLoading}
      >
        Reintentar
      </Button>
    </View>
  );

  const renderDayView = () => (
    <ProfessionalAgendaDayView
      externalEvents={agenda.externalEvents}
      scrollRef={dayScrollRef}
      selectedDate={selectedDate}
      currentTime={currentTime}
      sessions={sessionsForDate}
      scrollPosition={dayScrollPosition}
      scrollRequest={scrollRequest}
      scrollTarget={scrollTarget}
      dataReady={dataReady}
      onOpenSession={(id) => { void openSessionDetail(id); }}
    />
  );

  const renderWeekView = () => (
    <ProfessionalAgendaWeekView
      externalEvents={agenda.externalEvents}
      weekDays={weekDays}
      sessions={sessionsForWeek}
      gridEnabled={width >= 900}
      currentTime={currentTime}
      scrollPosition={weekScrollPosition}
      scrollRequest={scrollRequest}
      scrollTarget={scrollTarget}
      dataReady={dataReady}
      renderSessionCard={renderSessionCard}
      onOpenSession={(sessionId) => { void openSessionDetail(sessionId); }}
    />
  );

  const renderListView = () => (
    <ProfessionalAgendaListView
      externalEvents={agenda.externalEvents}
      scrollPosition={listScrollPosition}
      scrollRequest={scrollRequest}
      sessions={sessions}
      weekDays={weekDays}
      renderSessionCard={renderSessionCard}
    />
  );

  const renderMonthView = () => (
    <ProfessionalAgendaMonthView
      externalEvents={agenda.externalEvents}
      scrollPosition={monthScrollPosition}
      scrollRequest={scrollRequest}
      selectedDate={selectedDate}
      sessionsForSelectedDate={sessionsForDate}
      sessionsByDate={sessionsByDate}
      isMobile={isMobile}
      isTablet={isTablet}
      getStatus={getSessionDisplayStatus}
      getStatusColor={getStatusColor}
      renderSessionCard={renderSessionCard}
      onSelectDate={setSelectedDate}
      onOpenSession={(sessionId) => { void openSessionDetail(sessionId); }}
    />
  );

  if (initialLoading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={theme.primary} />
        <Text style={styles.loadingText}>Cargando sesiones...</Text>
      </View>
    );
  }

  return (
    <>
    <View style={styles.container}>
      {(agenda.externalLoadError || calendarVerificationNeedsAttention(agenda.externalVerification)) && <Text accessibilityRole="alert" style={{ padding: 12, color: theme.textSecondary, backgroundColor: theme.bgMuted, fontFamily: theme.fontSans }}>{agenda.externalLoadError || PROFESSIONAL_CALENDAR_WARNING}</Text>}
      {networkOpen && <DetailDialog visible title="Actividad de la red profesional" onClose={() => setNetworkOpen(false)} maxWidth={1150}>
        <NetworkStatistics embedded />
      </DetailDialog>}
      <ProfessionalAgendaToolbar
        viewMode={viewMode}
        selectedDate={selectedDate}
        weekDays={weekDays}
        originFilter={originFilter}
        statusFilter={statusFilter}
        visibleCount={sessions.length}
        sharedCount={agenda.externalEvents.filter(event=>event.kind==='REFERRAL').length}
        pendingCount={sessions.filter((session) => session.status === 'pending').length}
        summaryAvailable={!agendaLoading && !loadError}
        nextSessionLabel={nextUpcomingSession ? formatMadridInstant(nextUpcomingSession.date, { weekday: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : undefined}
        onJumpToNextSession={jumpToNextSession}
        onChangeStatus={setStatusFilter}
        onResetFilters={resetFilters}
        onPickDate={() => setDatePickerVisible(true)}
        externalRefreshing={agenda.externalRefreshing} externalVerification={agenda.externalVerification} googleCalendarStatus={agenda.googleCalendarStatus}
        onGoogleCalendar={() => navigateProfessionalSection(navigation, 'ProfessionalProfile', { initialTab: 'google' })}
        onNetworkActivity={() => setNetworkOpen(true)}
        onSettings={(anchor) => { setSettingsAnchor(anchor); setSettingsVisible(true); }}
        isMobile={isMobile}
        onChangeView={(nextView) => {
          setViewMode(nextView);
          trackProfessionalWorkspaceEvent({
            event: 'professional_agenda_view_changed',
            properties: { view: nextView },
          });
        }}
        onChangeOrigin={setOriginFilter}
        onNavigateDate={navigateDate}
        onGoToToday={goToToday}
      />

      <View style={styles.body}>
        <View style={styles.main}>
          {renderLoadErrorNotice()}
        {agenda.sharedError && <Text accessibilityRole="alert" style={{padding:8,color:theme.warning}}>No se pudieron consultar las citas derivadas. Se volverá a intentar automáticamente.</Text>}
        {!!agenda.collaborators?.length && ['ALL','REFERRAL','COLLABORATION'].includes(originFilter) && statusFilter!=='CANCELLED' &&
          <View style={{padding:8,flexDirection:'row',alignItems:'center',gap:8}}>
            <Text style={{color:theme.textSecondary,fontFamily:theme.fontSans}}>Derivadas</Text>
            <ScrollView horizontal contentContainerStyle={{gap:6}}>
              {[{id:'',name:'Todos'},...agenda.collaborators,{id:'off',name:'Ocultar'}].map(p=>
                <Button key={p.id} size="small" variant={agenda.sharedFilter===p.id?'primary':'outline'} onPress={()=>agenda.setSharedFilter(p.id)}>{p.name}</Button>)}
            </ScrollView>
          </View>}
          {!agendaLoading && !loadError && directoryRequests.length>0 && <View style={{margin:10,padding:12,borderRadius:10,flexDirection:'row',flexWrap:'wrap',alignItems:'center',gap:10,backgroundColor:theme.agendaProvenance.directory.background}}>
            <Ionicons name="compass-outline" size={22} color={theme.agendaProvenance.directory.text}/>
            <View style={{flex:1,minWidth:160}}><Text style={{fontFamily:theme.fontSansSemiBold,color:theme.textPrimary}}>{directoryRequests.length===1?'Solicitud del Directorio HERA':directoryRequests.length+' solicitudes del Directorio HERA'}</Text>
            <Text style={{fontFamily:theme.fontSans,fontSize:13,color:theme.textSecondary}}>Pendiente de confirmación · {directoryRequests[0].clientName}</Text></View>
            <Button size="small" variant="outline" onPress={()=>void openSessionDetail(directoryRequests[0].id)}>Ver solicitud</Button></View>}
          {preferenceError ? <Text accessibilityRole="alert" style={{ color: theme.warning, padding: 12 }}>{preferenceError}</Text> : null}
          {!agendaLoading && !loadError && sessions.length === 0 && agenda.externalEvents.length === 0 ? <View style={{ paddingHorizontal: 20, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <Text style={{ color: theme.textSecondary, fontFamily: theme.fontSans }}>{rawSessionCount ? 'No hay citas con estos filtros.' : 'No hay citas en este periodo.'}</Text>
            {rawSessionCount ? <Button size="small" variant="outline" onPress={() => { setOriginFilter('ALL'); setStatusFilter('ALL'); }}>Ver todas las citas</Button> : null}
          </View> : null}
          <View style={styles.sessionListTourContent}>
            <TourTarget
              id="professional.sessions.list"
              fill
              pointerEvents="none"
              spotlightStyle={styles.sessionListTourAnchorTargetFill}
              style={styles.sessionListTourAnchorTarget}
            >
              <View style={styles.sessionListTourAnchor} />
            </TourTarget>
            {showRefreshIndicator ? (
              <View
                pointerEvents="none"
                style={styles.refreshIndicator}
                accessible
                accessibilityRole="progressbar"
                accessibilityLabel="Actualizando agenda"
                accessibilityLiveRegion="polite"
                accessibilityState={{ busy: true }}
              >
                <ActivityIndicator size="small" color={theme.primary} />
                <Text style={styles.refreshIndicatorText}>Actualizando…</Text>
              </View>
            ) : null}
            {loadError && !hasLoadedOnce ? (
              renderLoadErrorState()
            ) : (
              <>
                {viewMode === 'day' ? renderDayView() : null}
                {viewMode === 'week' ? renderWeekView() : null}
                {viewMode === 'month' ? renderMonthView() : null}
                {viewMode === 'list' ? renderListView() : null}
              </>
            )}
          </View>
        </View>
      </View>
    </View>
      <ProfessionalAgendaDatePicker visible={datePickerVisible} selectedDate={selectedDate} onSelect={setSelectedDate} onClose={() => setDatePickerVisible(false)} />
      <ProfessionalAgendaSettings key={user?.id} visible={settingsVisible} anchor={settingsAnchor} onClose={() => setSettingsVisible(false)}
        onGoogleCalendar={() => navigateProfessionalSection(navigation, 'ProfessionalProfile', { initialTab: 'google' })}
        onAvailability={() => navigateProfessionalSection(navigation, 'ProfessionalAvailability')} />
      <AppointmentDetailSheet
        visible={Boolean(selectedSessionId)}
        mode="professional"
        professionalSession={selectedSessionDetail}
        loading={selectedSessionDetailLoading}
        error={selectedSessionDetailError}
        processing={processingSessionId === selectedSessionId}
        onClose={closeSessionDetail}
        onRetry={retrySessionDetail}
        onDirectoryReturned={() => {
          retrySessionDetail();
          void refreshAfterMutation();
        }}
        onConfirm={selectedSessionDetail ? () => void handleConfirmSession(selectedSessionDetail.id, selectedSessionDetail.client?.displayName ?? 'paciente') : undefined}
        onCancel={selectedSessionDetail ? () => void (selectedSessionDetail.status === 'PENDING' ? handleRejectSession : handleCancelSession)(selectedSessionDetail.id, selectedSessionDetail.client?.displayName ?? 'paciente') : undefined}
        onReschedule={selectedSessionDetail ? () => {
          void openManagedSessionEditor({ id: selectedSessionDetail.id, clientName: selectedSessionDetail.client?.displayName ?? 'Paciente', clientAvatar: selectedSessionDetail.client?.user?.avatar ?? undefined }).then((opened) => { if (opened) closeSessionDetail(); });
        } : undefined}
        onOpenPatient={selectedSessionDetail ? openSelectedSessionPatient : undefined}
        onProposeReferral={selectedSessionDetail?.privateReferralAvailable && !selectedSessionDetail.clinicContext ? () => { const clientId = selectedSessionDetail.clientId; setSelectedSessionId(null); navigation.navigate('Referrals', { clientId }); } : undefined}
        onOpenNotes={selectedSessionDetail?.clinicalTarget ? openSelectedSessionNotes : undefined}
        onOpenInvoice={selectedSessionDetail?.status === 'COMPLETED' && selectedSessionDetail.invoice
          ? () => void openSelectedSessionInvoice()
          : undefined}
        onJoinVideo={selectedSessionDetail?.actions?.canJoinVideo ? () => {
          void handleJoinSession(selectedSessionDetail.id);
        } : undefined}
      />
      <ManagedSessionSchedulerModal
        visible={schedulerVisible}
        clients={schedulerClients}
        initialClientId={editingSession?.clientId ?? referralPatient ?? null}
        editingSessionId={editingSession?.id ?? null}
        initialValues={schedulerInitialValues}
        mode={editingSession ? 'edit' : 'create'}
        saving={schedulerSaving}
        onClose={closeManagedSessionScheduler}
        onSubmit={editingSession ? handleUpdateManagedSession : handleCreateManagedSession}
      />
    </>
  );
}

function createStyles(theme: Theme, isMobile: boolean) {
  return StyleSheet.create({
    container: {
      flex: 1,
      minHeight: 0,
      backgroundColor: theme.bg,
    },
    loadingContainer: {
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
      backgroundColor: theme.bg,
      gap: spacing.md,
    },
    loadingText: {
      color: theme.textSecondary,
      fontFamily: theme.fontSans,
      fontSize: typography.fontSizes.md,
    },
    body: {
      flex: 1,
      minHeight: 0,
      flexDirection: 'row',
    },
    main: {
      flex: 1,
      minWidth: 0,
      minHeight: 0,
    },
    sessionListTourContent: {
      flex: 1,
      minHeight: 0,
      position: 'relative',
    },
    refreshIndicator: {
      position: 'absolute',
      top: spacing.sm,
      right: isMobile ? spacing.md : spacing.lg,
      zIndex: 20,
      minHeight: 32,
      paddingHorizontal: spacing.sm,
      borderWidth: 1,
      borderColor: theme.border,
      borderRadius: borderRadius.full,
      backgroundColor: theme.bgElevated,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
    },
    refreshIndicatorText: {
      color: theme.textSecondary,
      fontFamily: theme.fontSansSemiBold,
      fontSize: typography.fontSizes.xs,
    },
    sessionListTourAnchorTarget: {
      position: 'absolute',
      top: 0,
      left: isMobile ? spacing.md : spacing.lg,
      right: isMobile ? spacing.md : spacing.lg,
      height: isMobile ? 88 : 112,
    },
    sessionListTourAnchorTargetFill: {
      width: '100%',
      height: '100%',
    },
    sessionListTourAnchor: {
      flex: 1,
      width: '100%',
      height: '100%',
    },
    loadErrorNotice: {
      marginHorizontal: isMobile ? spacing.md : spacing.lg,
      marginTop: spacing.sm,
      padding: spacing.md,
      borderRadius: borderRadius.lg,
      borderWidth: 1,
      borderColor: theme.warning,
      backgroundColor: theme.warningBg,
      flexDirection: isMobile ? 'column' : 'row',
      alignItems: isMobile ? 'stretch' : 'center',
      justifyContent: 'space-between',
      gap: spacing.md,
    },
    loadErrorTextBlock: {
      flex: 1,
      minWidth: 0,
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: spacing.sm,
    },
    loadErrorCopy: {
      flex: 1,
      minWidth: 0,
      gap: 2,
    },
    loadErrorTitle: {
      color: theme.textPrimary,
      fontFamily: theme.fontSansBold,
      fontSize: typography.fontSizes.sm,
    },
    loadErrorMessage: {
      color: theme.textSecondary,
      fontFamily: theme.fontSans,
      fontSize: typography.fontSizes.sm,
      lineHeight: 20,
    },
    loadErrorAction: {
      width: isMobile ? '100%' : 132,
    },
    loadErrorState: {
      flex: 1,
      minHeight: 320,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: spacing.xl,
      gap: spacing.md,
    },
    loadErrorStateTitle: {
      color: theme.textPrimary,
      fontFamily: theme.fontSansBold,
      fontSize: typography.fontSizes.xl,
      textAlign: 'center',
    },
    loadErrorStateSubtitle: {
      maxWidth: 520,
      color: theme.textSecondary,
      fontFamily: theme.fontSans,
      fontSize: typography.fontSizes.md,
      lineHeight: 24,
      textAlign: 'center',
    },
    actionStack: {
      gap: spacing.sm,
    },
    actionRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: spacing.sm,
    },
    actionHalf: {
      flex: 1,
      minWidth: 120,
    },
    clinicManagedNotice: {
      minHeight: 44,
      padding: spacing.sm,
      borderWidth: 1,
      borderColor: theme.borderLight,
      borderRadius: borderRadius.md,
      backgroundColor: theme.bgMuted,
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      gap: spacing.sm,
    },
    clinicManagedText: {
      flex: 1,
      minWidth: 150,
      color: theme.textSecondary,
      fontFamily: theme.fontSansSemiBold,
      fontSize: typography.fontSizes.sm,
      lineHeight: 20,
    },
    clinicManagedAction: {
      minWidth: 130,
    },
    joinButton: {
      minHeight: 42,
      paddingHorizontal: spacing.md,
      borderWidth: 1,
      borderRadius: borderRadius.lg,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.xs,
    },
    joinButtonText: {
      fontFamily: theme.fontSansSemiBold,
      fontSize: typography.fontSizes.sm,
    },
  });
}
