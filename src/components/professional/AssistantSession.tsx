import React, { useEffect, useRef, useState } from 'react';
import { isAxiosError } from 'axios';
import { askAssistant, type AssistantAnswer } from '../../services/professionalAssistantService';
import { useAssistantPrivacy } from './useAssistantPrivacy';

interface Turn {
  id: number;
  question: string;
  answer?: AssistantAnswer;
  error?: string;
  localOnly?: boolean;
}
type Pending = Pick<Turn, 'id' | 'question' | 'localOnly'> & { route: string };

function useSession() {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const nextId = useRef(0);
  const completed = useRef<Turn[]>([]);
  const pending = useRef<Pending[]>([]);
  const active = useRef<AbortController | null>(null);
  const getInterpretation = useAssistantPrivacy();
  const refresh = () => setTurns([...completed.current, ...pending.current.map(({ id, question }) => ({ id, question }))]);
  const cancel = () => {
    active.current?.abort();
    active.current = null;
    pending.current = [];
    setBusy(false);
    refresh();
  };
  const reset = () => {
    completed.current = [];
    cancel();
    setDraft('');
  };

  useEffect(() => () => active.current?.abort(), []);
  useEffect(() => {
    if (!turns.length && !draft) return;
    const timer = setTimeout(reset, 30 * 60 * 1000);
    return () => clearTimeout(timer);
  }, [turns, draft]);

  const processQueue = async () => {
    if (active.current) return;
    setBusy(true);
    while (pending.current.length) {
      const { id, question, route, localOnly } = pending.current[0];
      const controller = new AbortController();
      active.current = controller;
      const before = completed.current;
      const latest = before.at(-1)?.answer;
      const previous = latest?.topicId ? [latest.topicId] : latest ? [...latest.sources, ...latest.choices].slice(0, 3).map(g => g.id) : [];
      const interpretation = localOnly ? 'local' : await getInterpretation();
      if (controller.signal.aborted) return;
      // Only a contiguous suffix explicitly returned for reuse can leave this device.
      const context: NonNullable<AssistantAnswer['exchange']>[] = [];
      if (interpretation === 'openai-v2') {
        for (const turn of before.slice(-5).reverse()) {
          if (!turn.answer?.exchange || turn.answer.protected || turn.localOnly) break;
          context.unshift(turn.answer.exchange);
        }
      }
      let result: Turn;
      try {
        // A missing history is different from a new chat. Never include the reason or the omitted turn.
        const missingHistory = before.length > 0 && !context.length && !previous.length;
        const answer = await askAssistant(question, previous, route, controller.signal, latest?.kind === 'clarify',
          latest?.memory, interpretation, missingHistory ? null : context);
        const hidden = answer.protected || answer.kind === 'privacy';
        result = { id, question: hidden ? 'Consulta con datos privados' : question, answer, localOnly: hidden || interpretation === 'local' };
      } catch (error) {
        const status = isAxiosError(error) ? error.response?.status : undefined;
        const message = status === 429 ? 'Has enviado varias preguntas seguidas. Espera un minuto y vuelve a intentarlo.'
          : status === 404 ? 'Ahora mismo no puedes abrir el Asistente HERA desde esta cuenta. Si necesitas ayuda, contacta con **Soporte**.'
          : 'Tu pregunta no ha recibido respuesta. Puedes volver a intentarlo o pulsar «**Solicitar ayuda**».';
        result = { id, question, error: message, localOnly: interpretation === 'local' };
      }
      if (controller.signal.aborted) return;
      completed.current = [...before.slice(-19), result];
      pending.current.shift();
      refresh();
    }
    active.current = null;
    setBusy(false);
  };

  const send = (question: string, route: string, origin: 'composer' | 'choice' | 'retry') => {
    if (pending.current.at(-1)?.question === question || pending.current.length >= 5) return;
    if (origin === 'retry' && (active.current || !completed.current.at(-1)?.error)) return;
    const retry = origin === 'retry' ? completed.current.pop() : undefined;
    pending.current.push({ id: nextId.current++, question, route, localOnly: retry?.localOnly });
    if (origin === 'composer') setDraft('');
    refresh();
    void processQueue();
  };
  return { turns, draft, setDraft, busy, send, reset, cancel, queueFull: pending.current.length >= 5 };
}

export const AssistantSession = React.createContext<ReturnType<typeof useSession> | null>(null);

export function AssistantSessionProvider({ children }: { children: React.ReactNode }) {
  const session = useSession();
  return <AssistantSession.Provider value={session}>{children}</AssistantSession.Provider>;
}
