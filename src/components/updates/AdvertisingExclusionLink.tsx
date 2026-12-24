import React from 'react';
import { Linking, Text } from 'react-native';
import { useTheme } from '../../contexts/ThemeContext';

export function AdvertisingExclusionLink() {
  const { theme } = useTheme();
  return (
    <Text
      accessibilityRole="link"
      style={{ color: theme.primary, fontFamily: theme.fontSans, fontSize: 14, lineHeight: 21, textDecorationLine: 'underline' }}
      onPress={() => void Linking.openURL('https://www.aepd.es/areas-de-actuacion/publicidad-no-deseada')}
    >
      Información de la AEPD sobre listas de exclusión publicitaria
    </Text>
  );
}
