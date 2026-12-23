import React from 'react';
import { Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useTheme } from '../../contexts/ThemeContext';

export function ParticipantName({ children }: { children: string }) {
  const { theme } = useTheme();
  return <Text style={{ color: theme.textPrimary, fontFamily: theme.fontSansBold }}>{children}</Text>;
}

export function ProfessionalEmail({ email }: { email: string }) {
  const { theme } = useTheme();
  return (
    <Text selectable style={{
      color: theme.textPrimary, fontFamily: theme.fontSansSemiBold, fontSize: 15, lineHeight: 21,
      maxWidth: '100%', writingDirection: 'ltr',
    }}>{email}</Text>
  );
}

export function ProposalRecipient({ name, email }: { name?: string; email: string }) {
  const { theme } = useTheme();
  return (
    <View style={{ gap: 4, padding: 12, borderRadius: 12, backgroundColor: theme.bgMuted }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
        <Ionicons name="mail-outline" size={17} color={theme.textSecondary} />
        <Text style={{ flex: 1, color: theme.textSecondary, fontFamily: theme.fontSans, fontSize: 14, lineHeight: 20 }}>
          Enviar a{name ? <> <ParticipantName>{name}</ParticipantName></> : null}
        </Text>
      </View>
      <ProfessionalEmail email={email} />
    </View>
  );
}
