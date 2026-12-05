import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { DeferredFlagImage } from '../common/DeferredFlagImage';
import countries from '../../assets/language-flags/countries.json';
import { useTheme } from '../../contexts/ThemeContext';

const countryKey = (name: string) => name.trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const byName = new Map<string, { code: string; label: string }>();
for (const [code, names] of Object.entries(countries)) {
  const country = { code, label: names[0] };
  for (const name of [code, ...names]) byName.set(countryKey(name), country);
}

export function MunicipalityCountry({ name }: { name: string }) {
  const { theme } = useTheme();
  const key = countryKey(name);
  const country = byName.get(key === 'esp' ? 'es' : key);
  const label = country?.label ?? name;
  return (
    <View accessible accessibilityLabel={`País: ${label}`} style={[styles.country, { backgroundColor: theme.navigationActive }]}>
      {country && <View accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.flag}>
        <DeferredFlagImage code={country.code} />
      </View>}
      <Text style={{ flexShrink: 1, fontFamily: theme.fontSans, color: theme.textPrimary, fontSize: 13 }}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  country: { maxWidth: '100%', flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 8 },
  flag: { width: 24, height: 18, borderRadius: 3, overflow: 'hidden' },
});
