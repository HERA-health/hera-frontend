import React, { useEffect, useState } from 'react';
import { Image, Linking, Platform, StyleSheet, Text, TextInput, View } from 'react-native';
import { getWebAppUrl } from '../../config/api';
import { useTheme } from '../../contexts/ThemeContext';
import { getErrorMessage } from '../../constants/errors';
import {
  getGoogleReviewSource, linkGoogleReviewSource, resolveGoogleReviewLink, unlinkGoogleReviewSource,
  type GoogleReviewSource,
} from '../../services/googleReviewSourceService';
import { Button } from '../common/Button';
import { GoogleMapsLink } from '../reviews/GoogleMapsLink';
import { GooglePlaceWidget, googleWidgetAvailable } from '../reviews/GooglePlaceWidget';
import { ProfileEditorSection } from './ProfileEditorSection';

type Step = 'loading' | 'loadError' | 'linked' | 'url' | 'search' | 'preview' | 'unlink';

export function GoogleReviewsEditor({ wide }: { wide: boolean }) {
  const { theme } = useTheme();
  const [step, setStep] = useState<Step>('loading');
  const [source, setSource] = useState<GoogleReviewSource | null>(null);
  const [enabled, setEnabled] = useState(false);
  const [url, setUrl] = useState('');
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState('');
  const [candidate, setCandidate] = useState('');
  const [ready, setReady] = useState(false);
  const [widgetFailed, setWidgetFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [reload, setReload] = useState(0);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    void getGoogleReviewSource().then(data => {
      if (!active) return;
      setSource(data.source);
      setEnabled(data.widgetEnabled && googleWidgetAvailable);
      setStep(data.source ? 'linked' : 'url');
    }).catch(() => { if (active) setStep('loadError'); });
    return () => { active = false; };
  }, [reload]);

  function go(next: Step) {
    setError('');
    setReady(false);
    setWidgetFailed(false);
    setStep(next);
  }
  function preview(id: string) {
    setCandidate(id);
    go('preview');
  }
  async function run(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError('');
    try { await action(); }
    catch (cause) { setError(getErrorMessage(cause, 'No se pudo completar la operación. Vuelve a intentarlo.')); }
    finally { setBusy(false); }
  }
  function findLink() {
    void run(async () => {
      const id = await resolveGoogleReviewLink(url.trim());
      if (id) preview(id);
      else { go('search'); setError('No se ha podido identificar una sola ficha. Busca tu consulta por nombre y localidad.'); }
    });
  }
  function retryWidget() {
    setWidgetFailed(false);
    setReady(false);
    setAttempt(value => value + 1);
  }
  const body = { color: theme.textSecondary, fontFamily: theme.fontSans, lineHeight: 21 };
  const label = { color: theme.textPrimary, fontFamily: theme.fontSansBold, fontSize: 16 };
  const inputStyle = [styles.input, { backgroundColor: theme.bgElevated, color: theme.textPrimary, borderColor: theme.border, fontFamily: theme.fontSans }];
  return <ProfileEditorSection wide={wide} title="Google Maps"
    icon={<Image accessible={false} source={require('../../../assets/google-maps.png')} style={{ width: 30, height: 30 }} />}
    description="Tus pacientes podrán ver el total de valoraciones, leer las opiniones que ofrece Google y abrir la ficha completa.">
    {step === 'loading' && <Text accessibilityLiveRegion="polite" style={body}>Cargando vinculación…</Text>}
    {step === 'loadError' && <><Text accessibilityRole="alert" style={body}>No se ha podido cargar la vinculación.</Text>
      <Button variant="outline" onPress={() => { go('loading'); setReload(value => value + 1); }}>Volver a cargar</Button></>}
    {step === 'linked' && source && <>
      <Text accessibilityRole="header" style={label}>Ficha vinculada</Text>
      {enabled && !widgetFailed && <GooglePlaceWidget mode="preview" value={source.placeId} key={attempt} onError={() => setWidgetFailed(true)} />}
      <Text style={body}>{widgetFailed ? 'Ahora mismo solo se puede consultar la ficha en Maps.' : 'Puedes abrir la ficha vinculada en Google Maps.'}</Text>
      <GoogleMapsLink placeId={source.placeId} label="Ver en Google Maps" />
      <View style={styles.actions}>
        {enabled && <Button variant="ghost" onPress={() => go('url')}>Cambiar ficha</Button>}
        <Button variant="ghost" onPress={() => go('unlink')}>Desvincular</Button>
      </View>
    </>}
    {step === 'unlink' && source && <>
      <Text style={label}>¿Desvincular la ficha?</Text>
      <Text style={body}>Tu perfil dejará de mostrar las opiniones de Google y el enlace a la ficha.</Text>
      <View style={styles.actions}>
        <Button variant="danger" loading={busy} onPress={() => void run(async () => {
          await unlinkGoogleReviewSource(); setSource(null); setUrl(''); setQuery(''); setSearch(''); go('url');
        })}>Confirmar desvinculación</Button>
        <Button variant="ghost" disabled={busy} onPress={() => go('linked')}>Cancelar</Button>
      </View>
    </>}
    {(step === 'url' || step === 'search') && !enabled && <>
      <Text style={body}>{Platform.OS === 'web' ? 'La vinculación con Google Maps no está disponible en este momento.'
        : 'Puedes buscar y confirmar tu ficha en la versión web de HERA.'}</Text>
      {Platform.OS !== 'web' && <Button variant="outline" onPress={() => void run(async () => {
        await Linking.openURL(getWebAppUrl() + '/ProfessionalProfile/seccion?tab=reviews');
      })}>Abrir el editor web</Button>}
    </>}
    {step === 'url' && enabled && <>
      <Text style={label}>Enlace de tu ficha de Google Maps</Text>
      <TextInput accessibilityLabel="Enlace de tu ficha de Google Maps" value={url} onChangeText={setUrl} maxLength={4096}
        editable={!busy} autoCapitalize="none" autoCorrect={false} keyboardType="url" placeholder="Pega aquí el enlace de tu ficha"
        placeholderTextColor={theme.textMuted} onSubmitEditing={url.trim() ? findLink : undefined} style={inputStyle} />
      <Text style={body}>En Google Maps, abre tu ficha y elige «Compartir» y «Copiar enlace».</Text>
      <View style={styles.actions}>
        <Button fullWidth={!wide} disabled={!url.trim()} loading={busy} onPress={findLink}>Buscar mi ficha</Button>
        <Button variant="ghost" disabled={busy} onPress={() => go('search')}>Buscar por nombre</Button>
      </View>
    </>}
    {step === 'search' && enabled && <>
      <Text style={label}>Nombre y localidad de tu consulta</Text>
      <TextInput accessibilityLabel="Nombre y localidad de tu consulta" placeholder="Nombre de la consulta y localidad"
        placeholderTextColor={theme.textMuted} value={query} onChangeText={setQuery} maxLength={200} style={inputStyle} />
      <View style={styles.actions}>
        <Button disabled={!query.trim()} onPress={() => { setError(''); setSearch(query.trim()); retryWidget(); }}>Buscar en Google Maps</Button>
        <Button variant="ghost" onPress={() => go('url')}>Cambiar enlace</Button>
      </View>
      {Boolean(search) && !widgetFailed && <GooglePlaceWidget mode="search" key={attempt} value={search}
        onSelect={preview} onError={() => setWidgetFailed(true)} />}
    </>}
    {step === 'preview' && <>
      <Text accessibilityRole="header" style={label}>¿Es esta tu ficha profesional?</Text>
      {!widgetFailed && <GooglePlaceWidget mode="preview" key={attempt} value={candidate} onReady={() => setReady(true)}
        onError={() => { setWidgetFailed(true); setReady(false); }} />}
      <Text style={[body, { backgroundColor: theme.navigationActive, borderRadius: 8, padding: 12 }]}>Si trabajas en un centro, elige la ficha que recoge las valoraciones de tu consulta individual.</Text>
      <View style={styles.actions}>
        <Button fullWidth={!wide} disabled={!ready} loading={busy} onPress={() => void run(async () => {
          const saved = await linkGoogleReviewSource(candidate); setSource(saved); go('linked');
        })}>Vincular esta ficha</Button>
        <Button variant="ghost" disabled={busy} onPress={() => go('url')}>Cambiar enlace</Button>
      </View>
    </>}
    {widgetFailed && (step === 'preview' || step === 'search') && <>
      <Text accessibilityRole="alert" style={body}>Google no ha podido cargar la ficha. Puedes reintentar o corregir la búsqueda.</Text>
      <Button variant="outline" onPress={retryWidget}>Volver a intentar</Button>
    </>}
    {source && ['url', 'search', 'preview'].includes(step) && <Button disabled={busy} variant="ghost" onPress={() => go('linked')}>Conservar ficha actual</Button>}
    {!!error && <Text accessibilityRole="alert" style={[body, { color: theme.error }]}>{error}</Text>}
  </ProfileEditorSection>;
}

const styles = StyleSheet.create({
  input: { borderWidth: 1, borderRadius: 10, minHeight: 46, paddingHorizontal: 12, fontSize: 16 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
});
