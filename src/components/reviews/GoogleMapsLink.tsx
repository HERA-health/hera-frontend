import React, { useState } from 'react';
import { Linking, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Button } from '../common/Button';
import { useTheme } from '../../contexts/ThemeContext';
import { googlePlaceUrl } from '../../services/googleReviewSourceService';

export function GoogleMapsLink({ placeId, label }: { placeId: string; label: string }) {
  const { theme } = useTheme();
  const [failed, setFailed] = useState(false);
  return <View style={{ alignSelf: 'flex-start', maxWidth: '100%' }}>
    <Button variant="ghost" accessibilityRole="link" accessibilityLabel={label}
      icon={<Ionicons name="open-outline" size={15} color={theme.link} />} iconPosition="right" onPress={() => {
      setFailed(false);
      void Linking.openURL(googlePlaceUrl(placeId)).catch(() => setFailed(true));
    }}>{label}</Button>
    {failed && <Text accessibilityRole="alert" style={{ color: theme.error }}>No se ha podido abrir Google Maps. Inténtalo de nuevo.</Text>}
  </View>;
}
