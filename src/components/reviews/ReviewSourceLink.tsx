import React, { useState } from 'react';
import { Linking, Pressable, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useTheme } from '../../contexts/ThemeContext';

export function ReviewSourceLink({ url, label, profile = false }: { url: string; label: string; profile?: boolean }) {
  const { theme } = useTheme();
  const color = profile ? theme.textPrimary : theme.link;
  const [failed, setFailed] = useState(false);
  return <View style={{ alignSelf: 'flex-start', maxWidth: '100%' }}>
    <Pressable accessibilityRole="link" accessibilityLabel={label}
      style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 5 }}
      onPress={() => {
        setFailed(false);
        void Linking.openURL(url).catch(() => setFailed(true));
      }}>
      <Text style={{ color, fontFamily: theme.fontSansSemiBold, fontSize: profile ? 17 : 15, lineHeight: 22, flexShrink: 1 }}>{label}</Text>
      <Ionicons name="arrow-up-outline" style={{ transform: [{ rotate: '45deg' }] }} size={15} color={color} />
    </Pressable>
    {failed && <Text accessibilityRole="alert" style={{ color: theme.error }}>No se ha podido abrir el enlace. Inténtalo de nuevo.</Text>}
  </View>;
}
