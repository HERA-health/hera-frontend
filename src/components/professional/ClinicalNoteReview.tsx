import React, { useLayoutEffect, useRef, useState } from "react";
import { ActivityIndicator, Linking, Platform, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { diffWordsWithSpace } from "diff";
import { getErrorCode } from "../../constants/errors";
import { spacing } from "../../constants/colors";
import { useTheme } from "../../contexts/ThemeContext";
import { requestClinicalNoteDraft, type ClinicalNoteAction } from "../../services/clinicalService";
import { Button } from "../common";
import { FieldSuffix } from "../common/OptionalFieldSuffix";

interface Context {
  enabled: boolean;
  clientId: string;
  token: string;
  sessionId: string;
  noteId?: string;
  version?: string;
  content: string;
  onChange: (value: string) => void;
  onError: (error: unknown) => void;
}

type Review =
  | { kind: "idle" | "options" | "pending" | "unchanged" }
  | { kind: "error"; message: string }
  | { kind: "review"; text: string }
  | { kind: "applied"; original: string };

function draftErrorMessage(code?: string) {
  switch (code) {
    case "CLINICAL_AI_REJECTED":
      return "El Asistente HERA ha descartado el borrador porque no pudo comprobar que respetara tus apuntes. El original sigue intacto. Puedes aclarar las frases o seguir editando a mano.";
    case "CLINICAL_AI_LIMIT":
      return "Se ha alcanzado el límite del Asistente HERA. Puedes seguir escribiendo y guardar la nota.";
    case "CLINICAL_AI_TIMEOUT":
      return "El Asistente HERA ha tardado demasiado. Tus apuntes siguen aquí.";
    default:
      return "El Asistente HERA no ha podido preparar el borrador. Tus apuntes siguen aquí.";
  }
}

export function useClinicalNoteReview(context: Context) {
  const { enabled, clientId, token, noteId, version, sessionId, content } = context;
  const tooLong = content.trim().length > 10000;
  const [state, setState] = useState<Review>({ kind: "idle" });
  const [action, setAction] = useState<ClinicalNoteAction>("organize");
  const editor = useRef<TextInput>(null);
  const request = useRef<AbortController | null>(null);
  const invalidate = () => {
    request.current?.abort();
    request.current = null;
  };
  useLayoutEffect(() => {
    setState({ kind: "idle" });
    return invalidate;
  }, [enabled, clientId, token, noteId, version, sessionId]);

  function reset() {
    invalidate();
    if (state.kind !== "idle") setState({ kind: "idle" });
  }

  function changeContent(value: string) {
    // When opened on an empty note, the options stay visible as the first text is entered.
    if (state.kind !== "options") reset();
    context.onChange(value);
  }

  async function generate() {
    if (!enabled || request.current || tooLong || !content.trim() || (noteId && !version)) return;
    const controller = new AbortController();
    request.current = controller;
    setState({ kind: "pending" });
    try {
      const input = { action, content, ...(sessionId ? { sessionId } : {}) };
      const text = await requestClinicalNoteDraft(clientId, token,
        noteId && version ? { ...input, noteId, expectedUpdatedAt: version } : input, controller.signal);
      // The transport can complete even after abort. Only this editor's current attempt may publish a result.
      if (request.current === controller) {
        if (text.trim() === content.trim()) {
          setState({ kind: "unchanged" });
          editor.current?.focus();
        } else setState({ kind: "review", text });
      }
    } catch (error) {
      if (request.current !== controller) return;
      const code = getErrorCode(error);
      if (["CLINICAL_VERSION_CONFLICT", "CLINICAL_UNLOCK_REQUIRED", "CLINICAL_DPA_REQUIRED",
        "CLINICAL_AI_DENIED", "CLINICAL_RECORD_NOT_FOUND"].includes(code ?? "")) context.onError(error);
      setState({ kind: "error", message: draftErrorMessage(code) });
    } finally {
      if (request.current === controller) request.current = null;
    }
  }

  function discard() {
    reset();
    editor.current?.focus();
  }

  function apply() {
    if (enabled && state.kind === "review" && state.text.trim() && state.text.length <= 10000) {
      setState({ kind: "applied", original: content });
      context.onChange(state.text);
      editor.current?.focus();
    }
  }

  function undo() {
    if (state.kind !== "applied") return;
    context.onChange(state.original);
    discard();
  }

  return { enabled, state, setState, editor, action, setAction, reset, changeContent, discard, generate, apply, undo, content, tooLong };
}

const operations = [
  ["organize", "Organizar por apartados", "list-outline"],
  ["rewrite", "Mejorar redacción", "create-outline"],
  ["proofread", "Corregir ortografía", "checkmark-done-outline"],
] as const;

export function ClinicalNoteHeading({ onOpen, example = false }: { onOpen?: () => void; example?: boolean }) {
  const { theme } = useTheme();
  const label = __DEV__ && example ? "Asistente HERA · Ver ejemplo" : "Organizar con el Asistente HERA";
  return (
    <View style={styles.heading}>
      <Text style={{ color: theme.textPrimary, fontFamily: theme.fontSansSemiBold, fontSize: 14 }}>
        Contenido de la nota<FieldSuffix>obligatorio</FieldSuffix>
      </Text>
      {onOpen && (
        <Button size="small" variant="ghost" onPress={onOpen}
          accessibilityLabel={label}
          style={{ backgroundColor: theme.primaryMuted, borderColor: theme.primaryAlpha20, minHeight: 40 }}
          icon={<Ionicons name="sparkles-outline" size={18} color={theme.primary} />}>
          {label}
        </Button>
      )}
    </View>
  );
}

export function NoteOptions({ action, select, children }: React.PropsWithChildren<{
  action: ClinicalNoteAction;
  select: (action: ClinicalNoteAction) => void;
}>) {
  const { theme } = useTheme();
  return (
    <View style={[styles.options, { backgroundColor: theme.primaryAlpha12, borderColor: theme.primaryAlpha20 }]}>
      <View style={styles.line}>
        <Ionicons name="sparkles-outline" size={19} color={theme.primary} />
        <Text style={{ flexShrink: 1, color: theme.textPrimary, fontFamily: theme.fontSansSemiBold, fontSize: 15 }}>
          ¿Qué quieres hacer con el Asistente HERA?
        </Text>
      </View>
      <View accessibilityRole="radiogroup" accessibilityLabel="Opciones del Asistente HERA" style={styles.choices}>
        {operations.map(([value, name, icon]) => {
          const selected = action === value;
          return (
            <Pressable key={value} onPress={() => select(value)} accessibilityRole="radio"
              accessibilityLabel={name} accessibilityState={{ checked: selected }} aria-checked={selected}
              style={({ pressed }) => [styles.choice, {
                backgroundColor: pressed ? theme.primaryAlpha20 : theme.bgCard,
                borderColor: selected ? theme.primary : theme.border, borderWidth: selected ? 2 : 1,
              }]}>
              <Ionicons name={icon} color={selected ? theme.primary : theme.textSecondary} size={17} />
              <Text style={[styles.copy, { flexShrink: 1, color: selected ? theme.primary : theme.textPrimary,
                fontFamily: selected ? theme.fontSansSemiBold : theme.fontSans }]}>{name}</Text>
              {selected && <Ionicons name="checkmark-circle" size={16} color={theme.primary} />}
            </Pressable>
          );
        })}
      </View>
      {children}
    </View>
  );
}

function ProposalField({ text, onEdit }: { text: string; onEdit: (text: string) => void }) {
  const { theme } = useTheme();
  const [contentHeight, setContentHeight] = useState(0);
  const height = Math.min(320, Math.max(180, Math.ceil(contentHeight) + 2));
  return (
    <View style={styles.column}>
      <View style={styles.line}>
        <Ionicons name="sparkles-outline" size={18} color={theme.primary} />
        <Text style={{ fontSize: 14, fontFamily: theme.fontSansSemiBold, color: theme.primary }}>Borrador del Asistente HERA</Text>
      </View>
      <TextInput accessibilityLabel="Borrador editable" autoFocus multiline value={text} onChangeText={onEdit}
        onContentSizeChange={({ nativeEvent }) => setContentHeight(nativeEvent.contentSize.height)}
        style={[styles.result, { height, borderColor: theme.primary, color: theme.textPrimary,
          backgroundColor: theme.primaryAlpha12, fontFamily: theme.fontSans }]} />
      {contentHeight > height && (
        <Text style={[styles.copy, { color: theme.primary, fontFamily: theme.fontSans }]}>
          Desplázate dentro del borrador para revisar todo el texto.
        </Text>
      )}
    </View>
  );
}

function NoteChanges({ original, draft }: { original: string; draft: string }) {
  const { theme } = useTheme();
  const [expanded, setExpanded] = useState(false);
  const changes = React.useMemo(() => expanded
    ? diffWordsWithSpace(original, draft, { maxEditLength: 300 })
    : undefined, [expanded, original, draft]);
  const copy = [styles.copy, { color: theme.textSecondary, fontFamily: theme.fontSans }];
  return (
    <View>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded }}
        accessibilityLabel={expanded ? "Ocultar cambios" : "Ver cambios"}
        onPress={() => setExpanded(value => !value)} style={styles.showChanges}>
        <Ionicons name={expanded ? "chevron-up" : "chevron-down"} size={16} color={theme.primary} />
        <Text style={{ color: theme.primary, fontFamily: theme.fontSansSemiBold, fontSize: 14 }}>
          {expanded ? "Ocultar cambios" : "Ver cambios"}
        </Text>
      </Pressable>
      {expanded && (!changes ? (
        <Text style={copy}>Hay demasiados cambios para resaltarlos. Compara los dos textos de arriba.</Text>
      ) : (
        <View style={{ gap: spacing.sm }}>
          <Text style={copy}>
            <Text style={{ color: theme.error, textDecorationLine: "line-through" }}>Texto eliminado</Text>
            {"    "}
            <Text style={{ color: theme.primary, textDecorationLine: "underline", fontFamily: theme.fontSansSemiBold }}>Texto añadido</Text>
          </Text>
          <Text selectable style={{ color: theme.textPrimary, fontFamily: theme.fontSans, fontSize: 14, lineHeight: 23 }}
            accessibilityLabel={changes.map(part => part.removed ? ` Se elimina «${part.value}». `
              : part.added ? ` Se añade «${part.value}». ` : part.value).join("")}>
            {changes.map((part, index) => (
              <React.Fragment key={index}>
                {part.added && changes[index - 1]?.removed ? " " : null}
                <Text style={part.removed ? { color: theme.error, textDecorationLine: "line-through", backgroundColor: theme.errorBg }
                  : part.added ? { color: theme.primary, backgroundColor: theme.primaryAlpha12, textDecorationLine: "underline", fontFamily: theme.fontSansSemiBold }
                  : undefined}>{part.value}</Text>
              </React.Fragment>
            ))}
          </Text>
        </View>
      ))}
    </View>
  );
}

// Keep the original field mounted across every state so switching to and from
// comparison never moves the caret or interrupts typing in the original.
export function NoteComparison({ children, text, original, onEdit, onDiscard, onApply, onOpen, example = false }: React.PropsWithChildren<{
  text: string | null;
  original?: string;
  onEdit: (text: string) => void;
  onDiscard: () => void;
  onApply: () => void;
  onOpen?: () => void;
  example?: boolean;
}>) {
  const { theme } = useTheme();
  const invalid = !text?.trim() || text.length > 10000;
  return (
    <>
      <View style={styles.columns}>
        <View style={styles.column}>
          {text === null ? <ClinicalNoteHeading onOpen={onOpen} /> : (
            <View style={styles.line}>
              <Text style={{ color: theme.textPrimary, fontFamily: theme.fontSansSemiBold, fontSize: 14 }}>Apuntes originales</Text>
            </View>
          )}
          {children}
          {text !== null && !example && (
            <Text style={[styles.copy, { color: theme.textSecondary, fontFamily: theme.fontSans }]}>
              Si editas el original, se descartará el borrador.
            </Text>
          )}
        </View>
        {text !== null && <ProposalField text={text} onEdit={onEdit} />}
      </View>
      {text !== null && (
        <>
          {original && !invalid && original !== text && <NoteChanges original={original} draft={text} />}
          <Text accessibilityLiveRegion="polite" style={[styles.copy, {
            color: invalid ? theme.error : theme.textSecondary, fontFamily: theme.fontSans,
          }]}>
            {text.length > 10000 ? "Acorta el borrador a 10.000 caracteres para aplicarlo."
              : !text.trim() ? "El borrador está vacío. Escribe algo para poder aplicarlo."
              : original
                ? "Algunas frases pueden quedar sin editar. Revisa las cifras, las fechas, las negaciones y quién dijo cada cosa."
                : "Edita el borrador si lo necesitas. Comprueba cifras, fechas, negaciones y quién dijo cada cosa."}
          </Text>
          <View style={styles.actions}>
            <Button size="small" variant="ghost" onPress={onDiscard}>Descartar</Button>
            <Button size="small" disabled={invalid} onPress={onApply}>
              {__DEV__ && example ? "Aplicar al ejemplo" : "Aplicar borrador"}
            </Button>
          </View>
        </>
      )}
    </>
  );
}

const privacyUrl = "https://www.health-hera.com/legal/hera-ia";

function NotePrivacyLink() {
  const { theme } = useTheme();
  const [failed, setFailed] = useState(false);
  const open = async () => {
    try {
      if (Platform.OS === "web") window.open(privacyUrl, "_blank", "noopener,noreferrer");
      else await Linking.openURL(privacyUrl);
    } catch {
      setFailed(true);
    }
  };
  return (
    <Text accessibilityRole="link" onPress={open} selectable={failed}
      style={[styles.copy, { color: theme.primary, fontFamily: theme.fontSans, textDecorationLine: "underline" }]}>
      {failed ? privacyUrl : "Cómo se trata el texto de la nota"}
    </Text>
  );
}

export function ClinicalNoteReview({ review, children }: React.PropsWithChildren<{
  review: ReturnType<typeof useClinicalNoteReview>;
}>) {
  const { theme } = useTheme();
  const { state, setState, action, setAction, discard } = review;
  const copy = [styles.copy, { color: theme.textPrimary, fontFamily: theme.fontSans }];
  return (
    <>
      <NoteComparison text={state.kind === "review" ? state.text : null}
        original={action === "organize" ? undefined : review.content}
        onEdit={text => setState({ kind: "review", text })} onApply={review.apply} onDiscard={discard}
        onOpen={state.kind === "idle" || state.kind === "unchanged" ? () => {
          setState({ kind: "options" });
          if (!review.content.trim()) review.editor.current?.focus();
        } : undefined}>
        {children}
      </NoteComparison>
      {state.kind === "unchanged" && (
        <Text accessibilityLiveRegion="polite" style={copy}>
          El Asistente HERA no propone cambios. Puedes seguir editando o guardar la nota.
        </Text>
      )}
      {(state.kind === "options" || state.kind === "error") && (
        <NoteOptions action={action} select={setAction}>
          <NotePrivacyLink />
          {!review.content.trim() && <Text style={copy}>Escribe tus apuntes arriba para generar el borrador.</Text>}
          {state.kind === "error" && <Text accessibilityRole="alert" style={[copy, { color: theme.error }]}>{state.message}</Text>}
          <View style={styles.actions}>
            <Button size="small" variant="ghost" onPress={discard}>Volver al editor</Button>
            <Button size="small" disabled={review.tooLong || !review.content.trim()} onPress={() => void review.generate()}>
              {state.kind === "error" ? "Reintentar" : "Generar borrador"}
            </Button>
          </View>
        </NoteOptions>
      )}
      {state.kind === "pending" && (
        <View style={[styles.feedback, { backgroundColor: theme.primaryMuted }]}>
          <ActivityIndicator size="small" color={theme.primary} />
          <Text accessibilityLiveRegion="polite" style={[...copy, styles.status]}>El Asistente HERA está preparando el borrador…</Text>
          <Button size="small" variant="ghost" onPress={discard}>Cancelar generación</Button>
        </View>
      )}
      {state.kind === "applied" && (
        <View style={[styles.feedback, { backgroundColor: theme.successBg }]}>
          <Ionicons name="checkmark-circle-outline" size={20} color={theme.success} />
          <Text accessibilityLiveRegion="polite" style={[...copy, styles.status]}>
            Borrador aplicado. Pulsa Guardar nota para conservarlo.
          </Text>
          <Button size="small" variant="ghost" onPress={review.undo}>Deshacer</Button>
        </View>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  heading: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", justifyContent: "space-between", gap: 6 },
  line: { minHeight: 22, flexDirection: "row", alignItems: "center", gap: 6 },
  showChanges: { minHeight: 44, alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 6 },
  columns: { flexDirection: "row", flexWrap: "wrap", alignItems: "stretch", gap: 14 },
  column: { flexBasis: 280, minWidth: 0, flexGrow: 1, flexShrink: 1, gap: spacing.sm },
  result: { borderRadius: 12, borderWidth: 1, padding: 12, fontSize: 14, lineHeight: 21, textAlignVertical: "top" },
  options: { borderWidth: 1, borderRadius: 14, padding: 14, gap: 12 },
  choices: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  choice: { flexDirection: "row", minHeight: 46, gap: 6, alignItems: "center", justifyContent: "center",
    borderRadius: 10, paddingHorizontal: 8, paddingVertical: 6, flexBasis: 185, flexGrow: 1, flexShrink: 1 },
  feedback: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", padding: 10, gap: 8, borderRadius: 12 },
  status: { flexGrow: 1, flexShrink: 1, flexBasis: 180 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, justifyContent: "flex-end" },
  copy: { fontSize: 13, lineHeight: 19 },
});
