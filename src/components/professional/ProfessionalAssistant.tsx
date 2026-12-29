import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Linking, Modal, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View, useWindowDimensions } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { isAxiosError } from 'axios';
import type { AppNavigationProp } from '../../constants/types';
import { useTheme } from '../../contexts/ThemeContext';
import { useOptionalProfessionalClinicWorkspace } from '../../contexts/ProfessionalClinicWorkspaceContext';
import { navigateProfessionalSection } from '../../navigation/professionalNavigation';
import { askAssistant, type AssistantAnswer } from '../../services/professionalAssistantService';
import { assistantDestination } from './AssistantDestinations';
import { useAssistantPrivacy } from './useAssistantPrivacy';

interface Turn { question: string; answer?: AssistantAnswer; error?: string }
const suggestions = ['¿Cómo creo un nuevo paciente?', '¿Cómo bloqueo vacaciones?', '¿Cómo cambio el precio de una sesión?'];
const canSend = (value: string) => value.trim().length >= 2 || /^[123]$/.test(value.trim());
const labels: Partial<Record<AssistantAnswer['kind'], string>> = {
  unavailable: 'La IA no está disponible. Te dejo los pasos de HERA.',
  privacy: 'Privacidad',
};

function AnswerText({ text, alert = false }: { text: string; alert?: boolean }) {
  const { theme } = useTheme();
  // Only render paired, inline bold markers. All other content stays selectable plain text.
  const parts = text.split(/\*\*([^*\r\n]+)\*\*/g);
  return <Text selectable accessibilityRole={alert ? 'alert' : undefined}
    style={[!alert && s.body, { color: alert ? theme.error : theme.textPrimary, fontFamily: theme.fontSans }]}>
    {parts.map((part, index) => index % 2 === 0 ? part
      : <Text key={index} style={{ fontFamily: theme.fontSansBold }}>{part}</Text>)}
  </Text>;
}

function ReviewedSteps({ sources }: { sources: AssistantAnswer['sources'] }) {
  const { theme } = useTheme();
  const [expanded, setExpanded] = useState(false);
  const originals = sources.flatMap(source => source.answer ? [source.answer] : []);
  if (!originals.length) return null;
  return <View style={s.answer}>
    <Pressable accessibilityRole="button" accessibilityState={{ expanded }} onPress={() => setExpanded(!expanded)}
      style={[s.link, { backgroundColor: theme.bgMuted }]}>
      <Text style={{ color: theme.textPrimary, fontFamily: theme.fontSansSemiBold }}>
        {expanded ? 'Ocultar guía completa' : 'Ver guía completa'}
      </Text>
    </Pressable>
    {expanded && <AnswerText text={originals.join('\n\n')} />}
  </View>;
}

// Personalise only while rendering, never in the request or saved turns.
function firstName(displayName = '') {
  const first = displayName.trim().split(/\s+/)[0];
  if (!/^[\p{L}][\p{L}’'-]{1,23}$/u.test(first) || displayName.includes('@')
    || /^(?:dr[a]?|doctor[a]?|cl[ií]nica|centro|equipo|consulta|profesional|especialista|psic[oó]log[oa])$/i.test(first)) return '';
  return first;
}

function personalText(answer: AssistantAnswer, name: string) {
  if (!name) return answer.text;
  if (answer.kind === 'guides' && !answer.sources.length) return answer.text.replace(/^¡De nada!/, '¡De nada, ' + name + '!');
  if (answer.kind !== 'generated' || !['PER-14', 'INI-01', 'AYU-01'].includes(answer.sources[0]?.id)) return answer.text;
  return answer.text.replace(/^(Puedes|Para|Tienes|Si|Te|Hay|Empieza|En|Una|Vamos)\b/, word => name + ', ' + word.toLowerCase());
}

export function ProfessionalAssistant({ route, navigation, onClose, displayName }: {
  route: string; navigation: AppNavigationProp; onClose: () => void; displayName: string | undefined;
}) {
  const { theme } = useTheme();
  const clinic = useOptionalProfessionalClinicWorkspace();
  const { width, height } = useWindowDimensions();
  const compact = width < 600;
  const name = firstName(displayName);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [draft, setDraft] = useState('');
  const [inputFocused, setInputFocused] = useState(false);
  const [busy, setBusy] = useState(false);
  const privacy = useAssistantPrivacy();
  const [showPrivacy, setShowPrivacy] = useState(false);
  const [linkFailed, setLinkFailed] = useState(false);
  const request = useRef<AbortController | null>(null);
  const scroll = useRef<ScrollView>(null);
  const inputRef = useRef<TextInput>(null);
  useEffect(() => () => { request.current?.abort(); }, []);
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onClose();
      }
    };
    document.addEventListener('keydown', closeOnEscape, true);
    return () => document.removeEventListener('keydown', closeOnEscape, true);
  }, [onClose]);
  const send = async (value: string, origin: 'composer' | 'choice' | 'retry' = 'composer') => {
    const question = value.trim();
    if (!canSend(question) || request.current || showPrivacy) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    const before = origin === 'retry' ? turns.slice(0, -1) : turns;
    const latest = [...before].reverse().find(turn => turn.answer)?.answer;
    const previous = latest?.topicId ? [latest.topicId] : latest ? [...latest.sources, ...latest.choices].slice(0, 3).map(g => g.id) : [];
    const update = (turn: Turn) => setTurns([...before.slice(-19), turn]);
    update({ question });
    if (origin === 'composer') setDraft('');
    try {
      const interpretation = await privacy.interpretation();
      if (controller.signal.aborted) return;
      const answer = await askAssistant(question, previous, route, controller.signal, latest?.kind === 'clarify', latest?.memory, interpretation);
      if (!controller.signal.aborted) update({ question: answer.kind === 'privacy' ? 'Consulta con datos privados' : question, answer });
    } catch (error) {
      if (!controller.signal.aborted) {
        const status = isAxiosError(error) ? error.response?.status : undefined;
        const message = status === 429 ? 'Has enviado varias preguntas seguidas. Espera un minuto y vuelve a intentarlo.'
          : status === 404 ? 'Ahora mismo no puedes abrir el Asistente HERA desde esta cuenta. Si necesitas ayuda, contacta con **Soporte**.'
          : 'Tu pregunta no ha recibido respuesta. Puedes volver a intentarlo o pulsar «**Solicitar ayuda**».';
        update({ question, error: message });
      }
    } finally {
      if (!controller.signal.aborted) { request.current = null; setBusy(false); }
    }
  };
  const button = (label: string, onPress: () => void, disabled = false) => (
    <Pressable key={label} accessibilityRole="button" disabled={disabled} onPress={onPress}
      style={({ pressed }) => [s.link, { backgroundColor: pressed ? theme.primaryAlpha12 : theme.bgMuted }]}>
      <Text style={{ color: theme.textPrimary, fontFamily: theme.fontSansSemiBold }}>{label}</Text>
    </Pressable>
  );
  const support = () => { onClose(); navigateProfessionalSection(navigation, 'ProfessionalHelp', { section: 'help' }); };
  return <Modal visible transparent animationType={Platform.OS === 'web' ? 'none' : 'fade'} onRequestClose={onClose} onShow={() => { if (Platform.OS === 'web' && !compact) inputRef.current?.focus(); }}>
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={[s.backdrop, { backgroundColor: theme.overlay, padding: compact ? 8 : 24 }]}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Cerrar conversación" />
      <View accessibilityViewIsModal style={[s.sheet, { height: Math.min(640, height * .88), backgroundColor: theme.bgCard, borderColor: theme.border }]}>
        <View style={[s.heading, compact && { gap: 6, paddingHorizontal: 10 }, { borderBottomColor: theme.border }]}>
          <Ionicons name="sparkles-outline" size={23} color={theme.primary} />
          <Text accessibilityRole="header" style={[s.title, compact && { fontSize: 18 }, { color: theme.textPrimary, fontFamily: theme.fontDisplay }]}>Asistente HERA</Text>
          <Pressable accessibilityRole="button" onPress={support} style={s.icon}>
            <Text style={{ color: theme.textSecondary, fontFamily: theme.fontSansSemiBold }}>Soporte</Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Cerrar el Asistente HERA" onPress={onClose} style={s.icon}><Ionicons name="close" size={22} color={theme.textSecondary}/></Pressable>
        </View>
        {showPrivacy ? <ScrollView style={s.thread} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
          <View style={s.mode}>
            <Text accessibilityRole="header" style={[s.intro, { color: theme.textPrimary, fontFamily: theme.fontHeading }]}>Privacidad del chat</Text>
            {button('Volver al chat', () => setShowPrivacy(false))}
          </View>
          <AnswerText text="Al enviar, la IA de OpenAI puede recibir la **pregunta actual**, la sección, guías públicas y referencias a las guías anteriores para elegir una respuesta. La IA puede equivocarse." />
          <AnswerText text="HERA no adjunta mensajes anteriores, tu plan ni fichas. **No escribas datos personales, de salud ni contraseñas.** Los filtros pueden no detectarlos." />
          <AnswerText text="Puedes oponerte al uso de OpenAI en el chat con **Solo HERA** antes de enviar. Se aplica a tu cuenta en todos tus dispositivos hasta que lo desactives. No retira envíos anteriores ni afecta a las notas." />
          <AnswerText text="HERA gestiona el soporte. Para ejercer tus derechos, escribe a herahealthtech@gmail.com sin incluir información clínica." />
          <AnswerText text="OpenAI puede procesar el texto fuera del Espacio Económico Europeo y conservar registros de seguridad hasta 30 días, salvo excepciones." />
          <Pressable accessibilityRole="link" onPress={() => {
            void Linking.openURL('https://www.health-hera.com/legal/hera-ia').catch(() => setLinkFailed(true));
          }} style={s.privacyLink}>
            <Text style={{ color: theme.textPrimary, textDecorationLine: 'underline' }}>Tratamiento de datos y conservación</Text>
          </Pressable>
          {linkFailed && <Text selectable accessibilityRole="alert" style={{ color: theme.textSecondary }}>Consulta www.health-hera.com/legal/hera-ia</Text>}
        </ScrollView> : <>
        <ScrollView ref={scroll} style={s.thread} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled"
          onContentSizeChange={() => { if (turns.length) scroll.current?.scrollToEnd({ animated: false }); }}>
          {!turns.length && <><Text style={[s.intro, { color: theme.textPrimary, fontFamily: theme.fontHeading }]}>{name ? '¡Hola, ' + name + '!' : '¡Hola!'} ¿En qué puedo ayudarte hoy?</Text>
            <Text style={{ color: theme.textSecondary }}>Cuéntame qué necesitas o elige una pregunta.</Text>
            {suggestions.map(q => button(q, () => { void send(q, 'choice'); }))}</>}
          {turns.map((turn, i) => <View key={i} style={s.turn}>
            <View style={[s.bubble, { backgroundColor: theme.primaryAlpha12 }]}><Text style={{ color: theme.textPrimary }}>{turn.question}</Text></View>
            {turn.answer && <View accessibilityLiveRegion="polite" style={s.answer}>
              {!!labels[turn.answer.kind] && <Text style={{ color: theme.textSecondary, fontFamily: theme.fontSans, fontSize: 13 }}>{labels[turn.answer.kind]}</Text>}
              <AnswerText text={personalText(turn.answer, i === 0 || !turn.answer.sources.length ? name : '')} />
              {turn.answer.interpreted && <Text style={{ color: theme.textSecondary, fontSize: 13 }}>Consulta interpretada con OpenAI. La IA puede equivocarse.</Text>}
              {turn.answer.kind === 'guides' && <ReviewedSteps key={turn.answer.sources.map(g => g.id).join('-')} sources={turn.answer.sources} />}
              {(turn.answer.topicId ? [turn.answer.topicId] : turn.answer.sources.map(g => g.id))
                .map(id => assistantDestination(id, navigation, Boolean(clinic?.hasActiveCareLink || clinic?.contexts.length)))
                .filter((d, index, list) => d && list.findIndex(other => other?.label === d.label) === index)
                .map(d => d && button(d.label, () => { onClose(); d.open(); }))}
              {turn.answer.choices.map(g => button(g.question, () => { void send(g.question, 'choice'); }, busy))}
              {['unknown','unavailable'].includes(turn.answer.kind) && button('Solicitar ayuda', support)}
            </View>}
            {turn.error && <View style={s.answer}><AnswerText text={turn.error} alert />
              {i === turns.length - 1 && button('Reintentar', () => { void send(turn.question, 'retry'); }, busy)}
              {button('Solicitar ayuda', support)}</View>}
          </View>)}
          {busy && <ActivityIndicator accessibilityLabel="Preparando tu respuesta" color={theme.primary}/>}
        </ScrollView>
        <View style={[s.footer, { borderTopColor: theme.border }]}>
          <Text accessibilityLiveRegion="polite" style={{ color: theme.textSecondary, fontSize: 13, lineHeight: 18 }}>
            {privacy.local ? 'HERA responde sin usar OpenAI.' : 'La IA de OpenAI puede recibir tu pregunta para elegir una guía.'}
            {' No incluyas datos personales ni clínicos.'}
          </Text>
          <View style={s.mode}>
            <Pressable accessibilityRole="button" style={s.privacyLink} onPress={() => setShowPrivacy(true)}>
              <Text style={{ color: theme.primary, fontFamily: theme.fontSansSemiBold }}>Privacidad del chat</Text>
            </Pressable>
            <View style={s.toggle}>
              <Text style={{ color: theme.textPrimary, fontFamily: theme.fontSansSemiBold }}>Solo HERA</Text>
              <Switch accessibilityLabel="Solo HERA" disabled={busy || privacy.disabled || privacy.failed} value={privacy.local}
                onValueChange={value => { void privacy.save(value); }} trackColor={{ false: theme.textMuted, true: theme.actionPrimary }}
                ios_backgroundColor={theme.borderStrong} thumbColor={theme.bgCard} {...(Platform.OS === 'web' ? { activeThumbColor: theme.bgCard } : {})} />
            </View>
          </View>
          {privacy.failed && <>
            <Text accessibilityRole="alert" style={{ color: theme.error, fontSize: 13 }}>
              Usaremos solo HERA en este chat. No pudimos confirmar la preferencia en los demás dispositivos.
            </Text>
            {button('Guardar Solo HERA en mi cuenta', () => { void privacy.save(true); }, busy || privacy.disabled)}
          </>}
          <View style={[s.compose, { borderColor: inputFocused ? theme.focus : theme.border, backgroundColor: theme.bgMuted }]}>
            <TextInput ref={inputRef} value={draft} onChangeText={setDraft} maxLength={600} accessibilityLabel="Pregunta para el Asistente HERA"
              onFocus={() => setInputFocused(true)} onBlur={() => setInputFocused(false)}
              placeholder="Escribe una pregunta…" placeholderTextColor={theme.textMuted} returnKeyType="send" onSubmitEditing={() => { void send(draft); }}
              style={[s.input, Platform.OS === 'web' && { outlineStyle: 'solid', outlineWidth: 0 }, { color: theme.textPrimary, fontFamily: theme.fontSans }]} />
            <Pressable accessibilityRole="button" accessibilityLabel="Enviar pregunta" disabled={busy || !canSend(draft)}
              onPress={() => { void send(draft); }} style={[s.send, { backgroundColor: theme.actionPrimary, opacity: busy || !canSend(draft) ? .5 : 1 }]}>
              <Ionicons name="arrow-up" size={20} color={theme.actionPrimaryText}/></Pressable>
          </View>
        </View>
        </>}
      </View>
    </KeyboardAvoidingView>
  </Modal>;
}
const s = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  sheet: { width: '100%', maxWidth: 570, borderWidth: 1, borderRadius: 18, overflow: 'hidden', flexShrink: 1 },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingVertical: 8, borderBottomWidth: 1 },
  title: { flex: 1, fontSize: 23 }, icon: { padding: 10 }, thread: { flex: 1 },
  content: { padding: 20, gap: 12 }, intro: { fontSize: 22 }, turn: { gap: 14 }, answer: { gap: 9 }, body: { fontSize: 16, lineHeight: 24 },
  bubble: { alignSelf: 'flex-end', maxWidth: '90%', paddingVertical: 10, paddingHorizontal: 14, borderRadius: 12 },
  link: { alignSelf: 'flex-start', borderRadius: 9, paddingVertical: 10, paddingHorizontal: 13 },
  footer: { paddingHorizontal: 16, paddingVertical: 12, gap: 7, borderTopWidth: 1 },
  mode: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' },
  toggle: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  privacyLink: { minHeight: 40, justifyContent: 'center', alignSelf: 'flex-start' },
  compose: { flexDirection: 'row', alignItems: 'center', borderRadius: 13, borderWidth: 1, padding: 4 },
  input: { flex: 1, minWidth: 0, paddingHorizontal: 10, paddingVertical: 9, fontSize: 16 }, send: { padding: 10, borderRadius: 10 },
});
