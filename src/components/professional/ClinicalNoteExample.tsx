import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useTheme } from "../../contexts/ThemeContext";
import type { ClinicalNoteAction } from "../../services/clinicalService";
import { Button } from "../common";
import { NoteComparison, NoteOptions } from "./ClinicalNoteReview";

// A self-contained walkthrough for local development. No record, patient text,
// clinical token, service or callback that could insert a sample into a note.
const examples = {
  organize: {
    original: "Dos salidas. No hizo el registro. Quizá lo retome el jueves.",
    draft: "Evolución\nDos salidas.\n\nActividades\nNo hizo el registro.\n\nPendiente\nQuizá lo retome el jueves.",
  },
  rewrite: {
    original: "Ayer le costo un poco decirlo y al final pues lo dijo. Lo que no sabe es si va a volver a intentarlo.",
    draft: "Ayer le costó un poco decirlo y al final lo dijo. Lo que no sabe es si va a volver a intentarlo.",
  },
  proofread: {
    original: "se a revisado el registro. no hay acuerdo todavia.",
    draft: "Se ha revisado el registro. No hay acuerdo todavía.",
  },
};

export function ClinicalNoteExample({ onExit }: { onExit: () => void }) {
  const { theme } = useTheme();
  const [action, setAction] = useState<ClinicalNoteAction>("organize");
  const [draft, setDraft] = useState<string | null>(null);
  const [applied, setApplied] = useState(false);
  const source = examples[action];
  const text = { color: theme.textPrimary, fontFamily: theme.fontSans, fontSize: 14, lineHeight: 21 };
  const reviewing = draft !== null && !applied;
  const original = (
    <Text selectable style={[text, styles.source, { backgroundColor: theme.bgMuted }, reviewing && { flexGrow: 1 }]}>
      {applied ? draft : source.original}
    </Text>
  );
  return (
    <View style={styles.stack}>
      <Text style={text}>El Asistente HERA está desactivado en esta ficha. Este ejemplo usa textos ficticios y respuestas preparadas. Tu nota queda intacta.</Text>
      {reviewing ? (
        <NoteComparison example text={draft} original={action === "organize" ? undefined : source.original}
          onEdit={setDraft} onDiscard={() => setDraft(null)}
          onApply={() => setApplied(true)}>{original}</NoteComparison>
      ) : (
        <>
          <Text style={[text, { fontFamily: theme.fontSansSemiBold }]}>
            {applied ? "Ejemplo actualizado" : "Apuntes de ejemplo"}
          </Text>
          {original}
          {applied ? (
            <Button size="small" variant="outline" onPress={() => { setDraft(null); setApplied(false); }}>Deshacer</Button>
          ) : (
            <NoteOptions action={action} select={setAction}>
              <Button size="small" style={{ alignSelf: "flex-end" }} onPress={() => setDraft(source.draft)}>
                Ver borrador de ejemplo
              </Button>
            </NoteOptions>
          )}
        </>
      )}
      <Button size="small" variant="ghost" onPress={onExit}>Volver a mi nota</Button>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 12 },
  source: { padding: 12, borderRadius: 12 },
});
