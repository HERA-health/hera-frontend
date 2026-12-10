import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SimpleDropdown, type SimpleDropdownProps } from '../../components/common/SimpleDropdown';
import { useTheme } from '../../contexts/ThemeContext';
export { CalendarField as CommissionDateField } from '../../components/scheduling/CalendarField';

export function CommissionSelect<T extends string | number>(props: SimpleDropdownProps<T>) {
  const { theme } = useTheme();
  return <View style={styles.field}>
    {props.accessibilityLabel ? <Text style={[styles.label, { color: theme.textPrimary, fontFamily: theme.fontSansSemiBold }]}>{props.accessibilityLabel}</Text> : null}
    <SimpleDropdown {...props} presentation="portal" selectionIndicator="radio" highlightSelection={false} maxHeight={300} />
  </View>;
}

const styles = StyleSheet.create({field:{gap:7},label:{fontSize:14}});
