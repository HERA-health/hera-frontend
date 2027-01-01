import { ProfessionalEmail } from './ProfessionalIdentity';
import React, { useState } from 'react';
import { Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useTheme } from '../../contexts/ThemeContext';
import { getProfessionalTypeLabel } from '../../constants/professionalTypes';
import { ReferralCard as Card, ReferralField as Field, styles } from '../referrals/ReferralElements';
import {
  WorkflowButton as Button,
  WorkflowColumns,
  WorkflowHint,
  WorkflowBadge,
} from '../referrals/WorkflowUI';
import { createSecureRandomUuid } from '../../utils/secureRandom';
import {
  updatePhone,
  saveNote,
  changePrivateNote,
  type PrivateNetworkNote,
  type NetworkEntry,
} from '../../services/professionalNetworkService';

function Panel({
  title,
  icon,
  action,
  children,
}: {
  title: string;
  icon: React.ComponentProps<typeof Ionicons>['name'];
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  const { theme } = useTheme();
  return (
    <Card style={{ padding: 0, gap: 0, overflow: 'hidden' }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 9,
          paddingHorizontal: 16,
          paddingVertical: 10,
          backgroundColor: theme.successLight,
        }}
      >
        <Ionicons name={icon} size={19} color={theme.secondaryDark} />
        <Text
          accessibilityRole="header"
          style={{ flex: 1, color: theme.textPrimary, fontFamily: theme.fontSansBold, fontSize: 17 }}
        >
          {title}
        </Text>
        {action}
      </View>
      <View style={{ padding: 15, gap: 9 }}>{children}</View>
    </Card>
  );
}
function Row({ label, value, chips, email }: { label: string; value?: string | null; chips?: string[]; email?: string }) {
  const { theme } = useTheme();
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        paddingBottom: 8,
        borderBottomWidth: 1,
        borderColor: theme.borderLight,
      }}
    >
      <Text style={{ flex: 1, fontSize: 13, fontFamily: theme.fontSansSemiBold, color: theme.textSecondary }}>
        {label}
      </Text>
      <View style={{ flex: 1.75, minWidth: 0 }}>
        {email ? <ProfessionalEmail email={email} /> : chips?.length ? (
          <View style={styles.row}>
            {chips.map((v) => (
              <WorkflowBadge key={v} label={v} />
            ))}
          </View>
        ) : (
          <Text
            style={{
              fontSize: 14,
              fontFamily: theme.fontSans,
              color: value ? theme.textPrimary : theme.textMuted,
            }}
          >
            {value || 'Sin indicar'}
          </Text>
        )}
      </View>
    </View>
  );
}
export function NetworkNotes({
  entry,
  onSaved,
}: {
  entry: NetworkEntry;
  onSaved: (note: string, notes: PrivateNetworkNote[]) => void;
}) {
  const { theme } = useTheme();
  const [text, setText] = useState(''),
    [previous, setPrevious] = useState(entry.note ?? ''),
    [editingPrevious, setEditingPrevious] = useState(false);
  const [noteId, setNoteId] = useState(''),
    [removing, setRemoving] = useState(''),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState('');
  const notes = entry.notes ?? [];
  async function save() {
    const value = text.trim();
    if (busy || !value) return;
    const id = noteId || createSecureRandomUuid();
    setNoteId(id);
    setBusy(true);
    setMessage('');
    try {
      const updated = await changePrivateNote(entry.linkId, { action: 'ADD', id, text: value });
      onSaved(entry.note ?? '', updated);
      setText('');
      setNoteId('');
      setMessage('Nota añadida.');
    } catch {
      setMessage('No se pudo añadir la nota. Puedes reintentar.');
    } finally {
      setBusy(false);
    }
  }
  async function remove(id: string) {
    setBusy(true);
    setMessage('');
    try {
      onSaved(entry.note ?? '', await changePrivateNote(entry.linkId, { action: 'REMOVE', id }));
      setRemoving('');
      setMessage('Nota eliminada.');
    } catch {
      setMessage('No se pudo eliminar la nota.');
    } finally {
      setBusy(false);
    }
  }
  async function savePrevious() {
    setBusy(true);
    setMessage('');
    try {
      const value = previous.trim();
      await saveNote(entry.linkId, value);
      onSaved(value, notes);
      setEditingPrevious(false);
      setMessage('Nota actualizada.');
    } catch {
      setMessage('No se pudo guardar la nota.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <Panel title="Notas privadas" icon="document-text-outline">
      <Field
        label="Notas sobre la colaboración"
        value={text}
        onChangeText={(value) => {
          setText(value);
          setMessage('');
          setNoteId('');
        }}
        editable={!busy}
        maxLength={2000}
        multiline
        hint="Solo tú puedes verlas. Evita incluir datos de pacientes."
      />
      <Button
        size="small"
        style={{ alignSelf: 'flex-start' }}
        disabled={busy || !text.trim()}
        onPress={() => void save()}
      >
        Añadir nota
      </Button>
      {!!message && <WorkflowHint>{message}</WorkflowHint>}
      {notes.map((note) => (
        <View
          key={note.id}
          style={{ paddingVertical: 12, gap: 6, borderTopWidth: 1, borderColor: theme.borderLight }}
        >
          <WorkflowHint>
            {new Date(note.createdAt).toLocaleString('es-ES', {
              dateStyle: 'long',
              timeStyle: 'short',
              timeZone: 'Europe/Madrid',
            })}
          </WorkflowHint>
          <Text style={{ color: theme.textPrimary, fontFamily: theme.fontSans, fontSize: 15 }}>
            {note.text}
          </Text>
          <View style={styles.row}>
            {removing === note.id ? (
              <>
                <Button size="small" variant="outline" disabled={busy} onPress={() => void remove(note.id)}>
                  Confirmar eliminación
                </Button>
                <Button size="small" variant="ghost" disabled={busy} onPress={() => setRemoving('')}>
                  Cancelar
                </Button>
              </>
            ) : (
              <Button size="small" variant="outline" glyph="trash-outline" disabled={busy} onPress={() => setRemoving(note.id)}>
                Eliminar nota
              </Button>
            )}
          </View>
        </View>
      ))}
      {!!entry.note && (
        <View style={{ gap: 6, paddingTop: 12, borderTopWidth: 1, borderColor: theme.borderLight }}>
          <WorkflowHint>Nota anterior</WorkflowHint>
          {editingPrevious ? (
            <>
              <Field
                label="Editar nota anterior"
                multiline
                editable={!busy}
                value={previous}
                maxLength={2000}
                onChangeText={setPrevious}
              />
              <View style={styles.row}>
                <Button size="small" disabled={busy} onPress={() => void savePrevious()}>
                  Guardar cambios
                </Button>
                <Button
                  size="small"
                  variant="ghost"
                  disabled={busy}
                  onPress={() => setEditingPrevious(false)}
                >
                  Cancelar
                </Button>
              </View>
            </>
          ) : (
            <>
              <Text style={{ color: theme.textPrimary, fontFamily: theme.fontSans }}>{entry.note}</Text>
              <Button
                size="small"
                variant="outline"
                glyph="create-outline"
                style={{ alignSelf: 'flex-start' }}
                onPress={() => {
                  setPrevious(entry.note ?? '');
                  setEditingPrevious(true);
                }}
              >
                Editar nota anterior
              </Button>
            </>
          )}
        </View>
      )}
    </Panel>
  );
}
export function NetworkProfile({ entry, onSaved }: { entry: NetworkEntry; onSaved: () => Promise<void> }) {
  const { theme } = useTheme();
  const p = entry.profile;
  const [edit, setEdit] = useState(false),
    [phone, setPhone] = useState(p?.phone ?? ''),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  if (!p) return null;
  const valid = entry.agreements?.find((a) => a.effectiveVersion && !a.suspendedAt && !a.terminatedAt)
    ?? entry.agreements?.find((a) => a.acceptedAt && !a.terminatedAt);
  const steps = [
    { title: 'Incorporación a la red', done: !!entry.joinedAt, date: entry.joinedAt },
    { title: 'Perfil profesional completado', done: entry.profileComplete, date: entry.profileCompletedAt },
    entry.agreementPreview?.state === 'SCHEDULED'
      ? { title: 'Inicio de la colaboración', done: false, date: entry.agreementPreview.validFrom }
      : { title: 'Incorporación confirmada', done: entry.activeAgreement || !!valid?.acceptedAt, date: valid?.acceptedAt },
  ];
  return (
    <>
      <WorkflowColumns primaryWeight={1.35}>
        <Panel
          title="Datos del profesional"
          icon="person-outline"
          action={
            entry.canEditContact &&
            !edit && (
              <Button
                size="small"
                variant="outline"
                accessibilityLabel="Editar contacto de mi red"
                onPress={() => setEdit(true)}
              >
                Editar contacto
              </Button>
            )
          }
        >
          <Row label="Correo profesional" email={p.email} />
          {edit ? (
            <View style={{ gap: 8 }}>
              <Field label="Teléfono de mi contacto" value={phone} onChangeText={setPhone} maxLength={40} />
              <View style={styles.row}>
                <Button
                  size="small"
                  variant="ghost"
                  disabled={busy}
                  onPress={() => {
                    setEdit(false);
                    setPhone(p.phone ?? '');
                    setError('');
                  }}
                >
                  Cancelar
                </Button>
                <Button
                  size="small"
                  loading={busy}
                  onPress={async () => {
                    setBusy(true);
                    try {
                      await updatePhone(entry.linkId, phone);
                      setEdit(false);
                      await onSaved();
                    } catch {
                      setError('No se pudo guardar el teléfono.');
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  Guardar teléfono
                </Button>
              </View>
              {!!error && <WorkflowHint>{error}</WorkflowHint>}
            </View>
          ) : (
            <Row label="Teléfono profesional" value={p.phone} />
          )}
          <Row label="Tipo de profesional" value={getProfessionalTypeLabel(p.profession)} />
          <Row label="Especialidades" chips={p.specialties} value={p.specialty} />
          <Row label="Enfoque terapéutico" value={p.approaches?.join(' · ')} />
          <Row label="Titulación" value={p.qualifications?.join(' · ')} />
          <Row label="N.º de colegiado" value={p.licenseNumber} />
          <Row label={p.province ? 'Provincia' : 'Localidad de consulta'} value={p.province || p.city} />
          <Row
            label="Modalidad"
            value={[p.offersOnline && 'Online', p.offersInPerson && 'Presencial'].filter(Boolean).join(' y ')}
          />
          {!!p.languages?.length && <Row label="Idiomas" value={p.languages.join(' · ')} />}
        </Panel>
        <View style={{ gap: 14 }}>
          <Panel title="Estado y progreso" icon="git-branch-outline">
            {steps.map((st) => (
              <View
                key={st.title}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 9,
                  borderBottomWidth: 1,
                  borderColor: theme.borderLight,
                  paddingBottom: 9,
                }}
              >
                <Ionicons
                  name={st.done ? 'checkmark-circle' : 'ellipse-outline'}
                  size={18}
                  color={st.done ? theme.success : theme.textMuted}
                />
                <Text style={{ flex: 1, fontFamily: theme.fontSans, color: theme.textPrimary }}>
                  {st.title}
                </Text>
                <WorkflowHint>
                  {st.date
                    ? new Date(st.date).toLocaleDateString('es-ES', { timeZone: 'Europe/Madrid' })
                    : st.done
                      ? 'Completado'
                      : 'Pendiente'}
                </WorkflowHint>
              </View>
            ))}
          </Panel>
          <Panel title="Perfil profesional" icon="ribbon-outline">
            <View style={styles.row}>
              <View
                style={{
                  borderRadius: 34,
                  width: 68,
                  height: 68,
                  borderWidth: 5,
                  borderColor: entry.profileComplete ? theme.success : theme.border,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {entry.profileComplete ? (
                  <Text style={{ fontFamily: theme.fontSansBold, color: theme.textPrimary }}>100 %</Text>
                ) : (
                  <Ionicons name="person-outline" size={24} color={theme.textSecondary} />
                )}
              </View>
              <View style={{ flex: 1, minWidth: 130, gap: 4 }}>
                <Text style={{ fontFamily: theme.fontSansBold, color: theme.textPrimary }}>
                  {entry.profileComplete ? 'Perfil completo' : 'Perfil pendiente'}
                </Text>
                <WorkflowHint>
                  {entry.profileComplete
                    ? 'Información profesional completada en HERA.'
                    : 'El titular puede completar sus datos profesionales.'}
                </WorkflowHint>
              </View>
            </View>
          </Panel>
        </View>
      </WorkflowColumns>
      <Panel title={'Sobre ' + entry.name.split(' ')[0]} icon="information-circle-outline">
        <WorkflowHint>{p.description || 'El profesional aún no ha añadido una presentación.'}</WorkflowHint>
      </Panel>
    </>
  );
}
