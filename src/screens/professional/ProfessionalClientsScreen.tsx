import { getPatientDirectory, activityLabels, type ActivityFilter, type ConsentFilter } from '../../services/patientDirectoryService';
import { WorkflowTabs } from '../referrals/WorkflowUI';
import { ViewToggle, type ViewMode } from '../specialists/components/ViewToggle';
import { patientOriginLabel } from '../../utils/patientProvenance';
import { CommissionInfoLink } from '../commissions/CommissionLinks';
import { useGeneralRateLimit, useRateLimitRecovery } from '../../hooks/useGeneralRateLimit';
import { rateLimitMessage } from '../../services/generalRateLimit';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useNavigation, useRoute, useFocusEffect, useIsFocused } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { z } from 'zod';
import { showAppAlert, useAppAlert, useAppAlertState } from '../../components/common/alert';
import { AnimatedPressable, Button, Card } from '../../components/common';
import { SimpleDropdown } from '../../components/common/SimpleDropdown';
import { TourTarget } from '../../components/onboarding/TourTarget';
import { useProfessionalTourAutoStart } from '../../components/onboarding/professionalTourContext';
import { ManagedSessionSchedulerModal } from '../../components/professional/ManagedSessionSchedulerModal';
import { borderRadius, shadows, spacing, typography } from '../../constants/colors';
import type { AppRouteProp, RootStackParamList } from '../../constants/types';
import type { Theme } from '../../constants/theme';
import { useTheme } from '../../contexts/ThemeContext';
import {
  getErrorCode,
  getErrorMessage,
} from '../../constants/errors';
import * as clinicalService from '../../services/clinicalService';
import { createManagedPatientWithInitialConsent } from '../../services/managedPatientConsentService';
import { SubscriptionActionLink } from '../../components/subscriptions/SubscriptionActionLink';
import * as professionalService from '../../services/professionalService';
import type { UploadAsset } from '../../utils/multipartUpload';
import {
  CLINICAL_PIN_REGEX,
  CONSENT_DOCUMENT_MIME_TYPES,
  emptyManagedClientForm,
  managedClientSchema,
  type ConsentCaptureMode,
  type ManagedClientForm,
} from './managedClientFormDomain';

type NavigationProp = NativeStackNavigationProp<RootStackParamList, 'ProfessionalClients'>;
type SourceFilter = professionalService.ClientProvenanceFilter;
type LifecycleFilter = professionalService.ClientLifecycleFilter;
type IoniconName = React.ComponentProps<typeof Ionicons>['name'];

const FILTERS: Array<{ label: string; value: SourceFilter }> = [
  { label: 'Todos', value: 'ALL' },
  { label: 'Directorio HERA', value: 'DIRECTORY' },
  { label: 'Cartera propia', value: 'OWN' },
  { label: 'Recibidos por derivación', value: 'REFERRED' },
  { label: 'Procedencia pendiente', value: 'UNDETERMINED' },
];

const LIFECYCLE_FILTERS: Array<{ label: string; value: LifecycleFilter }> = [
  { label: 'No archivados', value: 'ACTIVE' },
  { label: 'Archivados', value: 'ARCHIVED' },
  { label: 'Todos', value: 'ALL' },
];

const emptyForm = emptyManagedClientForm;

const textStyles = {
  caption: { fontSize: typography.fontSizes.xs, lineHeight: 18 },
  bodySmall: { fontSize: typography.fontSizes.sm, lineHeight: 21 },
  body: { fontSize: typography.fontSizes.md, lineHeight: 24 },
  h4: { fontSize: typography.fontSizes.xl, lineHeight: 28 },
  h3: { fontSize: typography.fontSizes.xxl, lineHeight: 32 },
  h1: { fontSize: typography.fontSizes.xxxxl, lineHeight: 40 },
};

const formatDate = (date?: string | Date | null, options?: Intl.DateTimeFormatOptions) => {
  if (!date) {
    return 'Sin fecha';
  }

  return new Date(date).toLocaleDateString('es-ES', options || {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
};

const getConsentLabel = (client: professionalService.Client): string => {
  if (client.treatmentConsentStatus === 'GRANTED') {
    return 'Consentimiento firmado';
  }

  return client.treatmentConsentStatus === 'REVOKED' ? 'Consentimiento retirado' : 'Consentimiento pendiente';
};

const getConsentTone = (
  client: professionalService.Client,
  theme: Theme
): { backgroundColor: string; borderColor: string; color: string; iconName: IoniconName } => {
  const status = (client.treatmentConsentStatus === 'GRANTED') ? theme.status.confirmed : theme.status.pending;

  return {
    backgroundColor: status.bg,
    borderColor: status.border,
    color: status.text,
    iconName: (client.treatmentConsentStatus === 'GRANTED') ? 'shield-checkmark-outline' : 'time-outline',
  };
};

const getConsentDocumentName = (document: UploadAsset | null): string =>
  document?.fileName || document?.name || 'Documento seleccionado';

const pickInitialConsentDocument = async (): Promise<UploadAsset | null> => {
  const result = await DocumentPicker.getDocumentAsync({
    type: CONSENT_DOCUMENT_MIME_TYPES,
    copyToCacheDirectory: true,
    multiple: false,
  });

  if (result.canceled || !result.assets?.length) {
    return null;
  }

  const asset = result.assets[0] as DocumentPicker.DocumentPickerAsset & UploadAsset;

  return {
    ...asset,
    fileName: asset.fileName || asset.name || null,
    name: asset.name || asset.fileName || null,
    mimeType: asset.mimeType || null,
  };
};

const getSessionCountLabel = (count: number): string =>
  count === 1 ? 'sesión' : 'sesiones';

function ClientAvatar({
  client,
  theme,
  styles: avatarStyles,
}: {
  client: professionalService.Client;
  theme: Theme;
  styles: ReturnType<typeof createStyles>;
}) {
  const [photoStatus, setPhotoStatus] = useState<'loading' | 'loaded' | 'failed'>('loading');
  const photo = client.user?.avatar?.trim();
  const name = client.displayName?.trim() || client.user?.name?.trim() || 'Paciente';
  const initials = (client.initials?.replace(/\s+/g, '') ||
    name.split(/\s+/).slice(0, 2).map(part => part[0]).join('')).slice(0, 2).toUpperCase();

  return (
    <View style={[avatarStyles.avatar, { backgroundColor: theme.primary + '14' }]}>
      {photoStatus !== 'loaded' && (
        <Text
          style={[avatarStyles.avatarText, { color: theme.primary }]}
          accessibilityLabel={`Iniciales de ${name}: ${initials}`}
          numberOfLines={1}
        >
          {initials}
        </Text>
      )}
      {photo && photoStatus !== 'failed' ? (
        <Image
          source={{ uri: photo }}
          style={[avatarStyles.avatarImage, { opacity: photoStatus === 'loaded' ? 1 : 0 }]}
          accessibilityLabel={`Foto de ${name}`}
          resizeMode="cover"
          onLoad={() => setPhotoStatus('loaded')}
          onError={() => setPhotoStatus('failed')}
        />
      ) : null}
    </View>
  );
}

function MetricCard({
  icon,
  label,
  value,
  theme,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: string;
  theme: Theme;
}) {
  return (
    <Card variant="default" padding="large" style={styles.metricCard}>
      <View style={[styles.metricIconWrap, { backgroundColor: theme.primary + '16' }]}>
        <Ionicons name={icon} size={18} color={theme.primary} />
      </View>
      <Text style={[styles.metricLabel, { color: theme.textSecondary, fontFamily: theme.fontSans }]}>
        {label}
      </Text>
      <Text style={[styles.metricValue, { color: theme.textPrimary, fontFamily: theme.fontHeading }]}>
        {value}
      </Text>
    </Card>
  );
}

export function ProfessionalClientsScreen() {
  const retryAt = useGeneralRateLimit();
  const isFocused = useIsFocused();
  const clientsRequestSequence = useRef(0);
  const clientsInFlight = useRef<string | null>(null);
  const clientsMutationPending = useRef(false);
  const loadClientsRef = useRef<(afterMutation?: boolean) => Promise<void>>(async () => undefined);
  const navigation = useNavigation<NavigationProp>();
  const route = useRoute<AppRouteProp<'ProfessionalClients'>>();
  const appAlert = useAppAlert();
  const { isVisible: isAppAlertVisible } = useAppAlertState();
  const { width } = useWindowDimensions();
  const { theme, isDark } = useTheme();
  const stylesForTheme = useMemo(() => createStyles(theme, isDark), [theme, isDark]);
  const isDesktop = width >= 1180;
  const isMobile = width < 768;
  const [gridWidth, setGridWidth] = useState(0);
  const [viewMode, setViewMode] = useState<ViewMode>('grid');

  const [clientsDataKey, setClientsDataKey] = useState('');
  const [clients, setClients] = useState<professionalService.Client[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>('ALL');
  const [lifecycleFilter, setLifecycleFilter] = useState<LifecycleFilter>('ACTIVE');
  const [consentFilter, setConsentFilter] = useState<ConsentFilter>('ALL');
  const [activityFilter, setActivityFilter] = useState<ActivityFilter>('ALL');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [nextPage, setNextPage] = useState<number | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const moreInFlight = useRef(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [modalVisible, setModalVisible] = useState(false);
  const [sessionModalVisible, setSessionModalVisible] = useState(false);
  const [sessionSaving, setSessionSaving] = useState(false);
  const [selectedSessionClient, setSelectedSessionClient] = useState<professionalService.Client | null>(null);
  const [hasAcceptedDpa, setHasAcceptedDpa] = useState<boolean | null>(null);
  const [dpaStatusLoading, setDpaStatusLoading] = useState(true);
  const [dpaSubmitting, setDpaSubmitting] = useState(false);
  const [clinicalAccessStatus, setClinicalAccessStatus] = useState<clinicalService.ClinicalAccessStatus | null>(null);
  const [clinicalAccessToken, setClinicalAccessToken] = useState<string | null>(null);
  const [form, setForm] = useState<ManagedClientForm>(emptyForm);
  const [formErrors, setFormErrors] = useState<Partial<Record<keyof ManagedClientForm, string>>>({});
  const clinicalAccessTokenRef = useRef<string | null>(null);

  // Keep cards readable within the actual content area, including the sidebar.
  const gridColumns = Math.max(1, Math.min(3, Math.floor((gridWidth + spacing.md) / (320 + spacing.md))));
  const cardWidth = (gridWidth - spacing.md * (gridColumns - 1)) / gridColumns;
  const stackCardActions = gridWidth > 0 && cardWidth < 280;

  const syncClinicalAccessToken = useCallback((nextToken: string | null) => {
    clinicalAccessTokenRef.current = nextToken;
    setClinicalAccessToken(nextToken);
  }, []);
  const clinicalSessionActive = Boolean(clinicalAccessToken && clinicalAccessStatus?.session.active);
  const canAttachInitialConsent = clinicalSessionActive || Boolean(clinicalAccessStatus?.hasPin);
  const initialConsentPinRequired =
    form.consentCaptureMode === 'UPLOAD_NOW' && !clinicalSessionActive;

  useEffect(() => { const timer = setTimeout(() => setDebouncedSearch(searchQuery.trim()), 300); return () => clearTimeout(timer); }, [searchQuery]);
  const loadClients = useCallback(async (afterMutation = false) => {
    const key = JSON.stringify([sourceFilter, lifecycleFilter, activityFilter, consentFilter, debouncedSearch]);
    if (clientsInFlight.current === key) {
      if (afterMutation) clientsMutationPending.current = true;
      return;
    }
    const sequence = ++clientsRequestSequence.current;
    clientsInFlight.current = key;
    try {
      setLoading(true);
      setError(null);
      const response = await getPatientDirectory({ provenance: sourceFilter, archive: lifecycleFilter === 'ACTIVE' ? 'OPEN' : lifecycleFilter, activity: activityFilter, ...(consentFilter !== 'ALL' && {consent: consentFilter}), q: debouncedSearch });
      const data = response.items;
      if (sequence !== clientsRequestSequence.current || clientsMutationPending.current) return;
      setClientsDataKey(key);
      setClients(data);
      setNextPage(response.pageInfo.nextPage);
    } catch (loadError: unknown) {
      if (sequence === clientsRequestSequence.current) setError(getErrorMessage(loadError, 'No se pudo cargar tu base de pacientes'));
    } finally {
      if (sequence === clientsRequestSequence.current) {
        clientsInFlight.current = null;
        if (clientsMutationPending.current) {
          clientsMutationPending.current = false;
          void loadClientsRef.current();
        } else {
          setLoading(false);
        }
      }
    }
  }, [lifecycleFilter, sourceFilter, activityFilter, consentFilter, debouncedSearch]);
  loadClientsRef.current = loadClients;

  const loadClinicalAccessStatus = useCallback(async (sessionToken?: string | null) => {
    try {
      setDpaStatusLoading(true);
      const tokenToCheck = sessionToken ?? clinicalAccessTokenRef.current;
      const status = await clinicalService.getClinicalAccessStatus(tokenToCheck || undefined);
      const accepted = clinicalService.hasAcceptedCurrentDataProcessingAgreement(status);
      setClinicalAccessStatus(status);
      setHasAcceptedDpa(accepted);
      if (tokenToCheck && !status.session.active) {
        syncClinicalAccessToken(null);
      }
      return accepted;
    } catch (statusError: unknown) {
      setHasAcceptedDpa(null);
      setClinicalAccessStatus(null);
      setError(getErrorMessage(statusError, 'No se pudo comprobar el encargo de tratamiento'));
      return null;
    } finally {
      setDpaStatusLoading(false);
    }
  }, [syncClinicalAccessToken]);

  useFocusEffect(useCallback(() => {
    void loadClients();
    return () => {
      clientsRequestSequence.current += 1;
      clientsInFlight.current = null;
      clientsMutationPending.current = false;
    };
  }, [loadClients]));

  useFocusEffect(useCallback(() => {
    void loadClinicalAccessStatus();
  }, [loadClinicalAccessStatus]));

  useRateLimitRecovery(isFocused, () => {
    void loadClients();
    void loadClinicalAccessStatus();
  }, { reloadsOnFocus: true });

  useProfessionalTourAutoStart(
    'professional_clients_v1',
    !loading && !error && !modalVisible && !sessionModalVisible && !isAppAlertVisible,
  );

  const hasCurrentClientsData = clientsDataKey === JSON.stringify([sourceFilter, lifecycleFilter, activityFilter, consentFilter, debouncedSearch]);
  const filteredClients = hasCurrentClientsData ? clients : [];
  const loadMore = async () => {
    if (!hasCurrentClientsData || loading || !nextPage || moreInFlight.current) return;
    moreInFlight.current = true; setLoadingMore(true);
    const sequence = clientsRequestSequence.current;
    try {
      const response = await getPatientDirectory({ page: nextPage, provenance: sourceFilter, archive: lifecycleFilter === 'ACTIVE' ? 'OPEN' : lifecycleFilter, activity: activityFilter, ...(consentFilter !== 'ALL' && {consent: consentFilter}), q: debouncedSearch });
      if (sequence !== clientsRequestSequence.current) return;
      setClients(previous => [...previous, ...response.items.filter(row => !previous.some(p => p.id === row.id))]);
      setNextPage(response.pageInfo.nextPage); setError(null);
    } catch (failure) { if (sequence === clientsRequestSequence.current) setError(getErrorMessage(failure, 'No se pudieron cargar más fichas.')); }
    finally { moreInFlight.current = false; setLoadingMore(false); }
  };

  const resetForm = () => {
    setForm(emptyForm);
    setFormErrors({});
  };

  const openManagedClientForm = (options: { reset?: boolean } = {}) => {
    if (options.reset !== false) {
      resetForm();
    }
    setModalVisible(true);
  };

  useEffect(() => {
    if (!route.params?.openCreatePatient || dpaStatusLoading || dpaSubmitting) return;
    navigation.setParams({ openCreatePatient: undefined });
    openManagedClientModal();
  }, [navigation, route.params?.openCreatePatient, dpaStatusLoading, dpaSubmitting]);

  const updateFormField = <K extends keyof ManagedClientForm>(field: K, value: ManagedClientForm[K]) => {
    setForm((current) => ({ ...current, [field]: value }));
    setFormErrors((current) => ({ ...current, [field]: undefined }));
  };

  const updateConsentCaptureMode = (mode: ConsentCaptureMode) => {
    if (mode === 'UPLOAD_NOW' && !canAttachInitialConsent) {
      setFormErrors((current) => ({
        ...current,
        consentCaptureMode:
          'Configura el PIN clínico desde el área clínica antes de adjuntar el consentimiento en el alta.',
      }));
      return;
    }

    setForm((current) => ({
      ...current,
      consentCaptureMode: mode,
      ...(mode === 'UPLOAD_LATER'
        ? { consentDocument: null, clinicalPin: '' }
        : {}),
    }));
    setFormErrors((current) => ({
      ...current,
      consentCaptureMode: undefined,
      consentDocument: undefined,
      clinicalPin: undefined,
    }));
  };

  const handlePickInitialConsentDocument = async () => {
    try {
      const document = await pickInitialConsentDocument();
      if (!document) return;

      updateFormField('consentDocument', document);
    } catch (pickError: unknown) {
      setFormErrors((current) => ({
        ...current,
        consentDocument: getErrorMessage(pickError, 'No se pudo seleccionar el documento.'),
      }));
    }
  };

  const handleRemoveInitialConsentDocument = () => {
    setForm((current) => ({ ...current, consentDocument: null }));
    setFormErrors((current) => ({ ...current, consentDocument: undefined }));
  };

  const ensureClinicalAccessForInitialConsent = async (pin: string): Promise<string> => {
    const currentToken = clinicalAccessTokenRef.current;

    if (currentToken) {
      const status = await clinicalService.getClinicalAccessStatus(currentToken);
      setClinicalAccessStatus(status);

      if (status.session.active) {
        return currentToken;
      }

      syncClinicalAccessToken(null);
    }

    const status = clinicalAccessStatus ?? await clinicalService.getClinicalAccessStatus();
    setClinicalAccessStatus(status);

    if (!status.hasPin) {
      throw new Error('Configura tu PIN clínico antes de adjuntar el consentimiento en el alta.');
    }

    if (!CLINICAL_PIN_REGEX.test(pin)) {
      throw new Error('Introduce un PIN clínico válido de 6 dígitos.');
    }

    const session = await clinicalService.unlockClinicalArea(pin);
    syncClinicalAccessToken(session.token);
    setClinicalAccessStatus((current) => current
      ? {
          ...current,
          session: {
            active: true,
            sessionId: session.sessionId,
            createdAt: new Date().toISOString(),
            absoluteExpiresAt: session.absoluteExpiresAt,
            idleExpiresAt: session.idleExpiresAt,
          },
        }
      : current);

    return session.token;
  };

  const handleAcceptDataProcessingAgreement = async (
    options: { openFormAfterAccept?: boolean; resetFormBeforeOpen?: boolean } = {}
  ) => {
    try {
      setDpaSubmitting(true);
      setError(null);
      await clinicalService.acceptDataProcessingAgreement(clinicalAccessStatus?.currentDataProcessingAgreementVersion);
      setHasAcceptedDpa(true);

      if (options.openFormAfterAccept) {
        openManagedClientForm({ reset: options.resetFormBeforeOpen });
        return;
      }

      showAppAlert(appAlert, 'Encargo aceptado', 'Ya puedes crear pacientes desde esta pantalla.');
    } catch (acceptError: unknown) {
      showAppAlert(
        appAlert,
        'No se pudo aceptar el encargo',
        getErrorMessage(acceptError, 'No se pudo aceptar el encargo de tratamiento')
      );
    } finally {
      setDpaSubmitting(false);
    }
  };

  const promptDataProcessingAgreement = async (
    options: { openFormAfterAccept?: boolean; resetFormBeforeOpen?: boolean } = {}
  ) => {
    const action = await appAlert.choose<'accept' | 'cancel' | 'read'>({
      title: 'Encargo de tratamiento',
      tone: 'info',
      dismissible: true,
      message:
        'Antes de crear pacientes desde tu panel, HERA necesita registrar que aceptas el encargo de tratamiento vigente.\n\n' +
        'Este acuerdo permite que HERA trate los datos que introduzcas siguiendo tus instrucciones como profesional, con medidas de seguridad y confidencialidad. No sustituye al consentimiento informado del paciente ni te obliga a crear una historia clínica; solo habilita el uso seguro de pacientes de tu consulta en HERA.',
      actions: [
        { label: 'Ahora no', value: 'cancel', role: 'cancel' },
        { label: 'Leer el acuerdo', value: 'read' },
        { label: 'Aceptar y continuar', value: 'accept', role: 'confirm' },
      ],
    });

    if (action === 'read') navigation.navigate('LegalDocument', { documentKey: 'PROFESSIONAL_DATA_PROCESSING_TERMS', version: clinicalAccessStatus?.currentDataProcessingAgreementVersion });
    if (action === 'accept') {
      await handleAcceptDataProcessingAgreement(options);
    }
  };

  const promptDataProcessingStatusRetry = async () => {
    const action = await appAlert.choose<'retry' | 'cancel'>({
      title: 'Comprobación pendiente',
      tone: 'warning',
      dismissible: true,
      message:
        'Antes de crear pacientes tenemos que comprobar si ya aceptaste el encargo de tratamiento vigente. Si la conexión falló hace un momento, puedes reintentarlo ahora.',
      actions: [
        { label: 'Cancelar', value: 'cancel', role: 'cancel' },
        { label: 'Reintentar', value: 'retry', role: 'confirm' },
      ],
    });

    if (action !== 'retry') {
      return;
    }

    const accepted = await loadClinicalAccessStatus();
    if (accepted === true) {
      openManagedClientForm();
      return;
    }

    if (accepted === false) {
      await promptDataProcessingAgreement({ openFormAfterAccept: true });
    }
  };

  const openManagedClientModal = () => {
    if (dpaStatusLoading) {
      void appAlert.info({
        title: 'Comprobando encargo',
        message: 'Estamos comprobando el estado del encargo de tratamiento. Inténtalo de nuevo en unos segundos.',
      });
      return;
    }

    if (hasAcceptedDpa === false) {
      void promptDataProcessingAgreement({ openFormAfterAccept: true });
      return;
    }

    if (hasAcceptedDpa === null) {
      void promptDataProcessingStatusRetry();
      return;
    }

    openManagedClientForm();
  };

  const handleCreateManagedClient = async () => {
    try {
      setSaving(true);
      setError(null);
      setFormErrors({});

      const parsed = managedClientSchema.parse(form);
      let initialConsentAccessToken: string | null = null;

      if (parsed.consentCaptureMode === 'UPLOAD_NOW') {
        if (!canAttachInitialConsent) {
          setFormErrors((current) => ({
            ...current,
            consentCaptureMode:
              'Configura el PIN clínico desde el área clínica antes de adjuntar el consentimiento en el alta.',
          }));
          return;
        }

        try {
          initialConsentAccessToken = await ensureClinicalAccessForInitialConsent(parsed.clinicalPin);
        } catch (accessError: unknown) {
          setFormErrors((current) => ({
            ...current,
            clinicalPin: getErrorMessage(accessError, 'No se pudo desbloquear el área clínica.'),
          }));
          return;
        }
      }

      const result = await createManagedPatientWithInitialConsent({
        client: {
          firstName: parsed.firstName,
          lastName: parsed.lastName,
          email: parsed.email,
          phone: parsed.phone,
          billingFullName: parsed.billingFullName,
          billingTaxId: parsed.billingTaxId,
          billingAddress: parsed.billingAddress,
          billingPostalCode: parsed.billingPostalCode,
          billingCity: parsed.billingCity,
          billingCountry: parsed.billingCountry,

        },
        consentDocument:
          parsed.consentCaptureMode === 'UPLOAD_NOW'
            ? parsed.consentDocument
            : null,
        clinicalAccessToken: initialConsentAccessToken,

      });

      setClients((current) => [
        result.client,
        ...current.filter((client) => client.id !== result.client.id),
      ]);
      void loadClientsRef.current(true);
      setModalVisible(false);
      resetForm();

      if (result.consentError) {
        showAppAlert(
          appAlert,
          'Paciente creado',
          `La ficha se creó, pero no se pudo confirmar el registro del consentimiento informado. Revísalo en la ficha antes de reintentarlo: ${getErrorMessage(
            result.consentError,
            'podrás completarlo desde el área clínica.'
          )}`
        );
        return;
      }

      if (route.params?.returnToReferral) {
        navigation.setParams({ returnToReferral: undefined, agreementVersionId: undefined });
        navigation.navigate('Referrals', { clientId: result.client.id, agreementVersionId: route.params.agreementVersionId });
        return;
      }
      if (result.consentCompleted) {
        showAppAlert(
          appAlert,
          'Consentimiento registrado',
          'Paciente creado y consentimiento informado firmado registrado.'
        );
      }
    } catch (createError: unknown) {
      if (createError instanceof z.ZodError) {
        const nextErrors: Partial<Record<keyof ManagedClientForm, string>> = {};
        createError.issues.forEach((issue) => {
          const field = issue.path[0] as keyof ManagedClientForm | undefined;
          if (field) {
            nextErrors[field] = issue.message;
          }
        });
        setFormErrors(nextErrors);
        return;
      }

      const errorCode = getErrorCode(createError);
      if (errorCode === 'DATA_PROCESSING_AGREEMENT_REQUIRED') {
        setHasAcceptedDpa(false);
        setModalVisible(false);
        void promptDataProcessingAgreement({
          openFormAfterAccept: true,
          resetFormBeforeOpen: false,
        });
        return;
      }

      setError(getErrorMessage(createError, 'No se pudo crear el paciente'));
    } finally {
      setSaving(false);
    }
  };

  const openSessionScheduler = (client: professionalService.Client) => {
    if (client.archivedAt) {
      return;
    }

    setSelectedSessionClient(client);
    setSessionModalVisible(true);
  };

  const closeSessionScheduler = () => {
    if (sessionSaving) return;
    setSessionModalVisible(false);
    setSelectedSessionClient(null);
  };

  const handleCreateManagedSession = async (
    input: professionalService.CreateManagedClientSessionInput
  ) => {
    try {
      setSessionSaving(true);
      await professionalService.createManagedClientSession(input);
      setSessionModalVisible(false);
      setSelectedSessionClient(null);
      showAppAlert(appAlert, 'Cita creada', 'La cita se ha programado correctamente.');
      await loadClientsRef.current(true);
    } catch (createError: unknown) {
      if (professionalService.isManagedSessionBufferConflictError(createError)) {
        throw createError;
      }

      const message = getErrorMessage(createError, 'No se pudo crear la cita');
      showAppAlert(appAlert, 'No se pudo crear la cita', message);
    } finally {
      setSessionSaving(false);
    }
  };

  const renderClientCard = (client: professionalService.Client) => {
    const consentTone = getConsentTone(client, theme);
    const sessionCount = client.sessionCount ?? 0;
    const nextSessionValue = client.nextSessionDate ? formatDate(client.nextSessionDate, { day: 'numeric', month: 'short' }) : 'Sin cita';

    return (
      <Card
        key={client.id}
        variant="default"
        padding="medium"
        hoverLift
        style={stylesForTheme.clientCard}
      >
        <View style={stylesForTheme.clientHeader}>
          <ClientAvatar
            key={client.user?.avatar}
            client={client}
            theme={theme}
            styles={stylesForTheme}
          />

          <View style={stylesForTheme.clientHeaderInfo}>
            <Text
              style={[stylesForTheme.clientName, { color: theme.textPrimary }]}
              numberOfLines={1}
              accessibilityLabel={client.displayName || client.user?.name || 'Paciente'}
            >
              {client.displayName || client.user?.name || 'Paciente'}
            </Text>
            <View style={stylesForTheme.badgeRow}>
              <Text style={[stylesForTheme.sourceBadgeText, stylesForTheme.sourceLabel, { color: theme.textSecondary }]} numberOfLines={1}>
                {patientOriginLabel(client.heraOrigin?.origin)}
              </Text>
              {client.archivedAt ? (
                <View
                  style={[
                    stylesForTheme.sourceBadge,
                    { backgroundColor: theme.textMuted + '14' },
                  ]}
                >
                  <Text style={[stylesForTheme.sourceBadgeText, { color: theme.textMuted }]} numberOfLines={1}>
                    Archivado
                  </Text>
                </View>
              ) : null}
            </View>
            {client.referenceProfessional && client.formalizedAt ? (
              <Text style={[stylesForTheme.clientActivity, { color: theme.textSecondary }]}>
                Referencia · {client.referenceProfessional} · {new Date(client.formalizedAt).toLocaleDateString('es-ES')} · {client.referralStatus === 'FINISHED' ? 'Finalizada' : 'Activa'}
              </Text>
            ) : null}
            <Text style={[stylesForTheme.clientActivity, { color: theme.textSecondary }]} numberOfLines={1}>
              {client.activity ? activityLabels[client.activity] : ' '}
            </Text>
          </View>
        </View>

        <View style={stylesForTheme.contactDetails}>
          <View style={stylesForTheme.infoRow}>
            <Ionicons name="mail-outline" size={16} color={theme.textMuted} />
            <Text
              style={[stylesForTheme.infoText, { color: theme.textSecondary }]}
              numberOfLines={1}
              accessibilityLabel={client.primaryEmail || 'Sin email registrado'}
            >
              {client.primaryEmail || 'Sin email registrado'}
            </Text>
          </View>
          <View style={stylesForTheme.infoRow}>
            <Ionicons name="call-outline" size={16} color={theme.textMuted} />
            <Text style={[stylesForTheme.infoText, { color: theme.textSecondary }]} numberOfLines={1}>
              {client.primaryPhone || 'Sin teléfono'}
            </Text>
          </View>
        </View>

        <View style={[
          stylesForTheme.consentBadge,
          {
            backgroundColor: consentTone.backgroundColor,
            borderColor: consentTone.borderColor,
          },
        ]}>
          <Ionicons name={consentTone.iconName} size={13} color={consentTone.color} />
          <Text style={[stylesForTheme.consentBadgeText, { color: consentTone.color }]} numberOfLines={1}>
            {getConsentLabel(client)}
          </Text>
        </View>

        <View style={stylesForTheme.quickFactsRow}>
          <View
            style={[
              stylesForTheme.quickFactPill,
              { backgroundColor: theme.bgMuted, borderColor: theme.border },
            ]}
          >
            <Ionicons name="albums-outline" size={13} color={theme.textMuted} />
            <Text style={[stylesForTheme.quickFactText, { color: theme.textSecondary }]} numberOfLines={1}>
              <Text style={[stylesForTheme.quickFactValue, { color: theme.textPrimary }]}>
                {sessionCount}
              </Text>
              {` ${getSessionCountLabel(sessionCount)}`}
            </Text>
          </View>

          <View
            style={[
              stylesForTheme.quickFactPill,
              { backgroundColor: theme.bgMuted, borderColor: theme.border },
            ]}
          >
            <Ionicons name="calendar-outline" size={13} color={theme.textMuted} />
            <Text style={[stylesForTheme.quickFactText, { color: theme.textSecondary }]} numberOfLines={1}>
              {client.nextSessionDate ? 'Próx. ' : ''}
              <Text style={[stylesForTheme.quickFactValue, { color: theme.textPrimary }]}>
                {nextSessionValue}
              </Text>
            </Text>
          </View>
        </View>

        <View style={[stylesForTheme.cardActions, stackCardActions && stylesForTheme.cardActionsStacked]}>
          <View style={[stylesForTheme.cardActionItem, stackCardActions && stylesForTheme.cardActionItemStacked]}>
            <Button
              variant="outline"
              size="small"
              onPress={() => navigation.navigate('ClientProfile', { clientId: client.id })}
              icon={<Ionicons name="person-circle-outline" size={16} color={theme.primary} />}
              fullWidth
            >
              Ver ficha
            </Button>
          </View>
          {!client.archivedAt ? (
            <View style={[stylesForTheme.cardActionItem, stackCardActions && stylesForTheme.cardActionItemStacked]}>
              <Button
                variant="secondary"
                size="small"
                onPress={() => openSessionScheduler(client)}
                icon={<Ionicons name="calendar-outline" size={16} color={theme.secondaryDark} />}
                fullWidth
              >
                Crear cita
              </Button>
            </View>
          ) : null}
        </View>
      </Card>
    );
  };

  const renderPatientTable = () => {
    const columns = [
      ['Paciente', 2],
      ['Procedencia', 1.2],
      ['Profesional de referencia', 1.45],
      ['Consentimiento', 1.05],
      ['Actividad', 1.15],
      ['Sesiones', 0.65],
      ['Próxima cita', 0.95],
    ] as const;
    return (
      <Card variant="outlined" padding="medium" style={stylesForTheme.patientTable}>
        <View
          style={{
            flexDirection: 'row',
            gap: 10,
            padding: 10,
            backgroundColor: theme.bgMuted,
            alignItems: 'center',
            borderRadius: 8,
          }}
        >
          {columns.map(([label, flex]) => (
            <Text
              key={label}
              style={{ flex, color: theme.textSecondary, fontSize: 12, fontFamily: theme.fontSansSemiBold }}
            >
              {label}
            </Text>
          ))}
          <Text
            style={{
              width: 96,
              color: theme.textSecondary,
              fontSize: 12,
              fontFamily: theme.fontSansSemiBold,
            }}
          >
            Acciones
          </Text>
        </View>
        {filteredClients.map((client) => {
          const values = [
            client.displayName || client.user?.name || 'Paciente',
            patientOriginLabel(client.heraOrigin?.origin),
            client.referenceProfessional || '—',
            client.treatmentConsentStatus === 'GRANTED'
              ? 'Firmado'
              : client.treatmentConsentStatus === 'REVOKED'
                ? 'Retirado'
                : 'Pendiente',
            client.archivedAt ? 'Archivado' : client.activity ? activityLabels[client.activity] : '—',
            String(client.sessionCount ?? 0),
            client.nextSessionDate ? formatDate(client.nextSessionDate) : 'Sin cita',
          ];
          return (
            <View
              key={client.id}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 10,
                padding: 10,
                borderBottomWidth: 1,
                borderColor: theme.borderLight,
              }}
            >
              {columns.map(([label, flex], index) => (
                <View key={label} style={{ flex, minWidth: 0, gap: 3 }}>
                  <Text
                    style={{
                      alignSelf: 'flex-start',
                      fontFamily: index === 0 ? theme.fontSansSemiBold : theme.fontSans,
                      color: index === 3 ? getConsentTone(client, theme).color : theme.textPrimary,
                      fontSize: 13,
                    }}
                  >
                    {values[index]}
                  </Text>
                  {index === 2 && client.referenceProfessional && client.formalizedAt && (
                    <Text style={{ color: theme.textSecondary, fontSize: 12 }}>
                      {formatDate(client.formalizedAt)} ·{' '}
                      {client.referralStatus === 'FINISHED' ? 'Finalizada' : 'Activa'}
                    </Text>
                  )}
                </View>
              ))}
              <View style={{ width: 96, gap: 4 }}>
                <Button
                  size="small"
                  variant="outline"
                  onPress={() => navigation.navigate('ClientProfile', { clientId: client.id })}
                >
                  Ver ficha
                </Button>
                {!client.archivedAt && (
                  <Button size="small" variant="ghost" onPress={() => openSessionScheduler(client)}>
                    Crear cita
                  </Button>
                )}
              </View>
            </View>
          );
        })}
      </Card>
    );
  };

  const renderClientGrid = () => {
    const rows = [];

    for (let i = 0; i < filteredClients.length; i += gridColumns) {
      const rowItems = filteredClients.slice(i, i + gridColumns);
      rows.push(
        <View key={`row-${i}`} style={stylesForTheme.gridRow}>
          {rowItems.map((client) => (
            <View key={client.id} style={stylesForTheme.gridItem}>
              {renderClientCard(client)}
            </View>
          ))}
          {Array.from({ length: gridColumns - rowItems.length }, (_, index) => (
            <View key={`empty-${index}`} style={stylesForTheme.gridItem} />
          ))}
        </View>
      );
    }

    return rows;
  };

  return (
    <>
      <ScrollView
        style={[stylesForTheme.screen, { backgroundColor: theme.bg }]}
        contentContainerStyle={[
          stylesForTheme.content,
          width < 720 ? stylesForTheme.contentCompact : null,
        ]}
        showsVerticalScrollIndicator={false}
      >
        <TourTarget
          id="professional.clients.filters"
          fill
          style={[stylesForTheme.fullWidthTourTarget, stylesForTheme.filtersTourTarget]}
        >
          <Card variant="default" padding="medium" style={stylesForTheme.toolbarCard}>
          <View style={stylesForTheme.toolbarHeading}>
            <Text accessibilityRole="header" style={stylesForTheme.screenTitle}>Mis pacientes</Text>
            <ViewToggle viewMode={viewMode} onViewModeChange={setViewMode} />
          </View>
          {isDesktop ? <WorkflowTabs options={FILTERS} value={sourceFilter} onSelect={setSourceFilter} /> : null}
          <View style={stylesForTheme.filtersBar}>
          <View style={[stylesForTheme.searchRow, isDesktop && stylesForTheme.searchRowDesktop]}>
            <View style={[stylesForTheme.searchField, { borderColor: theme.border, backgroundColor: theme.bgMuted }]}>
              <Ionicons name="search-outline" size={18} color={theme.textMuted} />
              <TextInput
                value={searchQuery}
                onChangeText={setSearchQuery}
                placeholder="Buscar por nombre, email o teléfono"
                placeholderTextColor={theme.textMuted}
                style={[stylesForTheme.searchInput, { color: theme.textPrimary }]}
              />
            </View>
            <CommissionInfoLink compact />
          </View>

            <View style={[stylesForTheme.filterDropdown, isDesktop && stylesForTheme.filterDropdownDesktop]}>
              <Text style={[stylesForTheme.contextLabel, { color: theme.textSecondary }]}>Actividad</Text>
              <SimpleDropdown options={[{label:'Todas',value:'ALL'}, {label:'Activos · últimos 60 días',value:'ACTIVE'}, {label:'Inactivos',value:'INACTIVE'}, {label:'Sin primera sesión',value:'NO_SESSIONS'}]} value={activityFilter} onSelect={setActivityFilter} maxHeight={220} />
            </View>
            <View style={[stylesForTheme.filterDropdown, isDesktop && stylesForTheme.filterDropdownDesktop]}>
              <Text style={[stylesForTheme.contextLabel, { color: theme.textSecondary }]}>Consentimiento</Text>
              <SimpleDropdown accessibilityLabel="Filtrar por consentimiento" options={[{value:'ALL',label:'Todos'},{value:'GRANTED',label:'Firmado'},{value:'PENDING',label:'Pendiente'},{value:'REVOKED',label:'Retirado'}]} value={consentFilter} onSelect={setConsentFilter} presentation="portal" />
            </View>
            {!isDesktop && <View style={stylesForTheme.filterDropdown}>
              <Text style={[stylesForTheme.contextLabel, { color: theme.textSecondary }]}>Origen</Text>
              <SimpleDropdown
                accessibilityLabel="Filtrar por procedencia"
                options={FILTERS}
                value={sourceFilter}
                onSelect={setSourceFilter}
                placeholder="Origen"
                maxHeight={180}
              />
            </View>}
            <View style={[stylesForTheme.filterDropdown, isDesktop && stylesForTheme.filterDropdownDesktop]}>
              <Text style={[stylesForTheme.contextLabel, { color: theme.textSecondary }]}>Archivo</Text>
              <SimpleDropdown
                options={LIFECYCLE_FILTERS}
                value={lifecycleFilter}
                onSelect={setLifecycleFilter}
                placeholder="Archivo"
                maxHeight={180}
              />
            </View>
          </View>
          </Card>
        </TourTarget>

        {error || retryAt ? (
          <Card variant="outlined" padding="large" style={stylesForTheme.errorCard}>
            <View style={stylesForTheme.errorRow}>
              <Ionicons name="alert-circle-outline" size={20} color={theme.warning} />
              <Text style={[stylesForTheme.errorText, { color: theme.textSecondary }]}>
                {retryAt ? rateLimitMessage(retryAt) : error}
              </Text>
            </View>
          </Card>
        ) : null}

        <TourTarget
          id="professional.clients.grid"
          fill
          style={[stylesForTheme.fullWidthTourTarget, stylesForTheme.gridTourTarget]}
        >
          {loading && filteredClients.length === 0 ? (
            <View style={stylesForTheme.loadingState}>
              <ActivityIndicator size="large" color={theme.primary} />
              <Text style={[stylesForTheme.loadingText, { color: theme.textSecondary }]}>
                Cargando pacientes...
              </Text>
            </View>
          ) : error && (!hasCurrentClientsData || clients.length === 0) ? (
            <Card variant="outlined" padding="large">
              <Text style={{ color: theme.textPrimary }}>No pudimos cargar los pacientes</Text>
              <Button disabled={retryAt > 0} onPress={() => { void loadClients(); void loadClinicalAccessStatus(); }}>Reintentar</Button>
            </Card>
          ) : filteredClients.length === 0 ? (
            <Card variant="outlined" padding="large" style={stylesForTheme.emptyCard}>
                <Ionicons name="people-outline" size={28} color={theme.textMuted} />
              <Text style={[stylesForTheme.emptyTitle, { color: theme.textPrimary }]}>
                No hay pacientes para este filtro
              </Text>
              <Text style={[stylesForTheme.emptyText, { color: theme.textSecondary }]}>
                {lifecycleFilter === 'ARCHIVED'
                  ? 'Todavía no tienes pacientes archivados con este filtro.'
                  : 'Puedes añadir un paciente o cambiar los filtros para ver tu base completa.'}
              </Text>
            </Card>
          ) : (
            <View>
              {loading && <ActivityIndicator accessibilityLabel="Actualizando fichas" color={theme.primary} />}
              <View
                testID="patient-directory-results"
                style={stylesForTheme.clientsGrid}
                onLayout={({ nativeEvent }) => setGridWidth(nativeEvent.layout.width)}
              >
                {viewMode === 'grid' ? renderClientGrid() : (
                  <ScrollView horizontal contentContainerStyle={stylesForTheme.tableScrollContent}>
                    {renderPatientTable()}
                  </ScrollView>
                )}
              </View>
              {error && <Button variant="ghost" onPress={() => { void loadClients(); }}>Reintentar</Button>}
              {nextPage && <Button loading={loadingMore} onPress={() => { void loadMore(); }}>Cargar más fichas</Button>}
            </View>
          )}
        </TourTarget>
      </ScrollView>

      <Modal
        visible={modalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setModalVisible(false)}
      >
        <View style={stylesForTheme.modalBackdrop}>
          <Card
            variant="default"
            padding="none"
            style={isMobile ? [stylesForTheme.modalCard, stylesForTheme.modalCardMobile] : stylesForTheme.modalCard}
          >
            <ScrollView
              contentContainerStyle={stylesForTheme.modalScrollContent}
              showsVerticalScrollIndicator={false}
            >
              <View style={stylesForTheme.modalHeader}>
                <View style={stylesForTheme.modalHeaderCopy}>
                  <Text style={[stylesForTheme.modalTitle, { color: theme.textPrimary }]}>Nuevo paciente</Text>
                  <Text style={[stylesForTheme.modalSubtitle, { color: theme.textSecondary }]}>
                    Crea la ficha y decide si registras el consentimiento informado firmado ahora o la dejas pendiente para completarla más adelante.
                  </Text>
                </View>
                <AnimatedPressable
                  onPress={() => setModalVisible(false)}
                  hoverLift={false}
                  pressScale={0.96}
                  style={[stylesForTheme.closeButton, { backgroundColor: theme.bgMuted }]}
                >
                  <Ionicons name="close" size={18} color={theme.textSecondary} />
                </AnimatedPressable>
              </View>

              <View style={[stylesForTheme.formGrid, isMobile ? stylesForTheme.formGridMobile : null]}>
                <View style={stylesForTheme.field}>
                  <Text style={[stylesForTheme.fieldLabel, { color: theme.textSecondary }]}>Nombre (obligatorio)</Text>
                  <TextInput
                    accessibilityLabel="Nombre (obligatorio)"
                    value={form.firstName}
                    onChangeText={(value) => updateFormField('firstName', value)}
                    style={[stylesForTheme.input, { color: theme.textPrimary, borderColor: formErrors.firstName ? theme.error : theme.border }]}
                    placeholder="Nombre"
                    placeholderTextColor={theme.textMuted}
                  />
                  {formErrors.firstName ? (
                    <Text style={[stylesForTheme.fieldError, { color: theme.error }]}>{formErrors.firstName}</Text>
                  ) : null}
                </View>

                <View style={stylesForTheme.field}>
                  <Text style={[stylesForTheme.fieldLabel, { color: theme.textSecondary }]}>Apellidos (obligatorios)</Text>
                  <TextInput
                    accessibilityLabel="Apellidos (obligatorios)"
                    value={form.lastName}
                    onChangeText={(value) => updateFormField('lastName', value)}
                    style={[stylesForTheme.input, { color: theme.textPrimary, borderColor: formErrors.lastName ? theme.error : theme.border }]}
                    placeholder="Apellidos"
                    placeholderTextColor={theme.textMuted}
                  />
                  {formErrors.lastName ? (
                    <Text style={[stylesForTheme.fieldError, { color: theme.error }]}>{formErrors.lastName}</Text>
                  ) : null}
                </View>

                <View style={stylesForTheme.field}>
                  <Text style={[stylesForTheme.fieldLabel, { color: theme.textSecondary }]}>Correo electrónico (obligatorio)</Text>
                  <TextInput
                    accessibilityLabel="Correo electrónico (obligatorio)"
                    value={form.email}
                    onChangeText={(value) => updateFormField('email', value)}
                    style={[stylesForTheme.input, { color: theme.textPrimary, borderColor: formErrors.email ? theme.error : theme.border }]}
                    placeholder="nombre@ejemplo.com"
                    autoCapitalize="none"
                    keyboardType="email-address"
                    placeholderTextColor={theme.textMuted}
                  />
                  {formErrors.email ? (
                    <Text style={[stylesForTheme.fieldError, { color: theme.error }]}>{formErrors.email}</Text>
                  ) : null}
                </View>

                <View style={stylesForTheme.field}>
                  <Text style={[stylesForTheme.fieldLabel, { color: theme.textSecondary }]}>Teléfono (opcional)</Text>
                  <TextInput
                    accessibilityLabel="Teléfono (opcional)"
                    value={form.phone}
                    onChangeText={(value) => updateFormField('phone', value)}
                    style={[stylesForTheme.input, { color: theme.textPrimary, borderColor: formErrors.phone ? theme.error : theme.border }]}
                    placeholder="Teléfono"
                    keyboardType="phone-pad"
                    placeholderTextColor={theme.textMuted}
                  />
                  {formErrors.phone ? (
                    <Text style={[stylesForTheme.fieldError, { color: theme.error }]}>
                      {formErrors.phone}
                    </Text>
                  ) : null}
                </View>

                <View style={[stylesForTheme.field, { flexBasis: '100%' }]}>
                  <Text style={[stylesForTheme.fieldLabel, { color: theme.textSecondary }]}>
                    Datos fiscales para factura completa
                  </Text>
                  <Text style={[stylesForTheme.fieldHint, { color: theme.textMuted }]}>
                    Opcional. Puedes dejarlo preparado ahora o completarlo más adelante desde la ficha del paciente.
                  </Text>
                </View>

                <View style={stylesForTheme.field}>
                  <Text style={[stylesForTheme.fieldLabel, { color: theme.textSecondary }]}>Nombre fiscal</Text>
                  <TextInput
                    value={form.billingFullName}
                    onChangeText={(value) => updateFormField('billingFullName', value)}
                    style={[stylesForTheme.input, { color: theme.textPrimary, borderColor: theme.border }]}
                    placeholder="Nombre y apellidos"
                    placeholderTextColor={theme.textMuted}
                  />
                </View>

                <View style={stylesForTheme.field}>
                  <Text style={[stylesForTheme.fieldLabel, { color: theme.textSecondary }]}>NIF/NIE</Text>
                  <TextInput
                    value={form.billingTaxId}
                    onChangeText={(value) => updateFormField('billingTaxId', value)}
                    style={[stylesForTheme.input, { color: theme.textPrimary, borderColor: theme.border }]}
                    placeholder="12345678A"
                    autoCapitalize="characters"
                    placeholderTextColor={theme.textMuted}
                  />
                </View>

                <View style={[stylesForTheme.field, { flexBasis: '100%' }]}>
                  <Text style={[stylesForTheme.fieldLabel, { color: theme.textSecondary }]}>Dirección fiscal</Text>
                  <TextInput
                    value={form.billingAddress}
                    onChangeText={(value) => updateFormField('billingAddress', value)}
                    style={[stylesForTheme.input, { color: theme.textPrimary, borderColor: theme.border }]}
                    placeholder="Calle, número, piso..."
                    placeholderTextColor={theme.textMuted}
                  />
                </View>

                <View style={stylesForTheme.field}>
                  <Text style={[stylesForTheme.fieldLabel, { color: theme.textSecondary }]}>Código postal</Text>
                  <TextInput
                    value={form.billingPostalCode}
                    onChangeText={(value) => updateFormField('billingPostalCode', value)}
                    style={[stylesForTheme.input, { color: theme.textPrimary, borderColor: theme.border }]}
                    placeholder="28001"
                    placeholderTextColor={theme.textMuted}
                  />
                </View>

                <View style={stylesForTheme.field}>
                  <Text style={[stylesForTheme.fieldLabel, { color: theme.textSecondary }]}>Ciudad</Text>
                  <TextInput
                    value={form.billingCity}
                    onChangeText={(value) => updateFormField('billingCity', value)}
                    style={[stylesForTheme.input, { color: theme.textPrimary, borderColor: theme.border }]}
                    placeholder="Madrid"
                    placeholderTextColor={theme.textMuted}
                  />
                </View>

                <View style={stylesForTheme.field}>
                  <Text style={[stylesForTheme.fieldLabel, { color: theme.textSecondary }]}>País</Text>
                  <TextInput
                    value={form.billingCountry}
                    onChangeText={(value) => updateFormField('billingCountry', value)}
                    style={[stylesForTheme.input, { color: theme.textPrimary, borderColor: theme.border }]}
                    placeholder="Spain"
                    placeholderTextColor={theme.textMuted}
                  />
                </View>
              </View>

              <View style={stylesForTheme.consentSection}>
                <View style={stylesForTheme.consentSectionHeader}>
                  <Text style={[stylesForTheme.consentPanelTitle, { color: theme.textPrimary }]}>
                    Consentimiento informado
                  </Text>
                  <Text style={[stylesForTheme.consentPanelText, { color: theme.textSecondary }]}>
                    Si adjuntas el documento firmado ahora, quedará guardado como evidencia clínica y el consentimiento constará como firmado.
                  </Text>
                </View>

                <View style={[stylesForTheme.consentOptions, isMobile ? stylesForTheme.consentOptionsMobile : null]}>
                  <AnimatedPressable
                    onPress={() => updateConsentCaptureMode('UPLOAD_NOW')}
                    hoverLift={false}
                    pressScale={0.99}
                    disabled={!canAttachInitialConsent || saving}
                    style={[
                      stylesForTheme.consentOption,
                      {
                        backgroundColor:
                          form.consentCaptureMode === 'UPLOAD_NOW'
                            ? theme.status.confirmed.bg
                            : theme.bgMuted,
                        borderColor:
                          form.consentCaptureMode === 'UPLOAD_NOW'
                            ? theme.status.confirmed.border
                            : theme.border,
                      },
                      !canAttachInitialConsent ? stylesForTheme.consentOptionDisabled : null,
                    ]}
                  >
                    <View style={[
                      stylesForTheme.consentOptionIcon,
                      { backgroundColor: theme.bgCard, borderColor: theme.status.confirmed.border },
                    ]}>
                      <Ionicons name="document-attach-outline" size={19} color={theme.status.confirmed.text} />
                    </View>
                    <View style={stylesForTheme.consentOptionCopy}>
                      <Text style={[stylesForTheme.consentOptionTitle, { color: theme.textPrimary }]}>
                        Adjuntar firmado ahora
                      </Text>
                      <Text style={[stylesForTheme.consentOptionText, { color: theme.textSecondary }]}>
                        Sube PDF o imagen y valida con PIN clínico.
                      </Text>
                    </View>
                    {form.consentCaptureMode === 'UPLOAD_NOW' ? (
                      <Ionicons name="checkmark-circle" size={20} color={theme.status.confirmed.text} />
                    ) : null}
                  </AnimatedPressable>

                  <AnimatedPressable
                    onPress={() => updateConsentCaptureMode('UPLOAD_LATER')}
                    hoverLift={false}
                    pressScale={0.99}
                    disabled={saving}
                    style={[
                      stylesForTheme.consentOption,
                      {
                        backgroundColor:
                          form.consentCaptureMode === 'UPLOAD_LATER'
                            ? theme.status.pending.bg
                            : theme.bgMuted,
                        borderColor:
                          form.consentCaptureMode === 'UPLOAD_LATER'
                            ? theme.status.pending.border
                            : theme.border,
                      },
                    ]}
                  >
                    <View style={[
                      stylesForTheme.consentOptionIcon,
                      { backgroundColor: theme.bgCard, borderColor: theme.status.pending.border },
                    ]}>
                      <Ionicons name="time-outline" size={19} color={theme.status.pending.text} />
                    </View>
                    <View style={stylesForTheme.consentOptionCopy}>
                      <Text style={[stylesForTheme.consentOptionTitle, { color: theme.textPrimary }]}>
                        Añadir después
                      </Text>
                      <Text style={[stylesForTheme.consentOptionText, { color: theme.textSecondary }]}>
                        La ficha se crea con el consentimiento pendiente.
                      </Text>
                    </View>
                    {form.consentCaptureMode === 'UPLOAD_LATER' ? (
                      <Ionicons name="checkmark-circle" size={20} color={theme.status.pending.text} />
                    ) : null}
                  </AnimatedPressable>
                </View>

                {!canAttachInitialConsent ? (
                  <Text style={[stylesForTheme.fieldHint, { color: theme.textMuted }]}>
                    Para adjuntar el consentimiento en el alta, configura primero tu PIN clínico desde el área clínica.
                  </Text>
                ) : null}

                {formErrors.consentCaptureMode ? (
                  <Text style={[stylesForTheme.fieldError, { color: theme.error }]}>{formErrors.consentCaptureMode}</Text>
                ) : null}

                {form.consentCaptureMode === 'UPLOAD_NOW' ? (
                  <View style={[
                    stylesForTheme.initialConsentBox,
                    { backgroundColor: theme.bgMuted, borderColor: theme.status.confirmed.border },
                  ]}>
                    <View style={stylesForTheme.initialConsentHeader}>
                      <Ionicons name="shield-checkmark-outline" size={18} color={theme.status.confirmed.text} />
                      <Text style={[stylesForTheme.initialConsentTitle, { color: theme.textPrimary }]}>
                        Documento firmado
                      </Text>
                    </View>

                    {form.consentDocument ? (
                      <View style={[
                        stylesForTheme.selectedDocumentRow,
                        { backgroundColor: theme.bgCard, borderColor: theme.border },
                      ]}>
                        <View style={[
                          stylesForTheme.selectedDocumentIcon,
                          { backgroundColor: theme.primaryAlpha12 },
                        ]}>
                          <Ionicons name="document-text-outline" size={18} color={theme.primary} />
                        </View>
                        <View style={stylesForTheme.selectedDocumentCopy}>
                          <Text style={[stylesForTheme.selectedDocumentName, { color: theme.textPrimary }]} numberOfLines={1}>
                            {getConsentDocumentName(form.consentDocument)}
                          </Text>
                          <Text style={[stylesForTheme.selectedDocumentMeta, { color: theme.textSecondary }]}>
                            Se guardará en el área clínica protegida.
                          </Text>
                        </View>
                        <Button
                          variant="ghost"
                          size="small"
                          onPress={handleRemoveInitialConsentDocument}
                          disabled={saving}
                        >
                          Quitar
                        </Button>
                      </View>
                    ) : (
                      <Button
                        variant="outline"
                        size="medium"
                        onPress={() => { void handlePickInitialConsentDocument(); }}
                        disabled={saving}
                        icon={<Ionicons name="cloud-upload-outline" size={18} color={theme.primary} />}
                      >
                        Adjuntar documento
                      </Button>
                    )}

                    {formErrors.consentDocument ? (
                      <Text style={[stylesForTheme.fieldError, { color: theme.error }]}>{formErrors.consentDocument}</Text>
                    ) : null}

                    {initialConsentPinRequired ? (
                      <View style={stylesForTheme.pinField}>
                        <Text style={[stylesForTheme.fieldLabel, { color: theme.textSecondary }]}>PIN clínico</Text>
                        <TextInput
                          value={form.clinicalPin}
                          onChangeText={(value) => updateFormField('clinicalPin', value)}
                          style={[stylesForTheme.input, { color: theme.textPrimary, borderColor: formErrors.clinicalPin ? theme.error : theme.border }]}
                          placeholder="6 dígitos"
                          placeholderTextColor={theme.textMuted}
                          keyboardType="number-pad"
                          secureTextEntry
                          maxLength={6}
                        />
                        {formErrors.clinicalPin ? (
                          <Text style={[stylesForTheme.fieldError, { color: theme.error }]}>{formErrors.clinicalPin}</Text>
                        ) : null}
                      </View>
                    ) : (
                      <View style={[
                        stylesForTheme.clinicalAccessNotice,
                        { backgroundColor: theme.status.confirmed.bg, borderColor: theme.status.confirmed.border },
                      ]}>
                        <Ionicons name="lock-open-outline" size={17} color={theme.status.confirmed.text} />
                        <Text style={[stylesForTheme.clinicalAccessNoticeText, { color: theme.status.confirmed.text }]}>
                          Área clínica desbloqueada para este registro.
                        </Text>
                      </View>
                    )}
                  </View>
                ) : (
                  <View style={[
                    stylesForTheme.clinicalAccessNotice,
                    { backgroundColor: theme.status.pending.bg, borderColor: theme.status.pending.border },
                  ]}>
                    <Ionicons name="time-outline" size={17} color={theme.status.pending.text} />
                    <Text style={[stylesForTheme.clinicalAccessNoticeText, { color: theme.status.pending.text }]}>
                      El consentimiento aparecerá como pendiente hasta adjuntar el documento firmado.
                    </Text>
                  </View>
                )}
              </View>

              <View style={[stylesForTheme.modalActions, isMobile ? stylesForTheme.modalActionsMobile : null]}>
                {!!error && <View style={{ gap: 10, flex: 1 }}><Text accessibilityRole="alert" style={{ color: theme.error }}>{error}</Text><SubscriptionActionLink message={error} onLeave={() => setModalVisible(false)} /></View>}
                <Button variant="ghost" size="medium" onPress={() => setModalVisible(false)} fullWidth={isMobile}>
                  Cancelar
                </Button>
                <Button variant="primary" size="medium" onPress={handleCreateManagedClient} loading={saving} fullWidth={isMobile}>
                  Crear paciente
                </Button>
              </View>
            </ScrollView>
          </Card>
        </View>
      </Modal>

      <ManagedSessionSchedulerModal
        visible={sessionModalVisible}
        clients={selectedSessionClient ? [selectedSessionClient] : []}
        initialClientId={selectedSessionClient?.id}
        saving={sessionSaving}
        onClose={closeSessionScheduler}
        onSubmit={handleCreateManagedSession}
      />
    </>
  );
}

const styles = StyleSheet.create({
  metricCard: {
    flex: 1,
    minWidth: 170,
  },
  metricIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  metricLabel: {
    ...textStyles.caption,
    marginBottom: 6,
  },
  metricValue: {
    ...textStyles.h3,
    fontWeight: '700',
  },
});

const createStyles = (theme: Theme, isDark: boolean) =>
  StyleSheet.create({
    screen: {
      flex: 1,
    },
    content: {
      padding: spacing.lg,
      paddingTop: spacing.md,
      gap: spacing.lg,
      paddingBottom: spacing.xxl,
      maxWidth: 1320,
      width: '100%',
      alignSelf: 'center',
    },
    contentCompact: {
      paddingHorizontal: spacing.md,
      paddingTop: spacing.md,
    },
    toolbarCard: {
      gap: spacing.md,
      overflow: 'visible',
      position: 'relative',
      zIndex: 40,
    },
    toolbarHeading: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
    },
    screenTitle: {
      flexShrink: 1,
      fontFamily: theme.fontHeading,
      color: theme.textPrimary,
      fontSize: 26,
    },
    contextLabel: {
      ...textStyles.caption,
      fontFamily: theme.fontSansBold,
      fontWeight: '700',
      textTransform: 'uppercase',
    },
    fullWidthTourTarget: {
      width: '100%',
    },
    filtersTourTarget: {
      position: 'relative',
      zIndex: 40,
    },
    gridTourTarget: {
      position: 'relative',
      zIndex: 1,
    },
    searchRowDesktop: {
      flexGrow: 1, flexBasis: 290, minWidth: 240, alignSelf: 'flex-end',
    },
    searchRow: {
      width:'100%', minWidth: 0,
      flexDirection: 'row',
      gap: spacing.md,
      flexWrap: 'wrap',
    },
    searchField: {
      minHeight: 52,
      borderRadius: borderRadius.lg,
      borderWidth: 1,
      paddingHorizontal: spacing.md,
      alignItems: 'center',
      flexDirection: 'row',
      gap: spacing.sm,
      flex: 1,
      minWidth: 0,
    },
    searchInput: {
      flex: 1,
      ...textStyles.body,
      fontFamily: theme.fontSans,
      minHeight: 44,
    },
    filtersBar: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: spacing.md,
      alignItems: 'flex-start',
      position: 'relative',
      zIndex: 50,
    },
    filterDropdown: {
      width: '100%',
      maxWidth: 260,
      minWidth: 220,
      gap: 6,
      position: 'relative',
      zIndex: 60,
    },
    filterDropdownDesktop: {
      width: 165,
      minWidth: 0,
    },
    errorCard: {
      borderColor: theme.warning + '35',
      backgroundColor: isDark ? theme.bgMuted : theme.warningBg,
    },
    errorRow: {
      flexDirection: 'row',
      gap: spacing.sm,
      alignItems: 'center',
    },
    errorText: {
      ...textStyles.body,
      fontFamily: theme.fontSans,
      flex: 1,
    },
    loadingState: {
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.md,
      paddingVertical: spacing.xxl,
    },
    loadingText: {
      ...textStyles.body,
      fontFamily: theme.fontSans,
    },
    emptyCard: {
      alignItems: 'center',
      gap: spacing.sm,
      paddingVertical: spacing.xxl,
    },
    emptyTitle: {
      ...textStyles.h4,
      fontWeight: '700',
      fontFamily: theme.fontHeading,
    },
    emptyText: {
      ...textStyles.body,
      fontFamily: theme.fontSans,
      maxWidth: 520,
      textAlign: 'center',
    },
    clientsGrid: {
      gap: spacing.md,
    },
    tableScrollContent: {
      flexGrow: 1,
    },
    patientTable: {
      flexGrow: 1,
      minWidth: 940,
    },
    gridRow: {
      flexDirection: 'row',
      gap: spacing.md,
      alignItems: 'stretch',
    },
    gridItem: {
      flex: 1,
      minWidth: 0,
      alignSelf: 'stretch',
    },
    clientCard: {
      gap: spacing.sm + 2,
      minWidth: 0,
      minHeight: 288,
      flex: 1,
    },
    clientHeader: {
      flexDirection: 'row',
      gap: spacing.sm + 2,
      alignItems: 'flex-start',
    },
    avatar: {
      width: 48,
      height: 48,
      flexShrink: 0,
      borderRadius: 16,
      alignItems: 'center',
      justifyContent: 'center',
      overflow: 'hidden',
    },
    avatarImage: {
      position: 'absolute',
      top: 0,
      left: 0,
      width: '100%',
      height: '100%',
      borderRadius: 16,
    },
    avatarText: {
      ...textStyles.body,
      fontWeight: '700',
      fontFamily: theme.fontSansBold,
    },
    clientHeaderInfo: {
      flex: 1,
      minWidth: 0,
      gap: 2,
      minHeight: 68,
    },
    badgeRow: {
      flexDirection: 'row',
      gap: 6,
      alignItems: 'center',
    },
    sourceBadge: {
      flexShrink: 0,
      paddingHorizontal: 6,
      borderRadius: 999,
    },
    sourceLabel: {
      flexShrink: 1,
      minWidth: 0,
    },
    sourceBadgeText: {
      ...textStyles.caption,
      fontWeight: '700',
      fontFamily: theme.fontSansBold,
    },
    consentBadge: {
      alignSelf: 'flex-start',
      maxWidth: '100%',
      paddingHorizontal: 9,
      paddingVertical: 5,
      borderRadius: 999,
      borderWidth: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },
    consentBadgeText: {
      flexShrink: 1,
      ...textStyles.caption,
      fontWeight: '700',
      fontFamily: theme.fontSansBold,
    },
    clientName: {
      ...textStyles.h4,
      fontWeight: '700',
      fontFamily: theme.fontHeading,
    },
    clientActivity: {
      ...textStyles.caption,
      fontFamily: theme.fontSans,
    },
    contactDetails: {
      gap: spacing.xs,
    },
    quickFactsRow: {
      flexDirection: 'row',
      gap: 6,
      marginTop: 2,
    },
    quickFactPill: {
      flexShrink: 1,
      minWidth: 0,
      minHeight: 28,
      borderRadius: 999,
      borderWidth: 1,
      paddingHorizontal: 8,
      paddingVertical: 5,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      maxWidth: '100%',
    },
    quickFactText: {
      ...textStyles.caption,
      fontFamily: theme.fontSans,
      flexShrink: 1,
    },
    quickFactValue: {
      fontWeight: '700',
      fontFamily: theme.fontSansBold,
    },
    infoRow: {
      flexDirection: 'row',
      gap: spacing.sm,
      alignItems: 'center',
    },
    infoText: {
      ...textStyles.bodySmall,
      fontFamily: theme.fontSans,
      flex: 1,
      minWidth: 0,
    },
    cardActions: {
      flexDirection: 'row',
      gap: spacing.sm,
      marginTop: 'auto',
      paddingTop: spacing.xs,
      minHeight: 40,
    },
    cardActionsStacked: {
      flexDirection: 'column',
      minHeight: 84,
    },
    cardActionItem: {
      flexGrow: 1,
      flexShrink: 1,
      flexBasis: 0,
      minWidth: 0,
    },
    cardActionItemStacked: {
      flexGrow: 0,
      flexShrink: 0,
      flexBasis: 'auto',
    },
    modalBackdrop: {
      flex: 1,
      backgroundColor: 'rgba(15, 23, 42, 0.42)',
      alignItems: 'center',
      justifyContent: 'center',
      padding: spacing.lg,
    },
    modalCard: {
      width: '100%',
      maxWidth: 760,
      maxHeight: '92%',
    },
    modalCardMobile: {
      alignSelf: 'stretch',
      marginTop: 'auto',
      borderBottomLeftRadius: 0,
      borderBottomRightRadius: 0,
      maxWidth: '100%',
      maxHeight: '88%',
    },
    modalScrollContent: {
      padding: spacing.lg,
      gap: spacing.lg,
    },
    modalHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      gap: spacing.md,
      alignItems: 'flex-start',
    },
    modalHeaderCopy: {
      flex: 1,
      minWidth: 0,
    },
    modalTitle: {
      ...textStyles.h3,
      fontWeight: '700',
      fontFamily: theme.fontHeading,
      marginBottom: 6,
    },
    modalSubtitle: {
      ...textStyles.bodySmall,
      fontFamily: theme.fontSans,
      lineHeight: 22,
      maxWidth: 560,
    },
    closeButton: {
      width: 36,
      height: 36,
      borderRadius: 18,
      alignItems: 'center',
      justifyContent: 'center',
    },
    formGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: spacing.md,
    },
    formGridMobile: {
      flexDirection: 'column',
    },
    field: {
      minWidth: 220,
      flex: 1,
      gap: 8,
    },
    fieldLabel: {
      ...textStyles.caption,
      fontWeight: '700',
      fontFamily: theme.fontSansBold,
    },
    fieldHint: {
      ...textStyles.bodySmall,
      fontFamily: theme.fontSans,
      lineHeight: 20,
    },
    input: {
      minHeight: 50,
      borderRadius: borderRadius.lg,
      borderWidth: 1,
      paddingHorizontal: spacing.md,
      backgroundColor: theme.bgMuted,
      ...textStyles.body,
      fontFamily: theme.fontSans,
    },
    fieldError: {
      ...textStyles.caption,
      fontWeight: '600',
      fontFamily: theme.fontSansSemiBold,
    },
    consentSection: {
      gap: spacing.md,
    },
    consentSectionHeader: {
      gap: 6,
    },
    consentPanelTitle: {
      ...textStyles.body,
      fontWeight: '700',
      fontFamily: theme.fontSansBold,
    },
    consentPanelText: {
      ...textStyles.bodySmall,
      fontFamily: theme.fontSans,
      lineHeight: 22,
    },
    consentOptions: {
      flexDirection: 'row',
      gap: spacing.sm,
      alignItems: 'stretch',
    },
    consentOptionsMobile: {
      flexDirection: 'column',
    },
    consentOption: {
      flex: 1,
      minWidth: 0,
      minHeight: 104,
      borderRadius: borderRadius.lg,
      borderWidth: 1,
      padding: spacing.md,
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: spacing.sm,
    },
    consentOptionDisabled: {
      opacity: 0.52,
    },
    consentOptionIcon: {
      width: 38,
      height: 38,
      borderRadius: 12,
      borderWidth: 1,
      alignItems: 'center',
      justifyContent: 'center',
    },
    consentOptionCopy: {
      flex: 1,
      minWidth: 0,
      gap: 4,
    },
    consentOptionTitle: {
      ...textStyles.bodySmall,
      fontWeight: '700',
      fontFamily: theme.fontSansBold,
    },
    consentOptionText: {
      ...textStyles.caption,
      fontFamily: theme.fontSans,
      lineHeight: 18,
    },
    initialConsentBox: {
      borderRadius: borderRadius.lg,
      borderWidth: 1,
      padding: spacing.md,
      gap: spacing.sm,
    },
    initialConsentHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
    },
    initialConsentTitle: {
      ...textStyles.bodySmall,
      fontWeight: '700',
      fontFamily: theme.fontSansBold,
    },
    selectedDocumentRow: {
      minHeight: 62,
      borderRadius: borderRadius.md,
      borderWidth: 1,
      padding: spacing.sm,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
    },
    selectedDocumentIcon: {
      width: 38,
      height: 38,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
    },
    selectedDocumentCopy: {
      flex: 1,
      minWidth: 0,
      gap: 2,
    },
    selectedDocumentName: {
      ...textStyles.bodySmall,
      fontWeight: '700',
      fontFamily: theme.fontSansBold,
    },
    selectedDocumentMeta: {
      ...textStyles.caption,
      fontFamily: theme.fontSans,
    },
    pinField: {
      gap: 8,
      maxWidth: 260,
    },
    clinicalAccessNotice: {
      minHeight: 42,
      borderRadius: borderRadius.md,
      borderWidth: 1,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
    },
    clinicalAccessNoticeText: {
      ...textStyles.caption,
      fontWeight: '700',
      fontFamily: theme.fontSansBold,
      flex: 1,
    },
    modalActions: {
      flexDirection: 'row',
      justifyContent: 'flex-end',
      gap: spacing.sm,
      flexWrap: 'wrap',
    },
    modalActionsMobile: {
      justifyContent: 'flex-start',
      flexDirection: 'column-reverse',
    },
  });
