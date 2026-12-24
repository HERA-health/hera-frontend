import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useTheme } from '../../contexts/ThemeContext';
import { getErrorMessage } from '../../constants/errors';
import { listReviewSources, saveReviewSource, deleteReviewSource } from '../../services/reviewSourceService';
import {
  formatRating, maxCustomSources, previewReviewScore, providerNames, reviewProviders, sourceDate, sourceName,
  type ReviewChoice, type ReviewScore, type ReviewSource,
} from '../../utils/reviewSources';
import { Button } from '../common/Button';
import { SimpleDropdown } from '../common/SimpleDropdown';
import { ReviewSourceLink } from '../reviews/ReviewSourceLink';
import { ReviewStars } from '../reviews/ReviewStars';
import { ReceivedReviews } from './ReceivedReviews';

const reviewInterval = 90 * 24 * 60 * 60 * 1000;

type Draft = {
  provider: ReviewChoice;
  source?: ReviewSource;
  customName: string;
  url: string | undefined; // Undefined keeps the saved link. An empty field needs a new one.
  count: string;
  rating: string;
  confirmed: boolean;
};

function parseRating(value: string) {
  const rating = Number(value.replace(',', '.'));
  return /^[1-5]([.,]\d)?$/.test(value) && rating <= 5 ? rating : null;
}

function parseCount(value: string) {
  const count = Number(value);
  return /^\d+$/.test(value) && count <= 2147483647 ? count : null;
}

function parseScore(draft: Draft): ReviewScore | string {
  const rating = parseRating(draft.rating);
  const reviewCount = parseCount(draft.count);
  if (rating === null) {
    return 'Indica una nota de 1 a 5 con un decimal como máximo.';
  }
  if (reviewCount === null || reviewCount < 1) {
    return 'Indica un número entero de valoraciones mayor que cero.';
  }
  return { rating, reviewCount };
}

type PreviewProps = { wide: boolean; hera: ReviewScore; total: ReviewScore; title: string };

function ProfilePreview({ wide, hera, total, title }: PreviewProps) {
  const { theme } = useTheme();
  const external = total.reviewCount - hera.reviewCount;
  const bold = { color: theme.textPrimary, fontFamily: theme.fontSansBold };
  const caption = { color: theme.textSecondary, fontFamily: theme.fontSans, fontSize: 14, lineHeight: 20 };
  return (
    <View accessibilityLiveRegion="polite" style={[styles.preview, wide && styles.widePreview, { backgroundColor: theme.bgMuted }]}>
      <View style={[styles.summary, wide && styles.wideSummary]}>
        <View style={styles.previewCopy}>
          <Text style={caption}>{title}</Text>
          <Text style={[bold, styles.count, wide && styles.wideCount]}>
            {total.reviewCount ? total.reviewCount + (total.reviewCount === 1 ? ' valoración' : ' valoraciones') : 'Aún sin valoraciones'}
          </Text>
        </View>
        {total.reviewCount > 0 && (
          <View style={styles.score}>
            <Text style={[bold, styles.rating, wide && styles.wideRating]}>{formatRating(total.rating)}</Text>
            <ReviewStars rating={total.rating} />
          </View>
        )}
      </View>
      {external > 0 && hera.reviewCount > 0 && (
        <Text style={[caption, !wide && styles.compactCaption]}>{hera.reviewCount} en HERA y {external} en otras plataformas</Text>
      )}
    </View>
  );
}

type Props = { wide: boolean; hera: ReviewScore; reviewsVisible?: boolean };

export function ReviewSourcesEditor({ wide, hera, reviewsVisible = true }: Props) {
  const { theme } = useTheme();
  const [sources, setSources] = useState<ReviewSource[]>();
  const [draft, setDraft] = useState<Draft>();
  const [removing, setRemoving] = useState<ReviewSource>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    void listReviewSources().then(rows => {
      if (active) setSources(rows);
    }).catch(() => {
      if (active) setError('No se han podido cargar tus plataformas.');
    });
    return () => { active = false; };
  }, [retry]);

  const editing = draft?.source;
  const managing = !!draft || !!removing;
  const custom = draft?.provider === 'CUSTOM';
  const customCount = sources?.filter(row => row.customName !== undefined).length ?? 0;
  const available: ReviewChoice[] = reviewProviders.filter(provider => !sources?.some(row => row.provider === provider));
  if (customCount < maxCustomSources) available.push('CUSTOM');
  const addLabel = available.length !== 1 ? 'Añadir plataforma'
    : available[0] === 'CUSTOM' ? 'Añadir otra plataforma' : 'Añadir ' + providerNames[available[0]];
  const score = draft && parseScore(draft);
  const replacement = typeof score === 'object' ? score : undefined;
  const excluded = removing?.provider ?? (replacement ? editing?.provider : undefined);
  const remaining = (sources ?? []).filter(row => row.provider !== excluded);
  const total = previewReviewScore(hera, replacement ? [...remaining, replacement] : remaining);

  function edit(provider: ReviewChoice, source?: ReviewSource) {
    setDraft({ provider, source, customName: source?.customName ?? '',
      url: source?.declaredAt ? undefined : source?.url ?? '', count: source?.reviewCount?.toString() ?? '',
      rating: source?.rating ? formatRating(source.rating) : '', confirmed: false });
    setError('');
  }

  function change(values: Partial<Pick<Draft, 'customName' | 'url' | 'rating' | 'count' | 'confirmed'>>) {
    // Reject invalid edits as a whole. Stripping punctuation could turn a pasted "4,8" into 48 reviews.
    if (values.count && parseCount(values.count) === null) return;
    if (values.rating && !/^[1-5][.,]$/.test(values.rating) && parseRating(values.rating) === null) return;
    setError('');
    setDraft(current => current && { ...current, confirmed: false, ...values });
  }

  function cancel() {
    setError('');
    setDraft(undefined);
    setRemoving(undefined);
  }

  async function submit() {
    if (busy || !sources) return;
    setError('');
    setBusy(true);
    try {
      if (removing) {
        await deleteReviewSource(removing.provider);
        setSources(sources.filter(row => row.provider !== removing.provider));
      } else if (draft && score) {
        const { provider, confirmed } = draft;
        const url = (draft.url ?? editing?.url ?? '').trim();
        const customName = draft.customName.trim();
        if (custom && customName.length < 2) return setError('Escribe el nombre de la plataforma.');
        if (!/^https:\/\/\S+$/i.test(url)) return setError('Pega el enlace completo de tu perfil. Debe empezar por https://');
        if (typeof score === 'string') return setError(score);
        if (!confirmed) return setError('Confirma que los datos son correctos antes de guardar.');
        const saved = await saveReviewSource(editing?.provider ?? provider, {
          url, ...score, confirmed, ...(custom && { customName }),
        });
        setSources(editing ? sources.map(row => row.provider === editing.provider ? saved : row) : [...sources, saved]);
      }
      cancel();
    } catch (cause) {
      setError(getErrorMessage(cause, 'No se ha podido guardar el cambio. Inténtalo de nuevo.'));
    } finally {
      setBusy(false);
    }
  }

  const body = { color: theme.textSecondary, fontFamily: theme.fontSans, fontSize: 14, lineHeight: 20 };
  const label = { color: theme.textPrimary, fontFamily: theme.fontSansBold, fontSize: 15 };
  const inputStyle = [styles.input, { backgroundColor: theme.bgElevated, color: theme.textPrimary,
    borderColor: theme.border, fontFamily: theme.fontSans }];
  const addButton = sources && available.length > 0 && (
    <Button size={wide ? 'small' : 'medium'} style={{ alignSelf: 'flex-start' }}
      onPress={() => edit(available[0])}>{addLabel}</Button>
  );
  const panel = [styles.panel, { borderColor: theme.border, backgroundColor: theme.bgCard }];
  return (
    <View style={[styles.section, wide && styles.wideSection, managing
      ? [panel, wide && styles.wideForm]
      : styles.overview]}>
      {!reviewsVisible ? (
        <View style={[styles.preview, wide && managing && styles.widePreview, { backgroundColor: theme.bgMuted }]}>
          <Text style={body}>Tus valoraciones están ocultas. Puedes guardar las cifras sin mostrar las valoraciones ni los enlaces en tu perfil.</Text>
        </View>
      ) : sources && (
        <ProfilePreview wide={wide && managing} hera={hera} total={total}
          title={removing ? 'Tu perfil al eliminar' : replacement ? 'Tu perfil al guardar' : 'Tu perfil actual'} />
      )}
      <ReceivedReviews hidden={managing} />
      <View style={[styles.content, wide && managing && styles.wideContent, !managing && panel]}>
        {!managing && <View style={styles.provider}>
          <View style={styles.field}>
            <Text accessibilityRole="header" style={[label, { fontSize: 18 }]}>Otras plataformas</Text>
            {!!sources?.length && <Text style={body}>Actualiza las cifras a mano cuando cambien.</Text>}
          </View>
          {wide && addButton}
        </View>}
        {!sources && (!error ? <Text style={body} accessibilityLiveRegion="polite">Cargando plataformas…</Text> :
          <Button variant="outline" onPress={() => { setError(''); setRetry(value => value + 1); }}>Volver a cargar</Button>)}

        {sources && !managing && <>
          {sources.length === 0 && <Text style={body}>Añade tu perfil de Google, Doctoralia, MundoPsicologos u otra plataforma.</Text>}
          {sources.map(source => {
            const { provider, declaredAt, rating, reviewCount } = source;
            const name = sourceName(source);
            const stale = declaredAt && Date.now() - Date.parse(declaredAt) >= reviewInterval;
            return <View key={provider} style={[styles.row, { borderBottomColor: theme.borderLight }]}>
              <View style={styles.details}>
                <ReviewSourceLink source={source} />
                {declaredAt && rating !== null ? <>
                  <View style={styles.sourceScore}>
                    <Ionicons name="star" size={15} color={theme.warningAmber} />
                    <Text style={label}>{formatRating(rating)} · {reviewCount} {reviewCount === 1 ? 'valoración' : 'valoraciones'}</Text>
                  </View>
                  <Text style={body}>Actualizado el {sourceDate(declaredAt)}</Text>
                  {stale && <Text style={body}>Han pasado 90 días. Revisa las cifras y vuelve a guardarlas.</Text>}
                </> : <Text style={body}>Completa la nota y el número de valoraciones para sumarlas a tu perfil.</Text>}
              </View>
              <View style={styles.actions}>
                <Button size="small" variant="outline" accessibilityLabel={(declaredAt ? 'Editar ' : 'Completar ') + name}
                  onPress={() => edit(source.customName === undefined ? source.provider : 'CUSTOM', source)}>{declaredAt ? 'Editar' : 'Completar'}</Button>
                <Button size="small" variant="ghost" accessibilityLabel={'Eliminar ' + name} onPress={() => setRemoving(source)}>Eliminar</Button>
              </View>
            </View>;
          })}
          {customCount >= maxCustomSources && <Text style={body}>Ya has añadido las tres plataformas personalizadas. Para añadir otra, elimina una de ellas.</Text>}
          {!wide && addButton}
        </>}

        {draft && <View style={[styles.form, custom && !wide && styles.compactForm]}>
          {editing?.declaredAt ? (
            <View style={styles.provider}>
              <ReviewSourceLink source={editing} />
              <Pressable accessibilityRole="button" disabled={busy} style={styles.linkAction} aria-expanded={draft.url !== undefined}
                accessibilityState={{ expanded: draft.url !== undefined, disabled: busy }}
                onPress={() => change({ url: draft.url === undefined ? editing.url : undefined })}>
                <Text style={[label, { color: theme.link }]}>{draft.url === undefined ? 'Cambiar enlace' : 'Mantener enlace actual'}</Text>
              </Pressable>
            </View>
          ) : editing || available.length === 1 ? (!custom && <Text accessibilityRole="header" style={label}>{providerNames[draft.provider]}</Text>) :
            <View style={styles.field}>
              <Text style={label}>Plataforma</Text>
              <SimpleDropdown value={draft.provider} options={available.map(value => ({ value, label: providerNames[value] }))}
                accessibilityLabel="Plataforma" disabled={busy} keyboardNavigation presentation="portal"
                onSelect={provider => { if (provider !== draft.provider) edit(provider); }} />
            </View>}
          {custom && <View style={styles.field}>
            <Text style={label}>Nombre de la plataforma</Text>
            <TextInput accessibilityLabel="Nombre de la plataforma" value={draft.customName} editable={!busy} maxLength={48}
              onChangeText={customName => change({ customName })} autoCorrect={false}
              placeholder="Ej. Unobravo" placeholderTextColor={theme.textMuted} style={inputStyle} />
          </View>}
          {draft.url !== undefined && <View style={styles.field}>
            <Text style={label}>Enlace a tu perfil individual</Text>
            <TextInput accessibilityLabel="Enlace a tu perfil individual" value={draft.url} editable={!busy} maxLength={4096}
              onChangeText={url => change({ url })} keyboardType="url" autoCapitalize="none" autoCorrect={false}
              placeholder="https://" placeholderTextColor={theme.textMuted} style={inputStyle} />
            <Text style={body}>{custom ? 'Usa el enlace público. Se mostrará el dominio.' :
              draft.provider === 'GOOGLE' ? 'En Google, pulsa «Compartir» y «Copiar enlace».' :
              'Copia el enlace público donde aparecen tus valoraciones.'}</Text>
          </View>}
          <View style={styles.fields}>
            <View style={[styles.field, styles.number]}>
              <Text style={label}>N.º de reseñas</Text>
              <TextInput accessibilityLabel="Número de valoraciones" value={draft.count} editable={!busy} keyboardType="number-pad"
                onChangeText={count => change({ count })} placeholder="38" placeholderTextColor={theme.textMuted} style={inputStyle} />
            </View>
            <View style={[styles.field, styles.number]}>
              <Text style={label}>Nota media (1–5)</Text>
              <TextInput accessibilityLabel="Nota media sobre 5" value={draft.rating} editable={!busy} keyboardType="decimal-pad"
                onChangeText={rating => change({ rating })} placeholder="4,9" placeholderTextColor={theme.textMuted} style={inputStyle} />
            </View>
          </View>
          <Pressable style={styles.confirm} accessibilityRole="checkbox" accessibilityLabel="Confirmo que el perfil es mío y las cifras son correctas"
            accessibilityState={{ checked: draft.confirmed, disabled: busy }} aria-checked={draft.confirmed}
            disabled={busy} onPress={() => change({ confirmed: !draft.confirmed })}>
            <Ionicons name={draft.confirmed ? 'checkbox' : 'square-outline'} size={22} color={theme.primary} />
            <Text style={[body, { flex: 1 }]}>Confirmo que el perfil es mío y las cifras son correctas.</Text>
          </Pressable>
        </View>}
        {removing && <>
          <Text style={label}>¿Eliminar {sourceName(removing)}?</Text>
          <Text style={body}>Se quitarán el enlace y sus valoraciones. Conservarás tus opiniones de HERA.</Text>
        </>}
        {!!error && <Text accessibilityRole="alert" style={[body, { color: theme.error }]}>{error}</Text>}
        {(removing || draft) && <View style={styles.actions}>
          <Button variant={removing ? 'danger' : 'primary'} loading={busy} onPress={() => void submit()}>
            {removing ? 'Confirmar eliminación' : 'Guardar valoraciones'}
          </Button>
          <Button variant="ghost" style={styles.cancel} disabled={busy} onPress={cancel}>Cancelar</Button>
        </View>}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 14, width: '100%', maxWidth: 640 },
  wideSection: { maxWidth: 970 },
  overview: { gap: 24 },
  panel: { borderWidth: 1, borderRadius: 14, padding: 16 },
  wideForm: { flexDirection: 'row-reverse', alignItems: 'flex-start', padding: 24, gap: 36 },
  content: { gap: 12, minWidth: 0 },
  wideContent: { flex: 1 },
  preview: { gap: 4, padding: 12, borderRadius: 12 },
  widePreview: { width: 300, padding: 22, gap: 12 },
  summary: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  wideSummary: { flexDirection: 'column', alignItems: 'flex-start', gap: 12 },
  previewCopy: { gap: 2, flexShrink: 1, minWidth: 128 },
  compactCaption: { fontSize: 13, lineHeight: 18 },
  count: { fontSize: 16, lineHeight: 21 },
  wideCount: { fontSize: 21, lineHeight: 28 },
  score: { flexDirection: 'row', flexWrap: 'wrap', flexShrink: 1, columnGap: 8, alignItems: 'center', justifyContent: 'center' },
  sourceScore: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  rating: { fontSize: 26, lineHeight: 32 },
  wideRating: { fontSize: 38, lineHeight: 44 },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10, paddingBottom: 14, borderBottomWidth: 1 },
  details: { flexGrow: 1, flexShrink: 1, flexBasis: 218, gap: 3 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  cancel: { paddingHorizontal: 10 },
  provider: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: 10 },
  linkAction: { minHeight: 44, justifyContent: 'center' },
  form: { gap: 12 },
  compactForm: { gap: 8 },
  field: { gap: 5 },
  fields: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  number: { flex: 1, minWidth: 120 },
  input: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, minHeight: 46, fontSize: 16 },
  confirm: { flexDirection: 'row', alignItems: 'center', gap: 9, minHeight: 44 },
});
