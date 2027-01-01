import React, { useState } from 'react';
import { View } from 'react-native';
import { getErrorMessage } from '../../constants/errors';
import { getReferralPreferences, saveReferralPreferences, type ReferralPreferences } from '../../services/referralService';
import { ReferralCheck, ReferralField, ReferralText, styles } from './ReferralElements';
import { DetailDialog } from '../../components/professional/patient-detail/PatientDetailPrimitives';
import { WorkflowButton as Button, WorkflowColumns, WorkflowHint } from './WorkflowUI';

export function DirectoryReferralPreferences() {
  const [preferences, setPreferences] = useState<ReferralPreferences | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);

  const update = async (value?: ReferralPreferences) => {
    if (busy) return;
    setBusy(true);
    setSaved(false);
    setError('');
    try {
      if (value) {
        await saveReferralPreferences(value);
        setPreferences(null);
        setSaved(true);
      } else {
        setPreferences(await getReferralPreferences());
      }
    } catch (err) {
      setError(getErrorMessage(err, 'No se pudo actualizar la disponibilidad. Vuelve a intentarlo.'));
    } finally {
      setBusy(false);
    }
  };

  return <>
    <Button variant="outline" loading={busy && !preferences} onPress={() => void update()}>Disponibilidad en el Directorio</Button>
    {saved && <WorkflowHint>Disponibilidad guardada.</WorkflowHint>}
    {preferences ? <ReferralPreferencesForm initial={preferences} busy={busy} error={error}
      onCancel={() => {setPreferences(null); setError('');}}
      onSave={value => void update(value)} /> : error ? <ReferralText error>{error}</ReferralText> : null}
  </>;
}

export function ReferralPreferencesForm({ initial, busy, error, onSave, onCancel }: { initial: ReferralPreferences; busy: boolean; error?: string; onSave: (value: ReferralPreferences) => void; onCancel: () => void }) {
  const [accepts, setAccepts] = useState(initial.acceptsReferrals);
  const [capabilities, setCapabilities] = useState(initial.referralCapabilities);
  const [exclusions, setExclusions] = useState(initial.referralExclusions);
  const [capability, setCapability] = useState('');
  const [exclusion, setExclusion] = useState('');
  const collect = (values: string[], pending: string) => [...new Set([...values, pending.trim()].filter(Boolean))];
  return <DetailDialog visible title="Disponibilidad en el Directorio" busy={busy} onClose={onCancel} maxWidth={940}
    footer={<>
      {error ? <ReferralText error>{error}</ReferralText> : null}
      <Button loading={busy} onPress={() => onSave({ acceptsReferrals: accepts, referralCapabilities: collect(capabilities, capability), referralExclusions: collect(exclusions, exclusion) })}>Guardar disponibilidad</Button>
    </>}>
    <WorkflowHint>Elige si otros profesionales pueden encontrarte en el Directorio para consultar tu perfil. Las derivaciones privadas se gestionan desde Colaboradores.</WorkflowHint>
    <ReferralCheck label="Estoy disponible para recibir solicitudes en el Directorio" checked={accepts} onChange={setAccepts} disabled={busy} />
    <WorkflowHint>Tus colaboradores con un reparto vigente pueden seguir proponiéndote casos privados. Tú decides si aceptas cada propuesta.</WorkflowHint>
    <WorkflowColumns>
      <View style={{ gap: 12 }}><ReferralField label="Capacidades y poblaciones atendidas" placeholder="Ej. terapia de pareja o población adulta" hint="Añade una por una, hasta 20. El texto pendiente también se guarda." value={capability} onChangeText={setCapability} editable={!busy && capabilities.length < 20} maxLength={100} /><Button size="small" variant="outline" disabled={busy || !capability.trim() || capabilities.length >= 20} onPress={() => { setCapabilities(collect(capabilities, capability)); setCapability(''); }}>Añadir capacidad</Button><View style={styles.row}>{capabilities.map(value => <Button key={value} size="small" variant="secondary" accessibilityLabel={`Quitar capacidad: ${value}`} disabled={busy} onPress={() => setCapabilities(current => current.filter(item => item !== value))}>{value} ×</Button>)}</View></View>
      <View style={{ gap: 12 }}><ReferralField label="Criterios de exclusión" placeholder="Describe un caso que no puedas asumir" hint="Añade uno por uno, hasta 20. No incluyas información de pacientes." value={exclusion} onChangeText={setExclusion} editable={!busy && exclusions.length < 20} maxLength={100} /><Button size="small" variant="outline" disabled={busy || !exclusion.trim() || exclusions.length >= 20} onPress={() => { setExclusions(collect(exclusions, exclusion)); setExclusion(''); }}>Añadir exclusión</Button><View style={styles.row}>{exclusions.map(value => <Button key={value} size="small" variant="secondary" accessibilityLabel={`Quitar exclusión: ${value}`} disabled={busy} onPress={() => setExclusions(current => current.filter(item => item !== value))}>{value} ×</Button>)}</View></View>
    </WorkflowColumns>
    <WorkflowHint>Son declaraciones tuyas. La verificación de credenciales se muestra por separado. Cada solicitud requiere tu aceptación.</WorkflowHint>
  </DetailDialog>;
}
