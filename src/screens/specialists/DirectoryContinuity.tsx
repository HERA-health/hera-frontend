import Ionicons from '@expo/vector-icons/Ionicons';
import { AnimatedPressable } from '../../components/common';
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

export function ProfessionalDirectoryReturn({
  clientId,
  sessionId,
  paymentId,
  onDone,
}: {
  clientId: string;
  sessionId?: string;
  paymentId?: string;
  onDone?: () => void;
}) {
  const {theme}=useTheme();
  const [target, setTarget] = useState(''),
    [availableError, setAvailableError] = useState(false),
    [open, setOpen] = useState(false),
    [saved, setSaved] = useState(false);
  const [reason, setReason] = useState(''),
    [notes, setNotes] = useState(''),
    [message, setMessage] = useState(''),
    [day, setDay] = useState(getMadridDateKey());
  const [refund, setRefund] = useState<number>(),
    [attempt, setAttempt] = useState(0);
  const { run, busy, error } = useCommand();
  useEffect(() => {
    let active = true;
    setTarget('');
    setAvailableError(false);
    setSaved(false);
    setOpen(false);
    void cases
      .eligible(clientId, sessionId)
      .then((r) => {
        if (active && r.available && r.specialistId) setTarget(r.specialistId);
      })
      .catch(() => {
        if (active) setAvailableError(true);
      });
    return () => {
      active = false;
    };
  }, [clientId, sessionId, attempt]);
  useEffect(() => {
    if (!open || !paymentId) return;
    let active = true;
    setRefund(undefined);
    void getPayment(paymentId, false)
      .then((p) => {
        if (active) setRefund(p.cancellationRefundCents);
      })
      .catch(() => {
        if (active) setAvailableError(true);
      });
    return () => {
      active = false;
    };
  }, [open, paymentId]);
  if (availableError)
    return (
      <Button variant="ghost" onPress={() => setAttempt((n) => n + 1)}>
        Reintentar consulta de continuidad
      </Button>
    );
  if (!target) return null;
  if (saved) return <Text>El equipo HERA ha recibido el caso. El paciente puede elegir cómo continuar.</Text>;
  const label = sessionId ? 'No puedo atender esta solicitud' : 'No puedo continuar con este acompañamiento';
  if (!open)
    return (
      <Card><WorkflowHeading icon="compass-outline" title={sessionId ? 'Solicitud de cita del Directorio HERA' : 'Continuidad en el Directorio HERA'} subtitle={sessionId ? 'Primera cita solicitada desde el Directorio.' : 'Si necesitas cerrar este acompañamiento, el equipo puede orientar al paciente.'}/><Button variant="outline" onPress={() => setOpen(true)}>{label}</Button></Card>
    );
  return (
    <Card>
      <WorkflowHeading icon="git-branch-outline" title={sessionId ? "Devolver solicitud al Directorio" : "Interrumpir el acompañamiento"} subtitle={sessionId ? "El equipo HERA ayudará al paciente a encontrar otra opción." : "Indica cuándo termina tu atención para que HERA pueda ofrecer continuidad."} />
      <Text>Motivo para el equipo HERA</Text><View style={{gap:6}}>{reasons.map(option=><AnimatedPressable key={option.value} accessibilityRole="radio" accessibilityLabel={option.label} accessibilityState={{checked:reason===option.value}} disabled={busy} onPress={()=>setReason(option.value)} style={{flexDirection:'row',gap:9,alignItems:'center',padding:9,borderRadius:8,borderWidth:1,borderColor:reason===option.value?theme.primary:theme.border,backgroundColor:reason===option.value?theme.primaryMuted:theme.bgCard}}><Ionicons name={reason===option.value?'radio-button-on':'radio-button-off'} size={17} color={theme.primary}/><Text>{option.label}</Text></AnimatedPressable>)}</View>
      <Field
        label="Observaciones internas para HERA"
        value={notes}
        onChangeText={setNotes}
        maxLength={1200}
        multiline
      />
      <Field
        label="Mensaje opcional para el paciente"
        value={message}
        onChangeText={setMessage}
        maxLength={600}
        multiline
      />
      {!sessionId ? (
        <WorkflowDate label="Fecha de la interrupción" value={day} onChangeText={setDay} />
      ) : (
        <Text>
          Se cancelará esta cita y se ofrecerán las tres alternativas al paciente.
          {paymentId && refund !== undefined ? ' Devolución prevista · ' + paymentAmount(refund) : ''}
        </Text>
      )}
      {error ? <Text error>{error}</Text> : null}
      <View style={styles.row}>
        <Button
          disabled={
            busy ||
            !reason ||
            (!!paymentId && refund === undefined) ||
            (!sessionId && !parseMadridDateTime(day, '12:00'))
          }
          onPress={() =>
            void run([clientId, target, sessionId, reason, notes, message, day, refund], async (key) => {
              await cases.start(
                clientId,
                target,
                {
                  kind: sessionId ? 'INITIAL' : 'CONTINUITY',
                  sessionId,
                  reason,
                  notes,
                  message,
                  effectiveAt: sessionId ? undefined : parseMadridDateTime(day, '12:00')?.iso,
                  expectedRefundCents: refund,
                },
                key,
              );
              setSaved(true);
              onDone?.();
            })
          }
        >
          Confirmar y avisar a HERA
        </Button>
        <Button disabled={busy} variant="ghost" onPress={() => setOpen(false)}>
          Volver
        </Button>
      </View>
    </Card>
  );
}

export function PatientChangeEntry({ specialistId }: { specialistId?: string }) {
  const navigation = useNavigation<AppNavigationProp>();
  const [options, setOptions] = useState<Awaited<ReturnType<typeof cases.sources>>>([]),
    [loadError, setLoadError] = useState(false),
    [attempt, setAttempt] = useState(0);
  const { run, busy, error } = useCommand();
  useEffect(() => {
    let active = true;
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
  return (
    <>
      {options.map((s) => (
        <Button
          key={s.specialistId}
          disabled={busy}
          variant="outline"
          onPress={() =>
            void run(s, async (key) => {
              const row = await cases.start(s.clientId, s.specialistId, { kind: 'PATIENT' }, key);
              navigation.navigate('MatchingAdvice', { continuityId: row.id });
            })
          }
        >
          {specialistId ? 'Cambiar de profesional' : 'Cambiar de profesional · ' + s.name}
        </Button>
      ))}
      {error ? <Text error>{error}</Text> : null}
    </>
  );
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
      else navigation.navigate('MatchingAdvice', { continuityId: c.id, id: next.adviceId ?? undefined });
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
            {!admin && c.kind !== 'PATIENT' ? (
              <Text>
                {c.previousName}
                {c.kind === 'INITIAL'
                  ? ' ha comunicado que no puede atender esta primera solicitud.'
                  : ' ha comunicado que no puede continuar con el acompañamiento.'}{' '}
                El equipo HERA gestiona tu solicitud de cambio.
              </Text>
            ) : null}
            {c.message ? <Text>{c.message}</Text> : null}
            {c.effectiveAt ? <Text>Fecha de interrupción · {dateTime(c.effectiveAt)}</Text> : null}
            {c.selectedName ? <Text>Profesional seleccionado · {c.selectedName}</Text> : null}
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
                {c.deliveryStates?.includes('FAILED') ? (
                  <Button disabled={busy} onPress={() => act(c, { action: 'RETRY' })}>
                    Reintentar avisos fallidos
                  </Button>
                ) : null}
                {!c.closedAt && (
                  <>
                    <Button disabled={busy} variant="outline" onPress={() => act(c, { action: 'CLAIM' })}>
                      Asignarme el caso
                    </Button>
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
                  Elige cómo quieres continuar. Puedes cambiar de opción mientras el caso esté abierto.
                </Text>
                <View style={{gap:8}}>
                  {(Object.keys(choices) as cases.ContinuityOption[]).map(option => {
                    const chosen = c.option === option;
                    const icons = { QUESTIONNAIRE:'reader-outline', DIRECTORY:'search-outline', ADVICE:'chatbubbles-outline' } as const;
                    return <AnimatedPressable key={option} accessibilityRole="button" accessibilityLabel={choices[option]}
                      accessibilityState={{selected:chosen,disabled:busy}} disabled={busy} onPress={() => switchOption(c, option)} hoverLift={false}
                      style={{flexDirection:'row',alignItems:'center',gap:12,minHeight:52,borderWidth:1,borderRadius:12,paddingHorizontal:14,backgroundColor:chosen ? theme.successLight : theme.bgCard,borderColor:chosen ? theme.secondaryDark : theme.border}}>
                      <Ionicons name={icons[option]} size={20} color={theme.secondaryDark} />
                      <View style={{flex:1,minWidth:0,gap:3,paddingVertical:9}}><NativeText style={{color:theme.textPrimary,fontSize:15,fontFamily:theme.fontSansSemiBold}}>{choices[option]}</NativeText><NativeText style={{color:theme.textSecondary,fontSize:13,fontFamily:theme.fontSans}}>{choiceDetails[option]}</NativeText></View>
                      <Ionicons name={chosen ? 'checkmark-circle' : 'chevron-forward'} size={17} color={theme.secondaryDark} />
                    </AnimatedPressable>;
                  })}
                </View>
                {withdraw === c.id ? (
                  <>
                    <Text>Se cerrará esta solicitud de cambio.</Text>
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
