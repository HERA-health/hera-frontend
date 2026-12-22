import React from 'react';
import { View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useTheme } from '../../contexts/ThemeContext';
import { formatRating } from '../../utils/reviewSources';

export function ReviewStars({ rating }: { rating: number }) {
  const { theme } = useTheme();
  return (
    <View accessible accessibilityLabel={formatRating(rating) + ' sobre 5'}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 2, minHeight: 22 }}>
      {[0, 1, 2, 3, 4].map(index => {
        const fill = Math.min(1, Math.max(0, rating - index));
        return (
          <View key={index}>
            <Ionicons name="star" size={15} color={fill === 1 ? theme.warningAmber : theme.border} />
            {fill > 0 && fill < 1 && (
              <View style={{ position: 'absolute', width: `${fill * 100}%`, overflow: 'hidden' }}>
                <Ionicons name="star" size={15} color={theme.warningAmber} style={{ width: 15 }} />
              </View>
            )}
          </View>
        );
      })}
    </View>
  );
}
