import React from 'react';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useTheme } from '../../contexts/ThemeContext';
import { sourceLink, type ReviewSource } from '../../utils/reviewSources';

export function ReviewSourceLink({ source, profile = false }: { source: ReviewSource; profile?: boolean }) {
  const { theme } = useTheme();
  const { label, domain, accessibilityLabel } = sourceLink(source, profile);
  const color = profile ? theme.textPrimary : theme.link;
  return <a href={source.url} target="_blank" rel="noopener noreferrer" aria-label={accessibilityLabel} style={{
    alignSelf: 'flex-start', maxWidth: '100%', minHeight: 44, gap: 5,
    display: 'inline-flex', alignItems: 'center', color, fontFamily: theme.fontSansSemiBold,
    textDecoration: 'none', fontSize: profile ? 17 : 15, lineHeight: '22px', overflowWrap: 'anywhere',
  }}>
    <span>{label}{' '}
      <span style={{ display: 'inline-flex', verticalAlign: 'middle' }} aria-hidden>
        <Ionicons name="arrow-up-outline" style={{ transform: [{ rotate: '45deg' }] }} size={15} color={color} />
      </span>
      {domain && <span style={{ display: 'block', fontFamily: theme.fontSans, color: theme.textSecondary, fontSize: 13 }}>{domain}</span>}
    </span>
  </a>;
}
