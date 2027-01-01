import { agreementShare, fixedAmount } from '../collaborations/agreementShare';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { SimpleDropdown, type DropdownOption } from '../../components/common/SimpleDropdown';
import { useTheme } from '../../contexts/ThemeContext';
import { useProfileOptions } from '../../hooks/useProfileOptions';
import { optionLabel } from '../../utils/profileOptions';
import { translateSpecialty } from '../../constants/specialties';
import * as DocumentPicker from 'expo-document-picker';
import * as Crypto from 'expo-crypto';
import { WorkflowButton } from './WorkflowUI';
import { AnimatedPressable, Button } from '../../components/common';
import { getErrorMessage } from '../../constants/errors';
import * as service from '../../services/referralService';
import { getReferralCandidate, listEligibleAgreements, type EligibleReferralAgreement } from '../../services/collaborationService';
import { patientInformationLabel, ReferralCard, ReferralCheck, ReferralField, ReferralText, money, styles } from './ReferralElements';

interface Props { onOpenDirectory?: () => void; clientId: string; access: service.ReferralAccess; initial?: service.ReferralDetail; returned?: service.ReferralDetail; previousId?: string; replacementForId?:string; agreementVersionId?: string; onSaved: (id: string) => void; onCancel: () => void }
export function ReferralComposer(props: Props) {
  return <ReferralSetup key={props.clientId} {...props} />;
}

function ReferralSetup(props: Props) {
  const [directoryOnly, setDirectoryOnly] = useState(false);
  const [picked, setPicked] = useState<EligibleReferralAgreement | null>(null);
  const [rows, setRows] = useState<EligibleReferralAgreement[]>([]);
  const [page, setPage] = useState(0);
  const [more, setMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [hasConflicts, setHasConflicts] = useState(false);
  const needsAgreement = !props.agreementVersionId && !props.initial;
  useEffect(() => {
    if (!needsAgreement) return;
    let active = true;
    setLoading(true); setError('');
    void listEligibleAgreements(props.clientId, page).then(data => {
      if (active) { setHasConflicts(!!data.hasConflicts); setDirectoryOnly(!!data.directoryOnly); setRows(data.items); setMore(data.hasMore);
        const previous = data.items.find(row => row.id === props.returned?.agreementVersionId);
        const single = !props.returned && !data.hasConflicts && !page && !data.hasMore && data.items.length === 1;
        setPicked(previous ?? (single ? data.items[0] : null));
      }
    }).catch(err => { if (active) setError(getErrorMessage(err, 'No se pudieron cargar los repartos disponibles.')); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [needsAgreement, props.clientId, props.returned?.agreementVersionId, page, attempt]);
  if (needsAgreement && !page && !rows.length && (loading || error || !more)) {
    if (loading) return <ActivityIndicator accessibilityLabel="Consultando repartos" />;
    return <ReferralCard>
      {error ? <><ReferralText error>{error}</ReferralText><Button onPress={() => setAttempt(n => n + 1)}>Reintentar</Button></> :
        hasConflicts ? <ReferralText error>Hay repartos solapados. Revisadlos en Colaboradores.</ReferralText> :
        <><ReferralText>{directoryOnly ? 'En psiquiatría puedes orientar a tu paciente consultando los perfiles públicos del Directorio HERA.' : 'No tienes repartos vigentes para este paciente. Puedes revisarlos en Colaboradores.'}</ReferralText>
          {props.onOpenDirectory && <Button onPress={props.onOpenDirectory}>Explorar el Directorio</Button>}</>}
      <Button variant="outline" onPress={props.onCancel}>Volver</Button>
    </ReferralCard>;
  }
  const choose = needsAgreement && (rows.length !== 1 || more || page > 0 || !picked);
  return <ReferralForm {...props} agreementVersionId={props.agreementVersionId ?? picked?.id}
    selector={choose ? <>
      {loading ? <ActivityIndicator /> : error ? <Button onPress={() => setAttempt(n => n + 1)}>Reintentar consulta de repartos</Button> :
        <ComposerSelect label="Colaborador *" value={picked?.id ?? null}
          options={rows.map(row => ({value:row.id,label:row.name + ' · ' + (row.fixedFeeCents == null ? row.originShareBps / 100 + ' % para ti' : 'Hasta ' + fixedAmount(row.fixedFeeCents) + ' por atención')}))}
          onSelect={id => setPicked(rows.find(row => row.id === id) ?? null)} />}
      {picked?.scope && <Hint>{picked.scope}</Hint>}
      {hasConflicts && <Hint>Los repartos solapados no están disponibles. Revísalos en Colaboradores.</Hint>}
      {(page > 0 || more) && <View style={styles.row}>
        {page > 0 && <Button disabled={loading} onPress={() => {setPicked(null); setPage(n => n - 1);}}>Anteriores</Button>}
        {more && <Button disabled={loading} onPress={() => {setPicked(null); setPage(n => n + 1);}}>Siguientes</Button>}
      </View>}
    </> : undefined} />;
}

function ReferralForm({ clientId, access, initial, returned, previousId, replacementForId, agreementVersionId, selector, onSaved, onCancel }: Props & {selector?: React.ReactNode}) {
  const { theme } = useTheme();
  const { options: profileOptions, error: profileOptionsError, retry: retryProfileOptions } = useProfileOptions();
  const [wide, setWide] = useState(false);
  const [specialization, setSpecialization] = useState('');
  const [options, setOptions] = useState<service.ReferralDirectoryOptions>({ specializations: [], languages: [], capabilities: [] });
  const [optionsLoading, setOptionsLoading] = useState(true);
  const [optionsError, setOptionsError] = useState('');
  const [optionsAttempt, setOptionsAttempt] = useState(0);
  const versionId = initial?.agreementVersionId ?? agreementVersionId;
  const legacy = !!initial && !initial.agreementVersionId;
  const [extra, setExtra] = useState(Boolean(initial?.content?.summary || initial?.content?.needs || initial?.content?.transition));
  const [stored, setStored] = useState(initial);
  const [purpose, setPurpose] = useState<service.ReferralPurpose>(initial?.purpose ?? returned?.purpose ?? 'TRANSFER');
  const [content, setContent] = useState<Omit<service.ReferralContent, 'reason'> & {reason: service.ReferralContent['reason'] | null}>(initial?.content ?? { reason: returned?.content?.reason ?? null, explanation: returned?.content?.explanation ?? '', summary: '', needs: '', transition: '' });
  const [selected, setSelected] = useState<service.ReferralCandidate[]>(initial?.candidates ?? []);
  const [query, setQuery] = useState(''); const [language, setLanguage] = useState(''); const [capability, setCapability] = useState(''); const [modality, setModality] = useState(''); const [budget, setBudget] = useState('');
  const [results, setResults] = useState<service.ReferralCandidate[]>([]); const [page, setPage] = useState(0); const [more, setMore] = useState(false); const [searched, setSearched] = useState(false);
  const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  const [coordination,setCoordination]=useState(false);
  const [informed, setInformed] = useState(false);
  const [candidateAttempt, setCandidateAttempt] = useState(0);
  const submitting = useRef(false); const requestGeneration = useRef(0); const command = useRef({ key: Crypto.randomUUID(), fingerprint: '' });
  useEffect(() => () => { requestGeneration.current++; }, []);
  useEffect(() => {
    if (!legacy) { setOptionsLoading(false); return; }
    let active = true;
    setOptionsLoading(true); setOptionsError('');
    void service.getReferralDirectoryOptions().then(data => { if (active) setOptions(data); })
      .catch(err => { if (active) setOptionsError(getErrorMessage(err, 'No se pudieron cargar los filtros. Puedes buscar por nombre o reintentarlo.')); })
      .finally(() => { if (active) setOptionsLoading(false); });
    return () => { active = false; };
  }, [legacy, optionsAttempt]);
  useEffect(() => {
    if (initial) return;
    setInformed(false); setCoordination(false); setSelected([]); setError('');
    if (!versionId) { setBusy(false); return; }
    const current = ++requestGeneration.current; setBusy(true);
    void getReferralCandidate(versionId, clientId).then(candidate => { if (current === requestGeneration.current) setSelected([candidate]); }).catch(err => { if (current === requestGeneration.current) setError(getErrorMessage(err, 'No se pudo consultar el destinatario del reparto.')); }).finally(() => { if (current === requestGeneration.current) setBusy(false); });
    return () => { requestGeneration.current++; };
  }, [versionId, initial, candidateAttempt, clientId]);
  const search = async (nextPage = 0) => {
    if (submitting.current) return;
    const generation = ++requestGeneration.current; setBusy(true); setError(''); setResults([]); setSearched(false);
    try {
      const price = budget.trim() ? Number(budget.replace(',', '.')) : undefined;
      if (price !== undefined && (!Number.isFinite(price) || price < 0)) throw new Error('Revisa el presupuesto.');
      const data = await service.searchReferralDirectory({ page: nextPage, query: query.trim() || undefined, specialization: specialization || undefined, language: language || undefined, capability: capability || undefined, modality: modality || undefined, maxPriceCents: price !== undefined ? Math.round(price * 100) : undefined });
      if (requestGeneration.current !== generation) return;
      setResults(data.items); setPage(nextPage); setMore(data.hasMore); setSearched(true);
    } catch (err) { if (requestGeneration.current === generation) setError(getErrorMessage(err, 'No se pudo consultar el directorio.')); }
    finally { if (requestGeneration.current === generation) setBusy(false); }
  };
  const channel = initial?.channel ?? selected[0]?.channel ?? (initial?.agreementVersionId ? 'OWN' : undefined);
  const directory = channel === 'DIRECTORY';
  const patientName = initial?.client?.name || returned?.client?.name || selected[0]?.patientName;
  const agreement = selected[0]?.agreement ?? initial?.economicInterest;
  const [savedId, setSavedId] = useState<string>();
  const needsExplanation = content.reason === 'OTHER';
  const canSave = (legacy || !!versionId) && selected.length > 0 && !!content.reason && (!needsExplanation || !!content.explanation.trim());
  const save = async (action: 'draft' | 'send' | 'attach' = 'draft') => {
    if (submitting.current) return; submitting.current = true; setBusy(true); setError('');
    try {
      if (!canSave || !content.reason) throw new Error('Revisa el motivo y el destinatario de la propuesta.');
      const pick = action === 'attach' ? await DocumentPicker.getDocumentAsync({
        type: ['application/pdf','image/jpeg','image/png'], copyToCacheDirectory: true,
      }) : null;
      if (pick?.canceled) return;
      const values = { clientId, purpose, content: { ...content, reason: content.reason }, candidateIds: selected.map(c => c.id), previousId, replacementForId, agreementVersionId: versionId || undefined };
      const fingerprint = JSON.stringify([stored?.revision,values]);
      if (command.current.fingerprint !== fingerprint) command.current = { key: Crypto.randomUUID(), fingerprint };
      const draft: service.ReferralDraft = { commandKey: command.current.key, ...values };
      const id = stored ? stored.id : (await service.createReferral(draft, access)).id;
      if (stored) await service.editReferral(id, draft, stored.revision, access);
      if (action !== 'draft') {
        try {
          const revision = (stored?.revision ?? 0) + 1;
          let uploadError = '';
          if (pick) {
            try {
              await service.uploadReferralDocument(id, revision, pick.assets[0], access);
            } catch (err) {
              uploadError = getErrorMessage(err, 'No se pudo adjuntar el archivo. Vuelve a intentarlo.');
            }
          }
          const saved = await service.getReferral(id, access);
          const expectedPrice = selected[0].priceCents ?? Math.round(selected[0].pricePerSession * 100);
          if (saved.client?.id !== clientId || saved.status !== 'DRAFT' || saved.revision !== revision + (pick && !uploadError ? 1 : 0) ||
              saved.candidates[0]?.id !== selected[0].id || saved.candidates[0]?.priceCents !== expectedPrice || saved.agreementVersionId !== versionId || (saved.channel ?? (initial?.agreementVersionId ? 'OWN' : undefined)) !== channel) {
            setSavedId(id);
            setError('Han cambiado el precio o los datos de la propuesta. Revisa la versión guardada antes de continuar.');
            return;
          }
          if (pick) {
            setStored(saved);
            setInformed(false);
            if (uploadError) setError('El archivo no se adjuntó. ' + uploadError);
            return;
          }
          await service.decideReferral(id, { action:'SEND', commandKey:Crypto.randomUUID(), revision:saved.revision, patientInformed:true, coordinationAuthorized:coordination, ...(!directory ? {authorizationOnFile:true as const} : {}) }, access);
        } catch (err) {
          setSavedId(id);
          setError(getErrorMessage(err, pick ? 'No se pudo confirmar el adjunto. Revisa el borrador guardado.' : 'No se ha podido confirmar el envío. Comprueba el estado de la propuesta antes de volver a enviarla.'));
          return;
        }
      }
      onSaved(id);
    } catch (err) { setError(getErrorMessage(err, 'No se pudo guardar. Conservamos tu propuesta para que puedas reintentar.')); }
    finally { setBusy(false); submitting.current = false; }
  };
  const removeFile = async (documentId: string) => {
    if (!stored || submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setError('');
    try {
      await service.removeReferralDocument(stored.id, documentId, stored.revision, access);
      const refreshed = await service.getReferral(stored.id, access);
      if (refreshed.status !== 'DRAFT' || refreshed.revision !== stored.revision + 1) {
        throw new Error('El borrador ha cambiado.');
      }
      setStored(refreshed);
      setInformed(false);
    } catch (err) {
      setSavedId(stored.id);
      setError(getErrorMessage(err, 'Revisa el borrador antes de continuar.'));
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  };
  const changeContent = (key: keyof service.ReferralContent, value: string) => { setContent(current => ({ ...current, [key]: value })); };
  const invalidateSearch = () => { requestGeneration.current++; setBusy(false); setResults([]); setSearched(false); setPage(0); setMore(false); setError(''); };
  const clearFilters = () => { setQuery(''); setSpecialization(''); setLanguage(''); setCapability(''); setModality(''); setBudget(''); invalidateSearch(); };
  const hasFilters = Boolean(query || specialization || language || capability || modality || budget);
  const languageLabel = (value: string) => optionLabel(profileOptions?.languages ?? [], value);
  const selectFilter = (setter: (value: string) => void) => (value: string) => { if (submitting.current) return; setter(value); invalidateSearch(); };
  if (directory) return <ReferralCard><ReferralText>Solo puedes derivar pacientes de tu cartera propia.</ReferralText><Button onPress={onCancel}>Volver</Button></ReferralCard>;
  if (savedId) return <ReferralCard><ReferralText error>{error}</ReferralText>
    <Button onPress={() => onSaved(savedId)}>Revisar propuesta guardada</Button></ReferralCard>;
  return <View style={composer.root} onLayout={event => setWide(event.nativeEvent.layout.width >= 900)}>
    <View style={composer.heading}>
      <View style={composer.headingCopy}>
        <Text style={{ color: theme.textMuted, fontFamily: theme.fontSansSemiBold, fontSize: 12, letterSpacing: 1.5 }}>CONTINUIDAD DE LA ATENCIÓN</Text>
        <ReferralText title>{returned ? 'Completar propuesta' : stored ? 'Editar borrador' : 'Derivar o colaborar'}</ReferralText>
        <ReferralText>{!legacy ? 'Elige el tipo de atención y comparte solo la información necesaria.' : 'Revisa los profesionales propuestos a tu paciente.'}</ReferralText>
      </View>
      <View style={[composer.badge, { backgroundColor: theme.bgCard, borderColor: theme.border }]}>
        <Ionicons name="document-text-outline" size={16} color={theme.textSecondary} /><Hint>Borrador privado</Hint>
      </View>
    </View>
    {returned && <ReferralCard>
      <ReferralText title>Información solicitada</ReferralText>
      <ReferralText>{returned.events.find(event=>event.action==='REQUEST_INFORMATION')?.reasonNote || 'El receptor necesita más información para valorar el caso.'}</ReferralText>
      <Hint>Revisa el destinatario y el motivo. Los adjuntos, el resumen clínico y las autorizaciones anteriores no se copian.</Hint>
    </ReferralCard>}
    <View style={[composer.notice, { backgroundColor: theme.bgCard, borderColor: theme.border }]}>
      <Ionicons name="shield-checkmark-outline" size={20} color={theme.textSecondary} />
      <View style={{ flex: 1 }}><Hint>{channel === 'OWN' ? 'Cartera propia · La propuesta irá directamente al colaborador para que la valore. El paciente no tiene que responder en HERA.' : 'Elige el colaborador y comprueba el reparto antes de enviar.'}</Hint></View>
    </View>
    <View style={[composer.columns, wide && { flexDirection: 'row' }]}>
      <ReferralCard style={composer.column}>
        <SectionHeading number="01" title="Detalles de la propuesta" subtitle="Los campos con * son obligatorios para guardar." />
        <FieldLabel label="Tipo de propuesta *" />
        <View style={composer.purposeRow}>
          {([{ value: 'COMPLEMENTARY', title: 'Colaboración', description: 'Compartir la atención con tu colaborador.', icon: 'add-circle-outline' }, { value: 'TRANSFER', title: 'Derivación', description: 'Proponer que otro profesional continúe la atención.', icon: 'swap-horizontal-outline' }] as const).map(option => {
            const checked = purpose === option.value;
            return <AnimatedPressable key={option.value} accessibilityRole="radio" accessibilityLabel={option.title}
              accessibilityState={{checked, disabled: busy}} disabled={busy} onPress={() => { if (!checked) { setInformed(false); setPurpose(option.value); } }}
              style={[composer.purposeItem, {backgroundColor: checked ? theme.successLight : theme.bgCard, borderColor: checked ? theme.secondaryDark : theme.border}]}>
              <View style={composer.purposeIcons}>
                <Ionicons name={option.icon} size={20} color={theme.textPrimary} />
                <Ionicons name={checked ? 'radio-button-on' : 'radio-button-off'} size={18} color={checked ? theme.secondaryDark : theme.textMuted} />
              </View>
              <FieldLabel label={option.title} /><Hint>{option.description}</Hint>
            </AnimatedPressable>;
          })}
        </View>
        <ComposerSelect label="Motivo principal *" value={content.reason} onSelect={value => { if (!busy) setContent(current => ({ ...current, reason: value })); }} options={reasonOptions} />
        <ReferralField label={needsExplanation ? 'Explicación de la propuesta *' : 'Explicación de la propuesta (opcional)'} placeholder="Explica el motivo de la propuesta. El paciente también podrá leerlo." multiline maxLength={2000} editable={!busy} value={content.explanation} onChangeText={value => changeContent('explanation', value)} />
        <Hint>El paciente puede leer la explicación y los adjuntos. No incluyas las condiciones del reparto en la información compartida.</Hint>
        <WorkflowButton size="small" variant="secondary" glyph={extra ? 'chevron-up' : 'add-circle-outline'}
          accessibilityState={{ expanded: extra }} onPress={() => setExtra(value => !value)}>
          {extra ? 'Ocultar información adicional' : 'Añadir información adicional'}
        </WorkflowButton>
        {extra && <>
        <ReferralField label="Necesidades de atención (opcional)" placeholder="Población, apoyo necesario, horarios preferidos u otras necesidades del paciente…" multiline style={{ minHeight: 88 }} maxLength={2000} editable={!busy} value={content.needs} onChangeText={value => changeContent('needs', value)} />
        <View style={[composer.divider, { borderColor: theme.border }]} />
        <ReferralField label="Resumen para compartir (opcional)" placeholder="Incluye solo la información necesaria para valorar el caso." multiline style={{ minHeight: 88 }} maxLength={8000} editable={!busy} value={content.summary} onChangeText={value => changeContent('summary', value)} />
        <Hint>Incluye únicamente información autorizada para este destinatario.</Hint>
        <ReferralField label="Transición y próximas citas (opcional)" placeholder="Cómo acompañarás la transición y qué se ha acordado sobre las próximas citas." multiline style={{ minHeight: 88 }} maxLength={2000} editable={!busy} value={content.transition} onChangeText={value => changeContent('transition', value)} />
        </>}
        {versionId && <View style={{gap:8}}>
          {!!stored?.documents.length && <Hint>Adjuntos del borrador</Hint>}
          {stored?.documents.map(doc => <View key={doc.id} style={styles.row}>
            <ReferralText>{doc.fileName}</ReferralText>
            <Button size="small" variant="ghost" disabled={busy} onPress={() => void removeFile(doc.id)}>Quitar</Button>
          </View>)}
          <WorkflowButton glyph="attach-outline" size="small" variant="outline" disabled={!canSave || busy} onPress={() => void save('attach')}>Adjuntar documento</WorkflowButton>
          <Hint>Necesitas un expediente clínico abierto. Al adjuntar se guarda un borrador privado.</Hint>
        </View>}
      </ReferralCard>
      <ReferralCard style={composer.column}>
        <SectionHeading number="02" title={!legacy ? "Colaborador y reparto" : "Encuentra profesionales"} subtitle={!legacy ? "Revisa las condiciones vigentes con el profesional elegido." : "Selecciona entre 1 y 3 perfiles. Todos los filtros son opcionales."} />
        {!stored && !busy && selector}
        <View style={[composer.selection, { backgroundColor: theme.bg, borderColor: theme.border }]}>
          {patientName && <><FieldLabel label="Paciente" /><ReferralText>{patientName}</ReferralText></>}
          <FieldLabel label={!legacy ? "Profesional destinatario" : `Profesionales propuestos · ${selected.length}/3 *`} />
          {!selected.length ? <Hint>{legacy ? 'Aún no has elegido perfiles. Búscalos y añádelos a tu propuesta.' : busy ? 'Consultando el reparto…' : 'Elige un colaborador con reparto vigente.'}</Hint> : selected.map(candidate => <View key={candidate.id} style={composer.selectedRow}>
            <Ionicons name="checkmark-circle" size={19} color={theme.textPrimary} />
            <Text style={{ flex: 1, color: theme.textPrimary, fontFamily: theme.fontSansSemiBold }}>{candidate.user.name}{versionId ? ' · ' + money(candidate.priceCents ?? Math.round(candidate.pricePerSession * 100)) + ' por sesión' : ''}</Text>
            {!versionId ? <Button size="small" variant="ghost" disabled={busy} accessibilityLabel={`Quitar a ${candidate.user.name}`} style={composer.smallButton} onPress={() => setSelected(current => current.filter(item => item.id !== candidate.id))}>Quitar</Button> : null}
          </View>)}
        </View>
        {!legacy ? <>
          {agreement && <View style={[composer.selection, {borderColor: theme.border}]}>
            <FieldLabel label="Reparto por sesión"/>
            <ReferralText>{agreementShare(agreement)}</ReferralText>
            <Hint>Reparto · Versión {agreement.number}</Hint>
          </View>}
          {versionId && !selected.length && !busy ? <Button variant="outline" onPress={() => setCandidateAttempt(value => value + 1)}>Reintentar destinatario</Button> : null}
        </> : <>
          <ReferralField label="Nombre o palabra clave" placeholder="Ej. nombre del profesional" maxLength={100} editable={!busy} value={query} onChangeText={selectFilter(setQuery)} onSubmitEditing={() => { if (!busy) void search(); }} />
          {optionsLoading ? <ActivityIndicator accessibilityLabel="Cargando opciones del directorio" /> : optionsError ? <View style={{ gap: 8 }}><ReferralText error>{optionsError}</ReferralText><Button size="small" variant="outline" onPress={() => setOptionsAttempt(value => value + 1)}>Reintentar filtros</Button></View> : <>
            <ComposerSelect label="Especialidad" value={specialization} onSelect={selectFilter(setSpecialization)} options={[{ value: '', label: 'Todas las especialidades' }, ...options.specializations.map(value => ({ value, label: translateSpecialty(value) }))]} />
            <View style={composer.filterRow}>
              <View style={composer.filter}><ComposerSelect label="Idioma" value={language} onSelect={selectFilter(setLanguage)} options={[{ value: '', label: 'Cualquier idioma' }, ...(profileOptions?.languages ?? []).map(({ value, label }) => ({ value, label }))]} /></View>
              <View style={composer.filter}><ComposerSelect label="Modalidad" value={modality} onSelect={selectFilter(setModality)} options={[{ value: '', label: 'Cualquier modalidad' }, { value: 'online', label: 'Online' }, { value: 'in-person', label: 'Presencial' }]} /></View>
            </View>
            {profileOptionsError ? <Button onPress={retryProfileOptions}>Reintentar catálogo de idiomas</Button> : !profileOptions ? <Hint>Cargando idiomas…</Hint> : null}
            <ComposerSelect label="Capacidad declarada" value={capability} onSelect={selectFilter(setCapability)} options={[{ value: '', label: 'Cualquier capacidad' }, ...options.capabilities.map(value => ({ value, label: value }))]} />
            <Hint>Opciones de perfiles que aceptan derivaciones. Cada profesional deberá confirmar su encaje para este caso.</Hint>
          </>}
          <ReferralField label="Presupuesto máximo por sesión (€)" placeholder="Sin límite de presupuesto" keyboardType="decimal-pad" maxLength={10} editable={!busy} value={budget} onChangeText={selectFilter(setBudget)} />
          <View style={composer.searchActions}>
            <Button style={{ flex: 1, borderRadius: 12 }} icon={<Ionicons name="search-outline" size={18} color={theme.actionPrimaryText} />} onPress={() => void search()} loading={busy}>Buscar profesionales</Button>
            {hasFilters ? <Button size="small" variant="ghost" disabled={busy} style={composer.smallButton} onPress={clearFilters}>Limpiar filtros</Button> : null}
          </View>
          {!searched ? <View style={[composer.empty, { backgroundColor: theme.bg }]}><Ionicons name="people-outline" size={26} color={theme.textMuted} /><FieldLabel label="Explora el directorio" /><Hint>Puedes buscar sin rellenar ningún filtro o acotar según las necesidades de tu paciente.</Hint></View> : !results.length ? <View style={[composer.empty, { backgroundColor: theme.bg }]}><Ionicons name="search-outline" size={26} color={theme.textMuted} /><FieldLabel label="No encontramos coincidencias" /><Hint>Prueba con menos filtros o amplía el presupuesto. Tu selección se conserva.</Hint>{hasFilters ? <Button size="small" variant="outline" onPress={clearFilters}>Restablecer filtros</Button> : null}</View> : <>
            <FieldLabel label={`Resultados · Página ${page + 1}`} />
            <Hint>Credenciales verificadas y capacidades declaradas. HERA no selecciona el destino.</Hint>
            {results.map(candidate => <ReferralCard key={candidate.id} style={{ padding: 16, borderRadius: 14, gap: 10 }}>
              <View style={composer.selectedRow}><View style={{ flex: 1, gap: 4 }}><FieldLabel label={candidate.user.name} /><Hint>{translateSpecialty(candidate.specialization)}</Hint></View><FieldLabel label={`${money(Math.round(candidate.pricePerSession * 100))}/sesión`} /></View>
              <Hint>Idiomas: {candidate.languagesSpoken.map(languageLabel).join(', ') || 'Consulta el perfil'}</Hint>
              <Hint>Capacidades: {candidate.referralCapabilities.join(', ') || 'Sin detalle'}{candidate.referralExclusions.length ? `\nExclusiones: ${candidate.referralExclusions.join(', ')}` : ''}</Hint>
              <ReferralCheck label={selected.some(item => item.id === candidate.id) ? `${candidate.user.name} en la propuesta` : `Añadir a ${candidate.user.name}`} checked={selected.some(item => item.id === candidate.id)} disabled={busy || (selected.length === 3 && !selected.some(item => item.id === candidate.id))} onChange={checked => setSelected(current => checked ? current.some(item => item.id === candidate.id) || current.length >= 3 ? current : [...current, candidate] : current.filter(item => item.id !== candidate.id))} />
            </ReferralCard>)}
          </>}
          {selected.length === 3 ? <Hint>Ya has elegido el máximo de tres perfiles. Quita uno para añadir otro.</Hint> : null}
          {searched && (page > 0 || more) ? <View style={styles.row}><Button size="small" variant="ghost" disabled={page === 0 || busy} onPress={() => void search(page - 1)}>Anterior</Button><Button size="small" variant="ghost" disabled={!more || busy} onPress={() => void search(page + 1)}>Siguiente</Button></View> : null}
        </>}
      </ReferralCard>
    </View>
    {error ? <ReferralText error>{error}</ReferralText> : null}
    {versionId && channel === 'OWN' && <ReferralCheck label="El paciente ha autorizado que consulte las fechas y el estado de sus citas con este profesional." checked={coordination} onChange={setCoordination} disabled={busy}/>}
    {versionId && channel && <ReferralCheck label={patientInformationLabel(directory, agreement?.requiresShareDisclosure)} checked={informed} onChange={setInformed} disabled={busy} />}
    <View style={[composer.footer, { backgroundColor: theme.bgCard, borderColor: theme.border }]}>
      <View style={{ flex: 1, minWidth: 200, gap: 4 }}>
        <FieldLabel label={canSave && patientName && selected.length === 1 ? patientName + ' → ' + selected[0].user.name : canSave ? 'Revisa la propuesta' : 'Completa lo esencial'} />
        <Hint>{canSave ? 'La aceptación no cierra tu atención ni cancela citas.' : needsExplanation ? 'Añade la explicación y el destinatario.' : 'Elige el motivo y el destinatario.'}</Hint>
      </View>
      <View style={styles.row}>
        <Button variant="ghost" disabled={busy} style={composer.smallButton} onPress={() => stored ? onSaved(stored.id) : onCancel()}>{stored ? 'Ver borrador' : 'Volver'}</Button>
        <WorkflowButton glyph="save-outline" variant="outline" disabled={!canSave || busy} onPress={() => void save()}>Guardar borrador</WorkflowButton>
        {versionId && <Button disabled={!canSave || !channel || !informed || busy} loading={busy} onPress={() => void save('send')}>Enviar al colaborador</Button>}
      </View>
    </View>
  </View>;
}
const reasonOptions: readonly DropdownOption<service.ReferralContent['reason']>[] = [
  { value: 'PREFERENCE', label: 'Preferencia del paciente' }, { value: 'COMPETENCE', label: 'Competencia requerida' },
  { value: 'AVAILABILITY', label: 'Disponibilidad' }, { value: 'COMPLEMENTARY', label: 'Atención complementaria' }, { value: 'OTHER', label: 'Otro motivo' },
];
function FieldLabel({ label }: { label: string }) {
  const { theme } = useTheme();
  return <Text style={{ color: theme.textPrimary, fontFamily: theme.fontSansSemiBold, fontSize: 14, lineHeight: 20 }}>{label}</Text>;
}
function Hint({ children }: { children: React.ReactNode }) {
  const { theme } = useTheme();
  return <Text style={{ color: theme.textSecondary, fontFamily: theme.fontSans, fontSize: 13, lineHeight: 20 }}>{children}</Text>;
}
function ComposerSelect<T extends string>({ label, value, options, onSelect }: { label: string; value: T | null; options: readonly DropdownOption<T>[]; onSelect: (value: T) => void }) {
  return <View style={{ gap: 7 }}><FieldLabel label={label} /><SimpleDropdown<T> accessibilityLabel={label} value={value} options={options} onSelect={onSelect} highlightSelection={false} selectionIndicator="radio" presentation="portal" maxHeight={300} /></View>;
}
function SectionHeading({ number, title, subtitle }: { number: string; title: string; subtitle: string }) {
  const { theme } = useTheme();
  return <View style={{ gap: 10, marginBottom: 4 }}><View style={composer.selectedRow}><View style={[composer.step, { backgroundColor: theme.bg }]}><Text style={{ color: theme.textSecondary, fontFamily: theme.fontSansSemiBold, fontSize: 13 }}>{number}</Text></View><Text accessibilityRole="header" style={{ flex: 1, color: theme.textPrimary, fontFamily: theme.fontHeading, fontSize: 20, lineHeight: 27 }}>{title}</Text></View><Hint>{subtitle}</Hint></View>;
}
const composer = StyleSheet.create({
  root: { gap: 20, width: '100%' }, heading: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 16 }, headingCopy: { flex: 1, minWidth: 220, gap: 6 },
  badge: { flexDirection: 'row', gap: 7, alignItems: 'center', borderWidth: 1, borderRadius: 20, paddingHorizontal: 12, paddingVertical: 8 },
  notice: { flexDirection: 'row', gap: 12, alignItems: 'center', borderWidth: 1, borderRadius: 12, padding: 14 },
  columns: { gap: 20, alignItems: 'stretch' }, column: { flex: 1, minWidth: 0, padding: 20, gap: 16, borderRadius: 18, alignSelf: 'flex-start', width: '100%' },
  purposeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 }, purposeItem: { flex: 1, minWidth: 175, padding: 14, gap: 6, borderWidth: 1, borderRadius: 12 },
  purposeIcons: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 2 },
  divider: { borderTopWidth: 1, marginVertical: 2 }, step: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  selection: { borderRadius: 12, borderWidth: 1, padding: 14, gap: 8 }, selectedRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  filterRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 }, filter: { flex: 1, minWidth: 155 },
  searchActions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }, smallButton: { borderRadius: 10, minHeight: 44 },
  empty: { borderRadius: 12, padding: 20, gap: 8 }, footer: { borderWidth: 1, borderRadius: 16, padding: 18, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 16 },
});
