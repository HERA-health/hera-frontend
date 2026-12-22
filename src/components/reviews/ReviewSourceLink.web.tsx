import React from 'react';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useTheme } from '../../contexts/ThemeContext';

export function ReviewSourceLink({ url, label, profile = false }: { url: string; label: string; profile?: boolean }) {
  const { theme } = useTheme();
  const color = profile ? theme.textPrimary : theme.link;
  return <a href={url} target="_blank" rel="noopener noreferrer" aria-label={label} style={{
    alignSelf: 'flex-start', maxWidth: '100%', minHeight: 44, gap: 5,
    display: 'inline-flex', alignItems: 'center', color, fontFamily: theme.fontSansSemiBold,
    textDecoration: 'none', fontSize: profile ? 17 : 15, lineHeight: '22px', overflowWrap: 'anywhere',
  }}>{label}<Ionicons name="arrow-up-outline" style={{ transform: [{ rotate: '45deg' }] }} size={15} color={color} aria-hidden /></a>;
}
