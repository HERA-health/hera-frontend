import React, { useEffect, useState } from 'react';
import { Switch, Text, View } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { useTheme } from '../../contexts/ThemeContext';
import { readUpdatePreference, updateSubscription } from '../../services/productUpdates';
import { AdvertisingExclusionLink } from './AdvertisingExclusionLink';
import { Button } from '../common/Button';

type Placement = 'account' | 'history' | 'offer';

export function UpdateSubscription({ placement = 'account' }: { placement?: Placement }) {
  // A retained screen may have a stale value after a change elsewhere.
  const focused = useIsFocused();
  return focused ? <SubscriptionControl placement={placement} /> : null;
}

function SubscriptionControl({ placement }: { placement: Placement }) {
  const { theme: t } = useTheme();
  const [enabled, setEnabled] = useState<boolean>();
  const [invited, setInvited] = useState(false);
  const compact = placement !== 'account';
  const [optedOut, setOptedOut] = useState(false);
  const [pending, setPending] = useState(true);
  const [error, setError] = useState('');
  async function sync(next?: boolean) {
    setPending(true);
    setError('');
    try {
      if (next === undefined) {
        const preference = await readUpdatePreference();
        setEnabled(preference.subscribed);
        setInvited(preference.canInvite === true);
      } else {
        const subscribed = await updateSubscription(next);
        setEnabled(subscribed);
        setOptedOut(!subscribed);
      }
    } catch (e) {
      const verify = next && (e as { response?: { status?: number } })?.response?.status === 403;
      setError(
        verify
          ? 'Verifica tu correo antes de suscribirte.'
          : 'No hemos podido confirmar tu preferencia. Vuelve a intentarlo.'
      );
      if (!verify) setEnabled(undefined);
    } finally {
      setPending(false);
    }
  }
  useEffect(() => {
    void sync();
  }, []);
  // Keep the offer unobtrusive. Existing decisions can be changed in Account or History.
  if (placement === 'offer' && !invited) return null;
  const label = 'Recibir novedades de HERA por correo';
  return (
    <View
      style={[
        { gap: 10 },
        compact && {
          paddingHorizontal: 14,
          paddingVertical: 12,
          borderRadius: 12,
          backgroundColor: t.bgMuted,
        },
      ]}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Text
          style={{
            flex: 1,
            fontFamily: t.fontSansSemiBold,
            color: t.textPrimary,
            fontSize: compact ? 15 : 16,
          }}
        >
          {label}
        </Text>
        {enabled !== undefined && (
          <Switch
            accessibilityLabel={label}
            value={enabled}
            disabled={pending}
            onValueChange={(value) => void sync(value)}
            trackColor={{ false: t.textMuted, true: t.actionPrimary }}
            ios_backgroundColor={t.borderStrong}
          />
        )}
      </View>
      {!compact && (
        <Text style={{ fontFamily: t.fontSans, color: t.textSecondary, fontSize: 15, lineHeight: 21 }}>
          Te escribiremos de vez en cuando para contarte las mejoras más importantes. Puedes darte de baja
          cuando quieras. Seguirás recibiendo los avisos de tus citas y de tu cuenta.
        </Text>
      )}
      {optedOut && !pending && enabled === false && <AdvertisingExclusionLink />}
      {pending && (
        <Text style={{ color: t.textSecondary }}>
          {enabled === undefined ? 'Consultando tu preferencia…' : 'Guardando…'}
        </Text>
      )}
      {!!error && (
        <Text accessibilityRole="alert" style={{ color: t.error }}>
          {error}
        </Text>
      )}
      {enabled === undefined && !pending && (
        <Button variant="outline" onPress={() => void sync()}>
          Volver a consultar
        </Button>
      )}
    </View>
  );
}
