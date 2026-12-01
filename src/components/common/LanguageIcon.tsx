import React from 'react';
import { View } from 'react-native';
import { DeferredFlagImage } from './DeferredFlagImage';
import Ionicons from '@expo/vector-icons/Ionicons';
import { languageFlags } from '../../constants/languageFlags';
import { useTheme } from '../../contexts/ThemeContext';

// Decorative reference only: the language name remains the accessible label.
export function LanguageIcon({ language }: { language: string }) {
  const { theme } = useTheme();
  const flag = languageFlags[language];
  return <View accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ width: 24, height: 18, justifyContent: 'center', alignItems: 'center', flexShrink: 0, borderRadius: 3, overflow: 'hidden' }}>
    {flag ? <DeferredFlagImage code={flag} /> : <Ionicons name={language.endsWith('-sign') ? 'hand-left-outline' : 'globe-outline'} size={18} color={theme.primary} />}
  </View>;
}
export const renderLanguageIcon = (language: string) => <LanguageIcon language={language} />;
