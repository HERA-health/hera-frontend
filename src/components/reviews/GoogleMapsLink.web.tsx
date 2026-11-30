import React from 'react';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useTheme } from '../../contexts/ThemeContext';
import { googlePlaceUrl } from '../../services/googleReviewSourceService';

export function GoogleMapsLink({ placeId, label }: { placeId: string; label: string }) {
  const { theme } = useTheme();
  return <a href={googlePlaceUrl(placeId)} target="_blank" rel="noopener noreferrer" aria-label={label} style={{
    alignSelf: 'flex-start', maxWidth: '100%', minHeight: 44, gap: 5,
    display: 'inline-flex', alignItems: 'center', color: theme.link, fontFamily: theme.fontSansSemiBold,
    textDecoration: 'underline', textUnderlineOffset: 3, fontSize: 14,
  }}>{label}<Ionicons name="open-outline" size={15} color={theme.link} aria-hidden /></a>;
}
