import Ionicons from '@expo/vector-icons/Ionicons';
import { AnimatedPressable } from '../../components/common';
import { DetailDialog } from '../../components/professional/patient-detail/PatientDetailPrimitives';
import { useTheme } from '../../contexts/ThemeContext';
import { ReferralPagination } from '../referrals/ReferralControls';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Text as NativeText, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { AppNavigationProp } from '../../constants/types';
import * as cases from '../../services/directoryContinuityService';
import { getPayment, paymentAmount } from '../../services/sessionPaymentService';
import { rememberContinuityIntent } from '../../services/pendingReferralIntent';
import { createSecureRandomUuid } from '../../utils/secureRandom';
import { getErrorMessage } from '../../constants/errors';
import { getMadridDateKey, parseMadridDateTime } from '../../utils/madridTime';
import {
  ReferralCard as Card,
  ReferralText as Text,
  ReferralField as Field,
  dateTime,
  styles,
} from '../referrals/ReferralElements';
import {
  WorkflowButton as Button,
  WorkflowHeading,
  WorkflowHint,
  WorkflowSelect,
  WorkflowTabs,
  WorkflowBadge,
  WorkflowDate,
} from '../referrals/WorkflowUI';

const reasons = [
  { value: 'SCHEDULE', label: 'Disponibilidad de agenda' },
  { value: 'SPECIALTY', label: 'Especialidad' },
  { value: 'CAPACITY', label: 'Admisión de nuevos pacientes' },
  { value: 'MODALITY', label: 'Modalidad de atención' },
  { value: 'OTHER', label: 'Otro motivo' },
];
const states = {
  PENDING: 'Pendiente de reasignación',
  OFFERED: 'Alternativas disponibles',
  SELECTED: 'Nuevo profesional seleccionado',
  ATTENDED: 'Nueva atención confirmada',
  WITHDRAWN: 'Desistimiento del paciente',
};
const kinds = {
  INITIAL: 'Solicitud inicial no asumida',
  CONTINUITY: 'Interrupción del acompañamiento',
  PATIENT: 'Cambio solicitado por el paciente',
};
const choices = {
  QUESTIONNAIRE: 'Hacer el cuestionario',
  DIRECTORY: 'Explorar el Directorio',
  ADVICE: 'Pedir atención personalizada',
};
const choiceDetails = { QUESTIONNAIRE:'Cuéntanos qué necesitas para recibir orientación.', DIRECTORY:'Compara perfiles y elige con quién reservar.', ADVICE:'Pide al equipo HERA que te ayude con el siguiente paso.' };
const events: Record<string, string> = {
  OPEN_INITIAL: kinds.INITIAL,
  OPEN_CONTINUITY: kinds.CONTINUITY,
  OPEN_PATIENT: kinds.PATIENT,
  CLAIM: 'Asignado al equipo',
  OFFER: 'Alternativas comunicadas',
  CHOOSE: 'Elección registrada',
  SELECT: states.SELECTED,
  WITHDRAW: states.WITHDRAWN,
  CARE_CONFIRMED: states.ATTENDED,
  RETRY: 'Reenvío solicitado',
};

export function DirectoryGuestEntry({ route }: { route: { params?: { continuityId?: string } } }) {
  const navigation = useNavigation<AppNavigationProp>();
  const open = async (screen: 'Login' | 'Register') => {
    const id = route.params?.continuityId;
    if (id && /^[a-f0-9-]{36}$/i.test(id)) await rememberContinuityIntent(id);
    navigation.navigate(screen, { userType: 'CLIENT' });
  };
  return (
    <View style={styles.page}>
      <Card>
        <WorkflowHeading title="Tu solicitud del Directorio" />
        <Text>
          Accede con la cuenta de paciente vinculada a la reserva. Si reservaste sin cuenta, regístrate y
          verifica ese mismo correo para recuperar la solicitud.
        </Text>
        <Button onPress={() => void open('Login')}>Iniciar sesión</Button>
        <Button variant="outline" onPress={() => void open('Register')}>
          Crear cuenta de paciente
        </Button>
      </Card>
    </View>
  );
}

function useCommand() {
  const locked = useRef(false);
  const last = useRef({ key: '', fingerprint: '' });
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  async function run(value: unknown, operation: (key: string) => Promise<void>) {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setError('');
    try {
      const fingerprint = JSON.stringify(value);
      if (last.current.fingerprint !== fingerprint)
        last.current = { fingerprint, key: createSecureRandomUuid() };
      await operation(last.current.key);
      last.current.fingerprint = '';
    } catch (e) {
      setError(getErrorMessage(e, 'No se pudo guardar. Reintenta la operación.'));
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }
  return { run, busy, error };
}

type DirectoryAppointment = {
  sessionId: string;
  patientName: string;
  date: string;
  paymentId?: string;
  onDone?: () => void;
};

const continuityLabel = 'No puedo continuar con este acompañamiento';
const returnLabel = 'No puedo atender esta solicitud';
const retryLabel = 'Reintentar consulta de continuidad';

export function usePatientContinuity(clientId?: string, appointment?: DirectoryAppointment) {
  const sessionId = appointment?.sessionId;
  const [eligibility, setEligibility] = useState<{
    clientId: string;
    sessionId?: string;
    specialistId?: string;
    error?: boolean;
  }>();
  const [attempt, setAttempt] = useState(0);
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    let active = true;
    setEligibility(undefined);
    setSaved(false);
    setOpen(false);
    if (!clientId) return;
    void cases
      .eligible(clientId, sessionId)
      .then((r) => {
        if (active && r.available && r.specialistId) {
          setEligibility({ clientId, sessionId, specialistId: r.specialistId });
        }
      })
      .catch(() => {
        if (active) setEligibility({ clientId, sessionId, error: true });
      });
    return () => {
      active = false;
    };
  }, [clientId, sessionId, attempt]);

  const current = eligibility && eligibility.clientId === clientId && eligibility.sessionId === sessionId
    ? eligibility : undefined;
  const target = current?.specialistId;
  const action = current?.error
    ? { label: retryLabel, icon: 'refresh-outline' as const, onPress: () => setAttempt((n) => n + 1) }
    : target && !saved
      ? {
          label: sessionId ? returnLabel : continuityLabel,
          icon: 'compass-outline' as const,
          hint: sessionId
            ? 'Revisar la cancelación de la primera cita y las alternativas para el paciente'
            : 'Solicitar orientación para el paciente al equipo del Directorio HERA',
          onPress: () => setOpen(true),
        }
      : null;
  return {
    action,
    showingDialog: !!target && open,
    dialog: clientId && target ? (
      <DirectoryReturnForm
        key={sessionId ?? clientId}
        clientId={clientId}
        appointment={appointment}
        target={target}
        open={open}
        saved={saved}
        onClose={() => setOpen(false)}
        onDone={() => {
          setSaved(true);
          appointment?.onDone?.();
        }}
      />
    ) : null,
  };
}

function DirectoryReturnForm({
  clientId,
  appointment,
  target,
  open,
  saved,
  onClose,
  onDone,
}: {
  clientId: string;
  appointment?: DirectoryAppointment;
  target: string;
  open: boolean;
  saved: boolean;
  onClose: () => void;
  onDone: () => void;
}) {
  const { theme } = useTheme();
  const sessionId = appointment?.sessionId;
  const paymentId = appointment?.paymentId;
  const [reason, setReason] = useState(''),
    [notes, setNotes] = useState(''),
    [message, setMessage] = useState(''),
    [day, setDay] = useState(getMadridDateKey);
  const [refund, setRefund] = useState<number>();
  const [refundError, setRefundError] = useState(false);
  const [refundAttempt, setRefundAttempt] = useState(0);
  const { run, busy, error } = useCommand();
  useEffect(() => {
    setRefund(undefined);
    setRefundError(false);
    if (!open || !paymentId) return;
    let active = true;
    void getPayment(paymentId, false)
      .then((p) => {
        if (!active) return;
        if (Number.isSafeInteger(p.cancellationRefundCents) && p.cancellationRefundCents >= 0) {
          setRefund(p.cancellationRefundCents);
        } else setRefundError(true);
      })
      .catch(() => {
        if (active) setRefundError(true);
      });
    return () => {
      active = false;
    };
  }, [open, paymentId, refundAttempt]);
  if (!open) return null;
  if (saved) {
    return (
      <DetailDialog title="Aviso enviado a HERA" visible onClose={onClose} maxWidth={480}>
        <Text>El equipo HERA ha recibido el caso. El paciente puede elegir cómo continuar.</Text>
      </DetailDialog>
    );
  }
  const effectiveAt = sessionId ? undefined : parseMadridDateTime(day, '12:00')?.iso;
  const confirm = (
    <Button
      loading={busy}
      disabled={!reason || (!!paymentId && refund === undefined) || (!sessionId && !effectiveAt)}
      onPress={() =>
        void run([clientId, target, sessionId, reason, notes, message, day, refund], async (key) => {
          await cases.start(clientId, target, {
            kind: sessionId ? 'INITIAL' : 'CONTINUITY',
            sessionId, reason, notes, message, effectiveAt, expectedRefundCents: refund,
          }, key);
          onDone();
        })
      }
    >
      {sessionId ? 'Cancelar cita y avisar a HERA' : 'Confirmar y avisar a HERA'}
    </Button>
  );
  return (
    <DetailDialog
      title={sessionId ? returnLabel : continuityLabel}
      visible
      busy={busy}
      onClose={onClose}
      maxWidth={560}
      footer={<>{error ? <Text error>{error}</Text> : null}{confirm}</>}
    >
      {appointment ? (
        <View style={{ gap: 6 }}>
          <NativeText style={{ color: theme.textPrimary, fontFamily: theme.fontSansSemiBold, fontSize: 14 }}>
            {appointment.patientName} · {dateTime(appointment.date)}
          </NativeText>
          <WorkflowHint>Se cancelará esta primera cita y HERA ofrecerá al paciente tres alternativas para continuar.</WorkflowHint>
        </View>
      ) : (
        <WorkflowHint>HERA podrá ayudar al paciente a elegir otro profesional del Directorio.</WorkflowHint>
      )}
      {paymentId && (
        refundError ? (
          <View style={styles.row}>
            <Text error>No se pudo consultar el reembolso.</Text>
            <Button size="small" variant="outline" onPress={() => setRefundAttempt((n) => n + 1)}>Reintentar</Button>
          </View>
        ) : refund === undefined ? (
          <WorkflowHint>Consultando el reembolso…</WorkflowHint>
        ) : (
          <View style={[styles.row, { justifyContent: 'space-between', backgroundColor: theme.bgMuted, padding: 12, borderRadius: 10 }]}>
            <WorkflowHint>Reembolso previsto</WorkflowHint>
            <NativeText style={{ color: theme.textPrimary, fontFamily: theme.fontSansBold, fontSize: 16 }}>
              {paymentAmount(refund)}
            </NativeText>
          </View>
        )
      )}
      <WorkflowSelect
        label="Motivo para el equipo HERA"
        value={reason}
        options={reasons}
        onSelect={setReason}
        disabled={busy}
      />
      {!sessionId && <WorkflowDate label="Fecha de la interrupción" value={day} onChangeText={setDay} disabled={busy} />}
      <Field
        label="Observaciones internas para HERA"
        value={notes}
        onChangeText={setNotes}
        editable={!busy}
        maxLength={1200}
        style={{ minHeight: 72 }}
        multiline
      />
      <Field
        label="Mensaje opcional para el paciente"
        value={message}
        onChangeText={setMessage}
        editable={!busy}
        maxLength={600}
        style={{ minHeight: 72 }}
        multiline
      />
    </DetailDialog>
  );
}

export function PatientChangeEntry({ specialistId }: { specialistId?: string }) {
  const navigation = useNavigation<AppNavigationProp>();
  const [choosing, setChoosing] = useState(false);
  const [options, setOptions] = useState<Awaited<ReturnType<typeof cases.sources>>>([]),
    [loadError, setLoadError] = useState(false),
    [attempt, setAttempt] = useState(0);
  const { run, busy, error } = useCommand();
  useEffect(() => {
    let active = true;
    setChoosing(false);
    setOptions([]);
    setLoadError(false);
    void cases
      .sources()
      .then((rows) => {
        if (active) setOptions(rows.filter((r) => !specialistId || r.specialistId === specialistId));
      })
      .catch(() => {
        if (active) setLoadError(true);
      });
    return () => {
      active = false;
    };
  }, [specialistId, attempt]);
  if (loadError)
    return (
      <Button variant="ghost" onPress={() => setAttempt((n) => n + 1)}>
        Reintentar consulta de cambios de profesional
      </Button>
    );
  if (!options.length) return null;
  const start = (source: typeof options[number]) => void run(source, async (key) => {
    const row = await cases.start(source.clientId, source.specialistId, { kind: 'PATIENT' }, key);
    setChoosing(false);
    navigation.navigate('MatchingAdvice', { continuityId: row.id });
  });
  const multiple = options.length > 1;
  return <>
    <Button disabled={busy} variant="outline" onPress={() => multiple ? setChoosing(true) : start(options[0])}>
      {specialistId || multiple ? 'Cambiar de profesional' : 'Cambiar de profesional · ' + options[0].name}
    </Button>
    {choosing && multiple ? <DetailDialog visible busy={busy} title="Cambiar de profesional" maxWidth={520} onClose={() => setChoosing(false)}>
      <WorkflowHint>Elige con qué profesional quieres solicitar el cambio.</WorkflowHint>
      {options.map(source => <Button key={source.clientId} variant="outline" disabled={busy}
        onPress={() => start(source)}>Solicitar cambio · {source.name}</Button>)}
      {error ? <Text error>{error}</Text> : null}
    </DetailDialog> : error ? <Text error>{error}</Text> : null}
  </>;
}

// The previous professional cannot be chosen as the replacement.
export function useDirectoryChange(caseId?: string) {
  const [current, setCurrent] = useState<cases.ContinuityCase>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useFocusEffect(useCallback(() => {
    if (!caseId) return;
    let active = true;
    setFailed(false);
    void cases.readCase(false, caseId).then(row => {
      if (active) setCurrent(row);
    }).catch(() => {
      if (active) setFailed(true);
    });
    return () => { active = false; };
  }, [caseId, attempt]));
  const row = caseId && current?.id === caseId ? current : undefined;
  const notice = failed && caseId
    ? <Button variant="outline" onPress={() => setAttempt(n => n + 1)}>Reintentar consulta de mi cambio</Button>
    : row?.closedAt ? <Text>Esta solicitud de cambio ya está cerrada.</Text>
    : caseId && !row ? <ActivityIndicator accessibilityLabel="Consultando solicitud de cambio" /> : null;
  return { row, notice };
}

export function DirectoryCasesPanel({
  admin = false,
  caseId,
  profileId,
}: {
  admin?: boolean;
  caseId?: string;
  profileId?: string;
}) {
  const { theme } = useTheme();
  const navigation = useNavigation<AppNavigationProp>();
  const [rows, setRows] = useState<cases.ContinuityCase[]>([]),
    [page, setPage] = useState(0),
    [more, setMore] = useState(false),
    [history, setHistory] = useState(false);
  const [publication, setPublication] = useState(''),
    [withdraw, setWithdraw] = useState(''),
    [expanded, setExpanded] = useState(''),
    [loading, setLoading] = useState(true),
    [loadError, setLoadError] = useState('');
  const { run, busy, error } = useCommand();
  const gen = useRef(0);
  const load = useCallback(async () => {
    const n = ++gen.current;
    setLoading(true);
    setLoadError('');
    try {
      const result = caseId
        ? { items: [await cases.readCase(admin, caseId)], hasMore: false }
        : await cases.listCases(admin, page, history ? 'closed' : 'open');
      if (n === gen.current) {
        setRows(result.items);
        setMore(result.hasMore);
      }
    } catch (e) {
      if (n === gen.current)
        setLoadError(getErrorMessage(e, 'No se pudo consultar la bandeja del Directorio.'));
    } finally {
      if (n === gen.current) setLoading(false);
    }
  }, [admin, page, history, caseId]);
  useFocusEffect(
    useCallback(() => {
      void load();
      return () => {
        gen.current++;
      };
    }, [load]),
  );
  const act = (c: cases.ContinuityCase, d: cases.Decision, after?: (c: cases.ContinuityCase) => void) =>
    void run([c.id, c.revision, d], async (key) => {
      const next = await cases.decide(admin, c, d, key);
      setRows((old) => old.map((r) => (r.id === c.id ? next : r)));
      setWithdraw('');
      setPublication('');
      after?.(next);
    });
  const switchOption = (c: cases.ContinuityCase, option: cases.ContinuityOption) => {
    const go = (next: cases.ContinuityCase) => {
      if (option === 'DIRECTORY') navigation.navigate('SpecialistsDirectory', { continuityId: c.id });
      else if (option === 'QUESTIONNAIRE') navigation.navigate('Questionnaire', { continuityId: c.id });
      else navigation.navigate('MatchingAdvice', next.adviceId
        ? { continuityId: c.id, id: next.adviceId }
        : { continuityId: c.id, view: 'advice' });
    };
    if (c.option === option) go(c);
    else act(c, { action: 'CHOOSE', option }, go);
  };
  if (profileId)
    return (
      <>
        {rows
          .filter((c) => !c.closedAt && !!c.option && c.previousId !== profileId)
          .map((c) => (
            <View key={c.id}>
              <Button
                variant="outline"
                disabled={busy || c.selectedSpecialistId === profileId}
                onPress={() => act(c, { action: 'SELECT', specialistId: profileId })}
              >
                {c.selectedSpecialistId === profileId
                  ? 'Seleccionado para tu cambio'
                  : 'Elegir este profesional para mi cambio con ' + c.previousName}
              </Button>
            </View>
          ))}
        {error ? <Text error>{error}</Text> : null}
        {loadError ? (
          <Button variant="ghost" onPress={() => void load()}>
            Reintentar consulta de mi reasignación
          </Button>
        ) : null}
        {!caseId && (more || page > 0) ? (
          <ReferralPagination page={page} hasMore={more} loading={loading} onChange={setPage} />
        ) : null}
      </>
    );
  return (
    <Card>
      <WorkflowHeading title={admin ? 'Reasignaciones del Directorio' : 'Cambio de profesional'} />
      {!caseId ? (
        <WorkflowTabs value={history ? 'history' : 'pending'} options={[{value:'pending',label:'Pendientes'},{value:'history',label:'Histórico'}]} onSelect={value => {setHistory(value === 'history');setPage(0);}} />
      ) : null}
      {loading ? (
        <ActivityIndicator />
      ) : loadError ? (
        <>
          <Text error>{loadError}</Text>
          <Button onPress={() => void load()}>Reintentar</Button>
        </>
      ) : rows.length === 0 ? (
        <Text>Sin casos en esta vista.</Text>
      ) : (
        rows.map((c) => (
          <View key={c.id} style={{gap:14,borderTopWidth:1,borderColor:theme.borderLight,paddingTop:14}}>
            <WorkflowHeading
              title={kinds[c.kind]}
              subtitle={c.previousName + ' · ' + dateTime(c.createdAt)}
            />
            <WorkflowBadge label={states[c.status]} tone={c.status === 'PENDING' ? 'pending' : c.status === 'WITHDRAWN' ? 'neutral' : 'success'} />
            {!admin && !c.closedAt && c.kind !== 'PATIENT' ? (
              <Text>
                {c.previousName}
                {c.kind === 'INITIAL'
                  ? ' ha comunicado que no puede atender esta primera solicitud.'
                  : ' ha comunicado que no puede continuar con el acompañamiento.'}{' '}
                El equipo HERA gestiona tu solicitud de cambio.
              </Text>
            ) : null}
            {c.message && (admin || (!c.closedAt && !c.selectedSpecialistId)) ? <Text>{c.message}</Text> : null}
            {c.effectiveAt ? <Text>Fecha de interrupción · {dateTime(c.effectiveAt)}</Text> : null}
            {c.selectedName ? <Text>Profesional seleccionado · {c.selectedName}</Text> : null}
            {!admin && !c.closedAt && c.appointment ? (
              <View accessibilityLiveRegion="polite" style={{ gap: 8, padding: 14, borderRadius: 12, backgroundColor: theme.bgMuted }}>
                <Text title>{c.appointment.status === 'CONFIRMED' ? 'Cita confirmada' : 'Cita pendiente de confirmación'}</Text>
                <Text>{dateTime(c.appointment.date)} (Madrid) · {c.appointment.type === 'VIDEO_CALL' ? 'Videollamada' : c.appointment.type === 'IN_PERSON' ? 'Presencial' : 'Llamada'}</Text>
                <Text>El cambio de profesional se completará después de la primera sesión.</Text>
                <Button variant="outline" onPress={() => navigation.navigate('Sessions')}>Ver mis sesiones</Button>
              </View>
            ) : !admin && !c.closedAt && c.selectedSpecialistId ? (
              <Button onPress={() => {
                if (c.selectedSpecialistId) navigation.navigate('SpecialistDetail', { specialistId: c.selectedSpecialistId, continuityId: c.id });
              }}>Ver perfil de {c.selectedName}</Button>
            ) : null}
            {!admin && c.closedAt && c.adviceId ? (
              <Button variant="outline" onPress={() => navigation.navigate('MatchingAdvice', { continuityId: c.id, id: c.adviceId ?? undefined })}>
                Ver solicitud de orientación
              </Button>
            ) : null}
            {admin ? (
              <>
                <Text>
                  Referencia · {c.id.slice(-8)} · {c.assignedTo ? 'Asignada' : 'Por asignar'}
                </Text>
                {c.internal ? (
                  <Text>
                    Motivo interno · {reasons.find((r) => r.value === c.internal?.reason)?.label}{' '}
                    {c.internal.notes}
                  </Text>
                ) : null}
                {c.internal?.appointments ? (
                  <View>
                    <Text title>Citas programadas al abrir la solicitud</Text>
                    {c.internal.appointments.length ? (
                      c.internal.appointments.map((s) => (
                        <Text key={s.id}>
                          {dateTime(s.date)} · Referencia {s.id.slice(-8)}
                        </Text>
                      ))
                    ) : (
                      <Text>Sin citas pendientes en ese momento.</Text>
                    )}
                  </View>
                ) : null}
                {c.option ? <Text>Opción elegida · {choices[c.option]}</Text> : null}
                {c.adviceId ? (
                  <Button variant="outline" onPress={() => navigation.navigate('AdminMatchingAdvice', { continuityId: c.id, id: c.adviceId ?? undefined })}>
                    Ver solicitud de orientación
                  </Button>
                ) : null}
                {c.deliveryStates?.includes('FAILED') ? (
                  <Button disabled={busy} onPress={() => act(c, { action: 'RETRY' })}>
                    Reintentar avisos fallidos
                  </Button>
                ) : null}
                {!c.closedAt && (
                  <>
                    {!c.assignedTo && <Button disabled={busy} variant="outline" onPress={() => act(c, { action: 'CLAIM' })}>
                      Asignarme el caso
                    </Button>}
                    <Button
                      variant="outline"
                      onPress={() => {
                        setExpanded(c.id);
                        setPublication('');
                      }}
                    >
                      Comunicar alternativas
                    </Button>
                    {expanded === c.id ? (
                      <>
                        <Field
                          label="Mensaje para el paciente"
                          value={publication}
                          maxLength={600}
                          onChangeText={setPublication}
                        />
                        <Button
                          disabled={busy || !publication.trim()}
                          onPress={() =>
                            act(c, { action: 'OFFER', message: publication }, () => setExpanded(''))
                          }
                        >
                          Enviar alternativas
                        </Button>
                      </>
                    ) : null}
                  </>
                )}
              </>
            ) : !c.closedAt ? (
              <>
                <Text>
                  {c.selectedSpecialistId
                    ? 'Si cambias de opción se quitará la selección actual. Tus citas se mantienen.'
                    : 'Puedes cambiar de opción mientras la solicitud esté abierta.'}
                </Text>
                <View style={{gap:8}}>
                  {(Object.keys(choices) as cases.ContinuityOption[]).map(option => {
                    const chosen = c.option === option;
                    const linked = option === 'ADVICE' && !!c.adviceId;
                    const label = linked ? 'Ver solicitud de orientación' : choices[option];
                    const icons = { QUESTIONNAIRE:'reader-outline', DIRECTORY:'search-outline', ADVICE:'chatbubbles-outline' } as const;
                    return <AnimatedPressable key={option} accessibilityRole="button" accessibilityLabel={label}
                      accessibilityState={{selected:chosen,disabled:busy}} disabled={busy} onPress={() => linked && c.adviceId
                        ? navigation.navigate('MatchingAdvice', { continuityId: c.id, id: c.adviceId })
                        : switchOption(c, option)} hoverLift={false}
                      style={{flexDirection:'row',alignItems:'center',gap:12,minHeight:52,borderWidth:1,borderRadius:12,paddingHorizontal:14,backgroundColor:chosen ? theme.successLight : theme.bgCard,borderColor:chosen ? theme.secondaryDark : theme.border}}>
                      <Ionicons name={icons[option]} size={20} color={theme.secondaryDark} />
                      <View style={{flex:1,minWidth:0,gap:3,paddingVertical:9}}><NativeText style={{color:theme.textPrimary,fontSize:15,fontFamily:theme.fontSansSemiBold}}>{label}</NativeText><NativeText style={{color:theme.textSecondary,fontSize:13,fontFamily:theme.fontSans}}>{linked ? 'Consulta el mensaje y la respuesta del equipo.' : choiceDetails[option]}</NativeText></View>
                      <Ionicons name={chosen ? 'checkmark-circle' : 'chevron-forward'} size={17} color={theme.secondaryDark} />
                    </AnimatedPressable>;
                  })}
                </View>
                {withdraw === c.id ? (
                  <>
                    <Text>Se cerrará esta solicitud de cambio. Tus citas se mantienen.</Text>
                    <Button disabled={busy} onPress={() => act(c, { action: 'WITHDRAW' })}>
                      Confirmar desistimiento
                    </Button>
                    <Button variant="ghost" onPress={() => setWithdraw('')}>
                      Volver
                    </Button>
                  </>
                ) : (
                  <Button variant="ghost" onPress={() => setWithdraw(c.id)}>
                    Desistir del cambio
                  </Button>
                )}
              </>
            ) : null}
            {!!c.events.length && <WorkflowHeading icon="time-outline" title="Historial del cambio" />}
            {c.events.map((ev, i) => (
              <Text key={i}>
                {dateTime(ev.createdAt)} · {events[ev.action] ?? ev.action}
                {ev.option ? ' · ' + choices[ev.option] : ''}
                {ev.message ? ' · ' + ev.message : ''}
              </Text>
            ))}
          </View>
        ))
      )}
      {error ? (
        <>
          <Text error>{error}</Text>
          <Button variant="ghost" onPress={() => void load()}>
            Actualizar caso
          </Button>
        </>
      ) : null}
      {!caseId && (more || page > 0) ? (
        <ReferralPagination page={page} hasMore={more} loading={loading} onChange={setPage} />
      ) : null}
    </Card>
  );
}
