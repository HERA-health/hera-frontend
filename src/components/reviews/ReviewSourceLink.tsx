import React, { useState } from 'react';
import { Linking, Pressable, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useTheme } from '../../contexts/ThemeContext';
import { sourceLink, type ReviewSource } from '../../utils/reviewSources';

export function ReviewSourceLink({ source, profile = false }: { source: ReviewSource; profile?: boolean }) {
  const { theme } = useTheme();
  const { label, domain, accessibilityLabel } = sourceLink(source, profile);
  const color = profile ? theme.textPrimary : theme.link;
  const [failed, setFailed] = useState(false);
  return <View style={{ alignSelf: 'flex-start', maxWidth: '100%' }}>
    <Pressable accessibilityRole="link" accessibilityLabel={accessibilityLabel}
      style={{ minHeight: 44, justifyContent: 'center' }}
      onPress={() => {
        setFailed(false);
        void Linking.openURL(source.url).catch(() => setFailed(true));
      }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
        <Text style={{ color, fontFamily: theme.fontSansSemiBold, fontSize: profile ? 17 : 15, lineHeight: 22, flexShrink: 1 }}>{label}</Text>
        <Ionicons name="arrow-up-outline" style={{ transform: [{ rotate: '45deg' }] }} size={15} color={color} />
      </View>
      {domain && <Text style={{ color: theme.textSecondary, fontSize: 13, lineHeight: 20, fontFamily: theme.fontSans }}>{domain}</Text>}
    </Pressable>
    {failed && <Text accessibilityRole="alert" style={{ color: theme.error }}>No se ha podido abrir el enlace. Inténtalo de nuevo.</Text>}
  </View>;
}
