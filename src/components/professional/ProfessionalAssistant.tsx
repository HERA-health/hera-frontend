import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import type { AppNavigationProp } from '../../constants/types';
import { useTheme } from '../../contexts/ThemeContext';
import { useOptionalProfessionalClinicWorkspace } from '../../contexts/ProfessionalClinicWorkspaceContext';
import { navigateProfessionalSection } from '../../navigation/professionalNavigation';
import type { AssistantAnswer } from '../../services/professionalAssistantService';
import { assistantDestination } from './AssistantDestinations';
import { AssistantSession, AssistantSessionProvider } from './AssistantSession';

const suggestions = ['¿Cómo creo un nuevo paciente?', '¿Cómo bloqueo vacaciones?', '¿Cómo cambio el precio de una sesión?'];
const canSend = (value: string) => value.trim().length >= 2 || /^\d$/.test(value.trim());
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
  if (!name || answer.sources.length || answer.facts || answer.protected) return answer.text;
  // Only a standalone acknowledgement from Luna, possibly followed by an emoji.
  const thanksOnly = answer.kind === 'generated' && /^¡De nada![^\p{L}\p{N}]*$/u.test(answer.text);
  if (answer.kind !== 'guides' && !thanksOnly) return answer.text;
  return answer.text.replace(/^¡De nada(?=!)/, '¡De nada, ' + name);
}

interface AssistantProps {
  route: string; navigation: AppNavigationProp; onClose: () => void; displayName: string | undefined;
}

export function ProfessionalAssistant(props: AssistantProps) {
  const session = React.useContext(AssistantSession);
  if (!session) return <AssistantSessionProvider><ProfessionalAssistant {...props} /></AssistantSessionProvider>;
  return <AssistantDialog {...props} session={session} />;
}

function AssistantDialog({ route, navigation, onClose, displayName, session }: AssistantProps & {
  session: NonNullable<React.ContextType<typeof AssistantSession>>;
}) {
  const { theme } = useTheme();
  const clinic = useOptionalProfessionalClinicWorkspace();
  const { width, height } = useWindowDimensions();
  const compact = width < 600;
  const name = firstName(displayName);
  const { turns, draft, setDraft, busy, reset, cancel, queueFull } = session;
  const [inputFocused, setInputFocused] = useState(false);
  const scroll = useRef<ScrollView>(null);
  const inputRef = useRef<TextInput>(null);
  const scrolled = useRef<typeof turns | null>(null);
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
  const send = (value: string, origin: 'composer' | 'choice' | 'retry' = 'composer') => {
    if (canSend(value)) session.send(value, route, origin);
  };
  const button = (label: string, onPress: () => void, disabled = false) => (
    <Pressable key={label} accessibilityRole="button" disabled={disabled} onPress={onPress}
      style={({ pressed }) => [s.link, { backgroundColor: pressed ? theme.primaryAlpha12 : theme.bgMuted }]}>
      <Text style={{ color: theme.textPrimary, fontFamily: theme.fontSansSemiBold }}>{label}</Text>
    </Pressable>
  );
  const support = () => { onClose(); navigateProfessionalSection(navigation, 'ProfessionalHelp', { section: 'help' }); };
  const actions = (answer: AssistantAnswer) => {
    const ids = answer.topicId ? [answer.topicId] : answer.sources.map(g => g.id);
    const destinations = ids.map(id => assistantDestination(id, navigation, Boolean(clinic?.hasActiveCareLink || clinic?.contexts.length)));
    const links = new Map<string, () => void>();
    for (const destination of destinations) {
      if (destination) links.set(destination.label, () => { onClose(); destination.open(); });
    }
    if (answer.kind === 'unknown' || answer.kind === 'unavailable') links.set('Solicitar ayuda', support);
    return Array.from(links, ([label, open]) => button(label, open));
  };
  return <Modal visible transparent animationType={Platform.OS === 'web' ? 'none' : 'fade'} onRequestClose={onClose} onShow={() => { if (Platform.OS === 'web' && !compact) inputRef.current?.focus(); }}>
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={[s.backdrop, { backgroundColor: theme.overlay, padding: compact ? 8 : 24 }]}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Minimizar conversación" />
      <View accessibilityViewIsModal style={[s.sheet, { height: Math.min(640, height * .88), backgroundColor: theme.bgCard, borderColor: theme.border }]}>
        <View style={[s.heading, compact && { gap: 4, paddingHorizontal: 8 }, { borderBottomColor: theme.border }]}>
          {width >= 360 && <Ionicons name="sparkles-outline" size={23} color={theme.primary} />}
          <Text accessibilityRole="header" style={[s.title, compact && { fontSize: 18 }, { color: theme.textPrimary, fontFamily: theme.fontDisplay }]}>Asistente HERA</Text>
          <Pressable accessibilityRole="button" onPress={support} style={s.icon}>
            <Text style={{ color: theme.textSecondary, fontFamily: theme.fontSansSemiBold }}>Soporte</Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Minimizar el Asistente HERA" onPress={onClose} style={s.icon}><Ionicons name="remove" size={22} color={theme.textSecondary}/></Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Cerrar el Asistente HERA" accessibilityHint="Termina y borra la conversación" onPress={() => { reset(); onClose(); }} style={s.icon}><Ionicons name="close" size={22} color={theme.textSecondary}/></Pressable>
        </View>
        <ScrollView ref={scroll} style={s.thread} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled"
          onContentSizeChange={() => {
            // Opening an older guide should not jump to the most recent response.
            if (turns.length && scrolled.current !== turns) scroll.current?.scrollToEnd({ animated: false });
            scrolled.current = turns;
          }}>
          {!turns.length && <><Text style={[s.intro, { color: theme.textPrimary, fontFamily: theme.fontHeading }]}>{name ? '¡Hola, ' + name + '!' : '¡Hola!'} ¿En qué puedo ayudarte hoy?</Text>
            <Text style={{ color: theme.textSecondary }}>Soy el asistente de IA de HERA.</Text>
            <Text style={{ color: theme.textSecondary, fontFamily: theme.fontSans }}>Evita datos clínicos o personales. Con IA se pueden compartir tu pregunta y hasta diez mensajes recientes con OpenAI. Minimiza para continuar o cierra para borrar el chat.</Text>
            {suggestions.map(q => button(q, () => { void send(q, 'choice'); }))}</>}
          {!!turns.length && <Pressable accessibilityRole="button" onPress={reset}>
            <Text style={{ color: theme.primary, fontFamily: theme.fontSansSemiBold }}>Nueva conversación</Text>
          </Pressable>}
          {turns.map((turn, i) => <View key={turn.id} style={s.turn}>
            <View style={[s.bubble, { backgroundColor: theme.primaryAlpha12 }]}><Text style={{ color: theme.textPrimary }}>{turn.question}</Text></View>
            {turn.answer && <View accessibilityLiveRegion="polite" style={s.answer}>
              {!!labels[turn.answer.kind] && <Text style={{ color: theme.textSecondary, fontFamily: theme.fontSans, fontSize: 13 }}>{labels[turn.answer.kind]}</Text>}
              {turn.answer.facts && <View style={s.answer}>
                <Text style={{ color: theme.textSecondary, fontFamily: theme.fontSansSemiBold }}>Datos de HERA</Text>
                <AnswerText text={turn.answer.facts} />
              </View>}
              <AnswerText text={personalText(turn.answer, name)} />
              {turn.answer.protected && turn.answer.kind !== 'privacy' && <Text style={{ color: theme.textSecondary }}>Resuelto en HERA sin enviar esta consulta a la IA.</Text>}
              <ReviewedSteps sources={turn.answer.sources.filter(g => g.answer !== turn.answer?.text)} />
              {actions(turn.answer)}
              {turn.answer.choices.map(g => button(g.question, () => { void send(g.question, 'choice'); }, busy))}
            </View>}
            {turn.error && <View style={s.answer}><AnswerText text={turn.error} alert />
              {i === turns.length - 1 && button('Reintentar', () => { void send(turn.question, 'retry'); }, busy)}
              {button('Solicitar ayuda', support)}</View>}
          </View>)}
          {busy && <View style={s.answer}>
            <ActivityIndicator accessibilityLabel="Preparando tu respuesta" color={theme.primary}/>
            {button('Cancelar envío', cancel)}
          </View>}
        </ScrollView>
        <View style={[s.footer, { borderTopColor: theme.border }]}>
          <View style={[s.compose, { borderColor: inputFocused ? theme.focus : theme.border, backgroundColor: theme.bgMuted }]}>
            <TextInput ref={inputRef} value={draft} onChangeText={setDraft} maxLength={600} accessibilityLabel="Pregunta para el Asistente HERA"
              onFocus={() => setInputFocused(true)} onBlur={() => setInputFocused(false)}
              placeholder="Escribe una pregunta…" placeholderTextColor={theme.textMuted} returnKeyType="send" submitBehavior="submit" onSubmitEditing={() => { void send(draft); }}
              style={[s.input, Platform.OS === 'web' && { outlineStyle: 'solid', outlineWidth: 0 }, { color: theme.textPrimary, fontFamily: theme.fontSans }]} />
            <Pressable accessibilityRole="button" accessibilityLabel="Enviar pregunta" disabled={queueFull || !canSend(draft)}
              onPress={() => { void send(draft); }} style={[s.send, { backgroundColor: theme.actionPrimary, opacity: queueFull || !canSend(draft) ? .5 : 1 }]}>
              <Ionicons name="arrow-up" size={20} color={theme.actionPrimaryText}/></Pressable>
          </View>
        </View>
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
  footer: { paddingHorizontal: 16, paddingVertical: 12, borderTopWidth: 1 },
  compose: { flexDirection: 'row', alignItems: 'center', borderRadius: 13, borderWidth: 1, padding: 4 },
  input: { flex: 1, minWidth: 0, paddingHorizontal: 10, paddingVertical: 9, fontSize: 16 }, send: { padding: 10, borderRadius: 10 },
});
