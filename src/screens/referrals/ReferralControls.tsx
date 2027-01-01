import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { AnimatedPressable, Button } from '../../components/common';
import { useTheme } from '../../contexts/ThemeContext';

export function ReferralPagination({
  page,
  hasMore,
  loading,
  onChange,
  total,
}: {
  total?: number;
  page: number;
  hasMore: boolean;
  loading: boolean;
  onChange: (page: number) => void;
}) {
  const { theme } = useTheme();
  if (page === 0 && !hasMore) {
    if (!total) return null;
    return (
      <Text style={{ color: theme.textSecondary, fontFamily: theme.fontSans, fontSize: 13 }}>
        {total === 1 ? '1 derivación' : total + ' derivaciones'}
      </Text>
    );
  }
  return (
    <View style={[controlStyles.pagination, { borderTopColor: theme.border }]}>
      <Text style={{ color: theme.textSecondary, fontFamily: theme.fontSans, fontSize: 13 }}>
        {total != null && total > 0
          ? 'Mostrando ' +
            (page * 20 + 1) +
            '–' +
            Math.min(total, (page + 1) * 20) +
            ' de ' +
            total +
            ' derivaciones'
          : 'Página ' + (page + 1)}
      </Text>
      <View style={controlStyles.actions}>
        <PageArrow
          label="Página anterior"
          icon="chevron-back"
          disabled={page === 0 || loading}
          onPress={() => onChange(page - 1)}
        />
        {total != null &&
          total > 0 &&
          [page - 1, page, page + 1]
            .filter((index) => index >= 0 && index < Math.ceil(total / 20))
            .map((index) => (
              <AnimatedPressable
                key={index}
                accessibilityRole="button"
                accessibilityLabel={'Página ' + (index + 1)}
                accessibilityState={{ selected: page === index, disabled: loading }}
                disabled={loading}
                onPress={() => onChange(index)}
                style={[
                  controlStyles.pageButton,
                  {
                    backgroundColor: page === index ? theme.successLight : theme.bgCard,
                    borderColor: page === index ? theme.secondaryDark : theme.border,
                  },
                ]}
              >
                <Text style={{ color: theme.textPrimary, fontFamily: theme.fontSansSemiBold }}>
                  {index + 1}
                </Text>
              </AnimatedPressable>
            ))}
        <PageArrow
          label="Página siguiente"
          icon="chevron-forward"
          disabled={!hasMore || loading}
          onPress={() => onChange(page + 1)}
        />
      </View>
    </View>
  );
}

function PageArrow({
  label,
  icon,
  disabled,
  onPress,
}: {
  label: string;
  icon: 'chevron-back' | 'chevron-forward';
  disabled: boolean;
  onPress: () => void;
}) {
  const { theme } = useTheme();
  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[
        controlStyles.pageButton,
        { borderColor: theme.border, backgroundColor: theme.bgCard, opacity: disabled ? 0.45 : 1 },
      ]}
    >
      <Ionicons name={icon} size={18} color={theme.textSecondary} />
    </AnimatedPressable>
  );
}

export function ReferralLoadError({
  message,
  onRetry,
  loading = false,
}: {
  message: string;
  onRetry?: () => void;
  loading?: boolean;
}) {
  const { theme } = useTheme();
  return (
    <View style={[controlStyles.error, { backgroundColor: theme.bgCard, borderColor: theme.border }]}>
      <Ionicons name="alert-circle-outline" size={22} color={theme.error} />
      <Text
        accessibilityRole="alert"
        style={{
          flex: 1,
          minWidth: 160,
          color: theme.textSecondary,
          fontFamily: theme.fontSans,
          fontSize: 14,
          lineHeight: 22,
        }}
      >
        {message}
      </Text>
      {onRetry ? (
        <Button
          size="small"
          variant="ghost"
          loading={loading}
          style={controlStyles.action}
          icon={<Ionicons name="refresh-outline" size={16} color={theme.link} />}
          onPress={onRetry}
        >
          Reintentar
        </Button>
      ) : null}
    </View>
  );
}

export const controlStyles = StyleSheet.create({
  actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
  action: { minHeight: 44, alignSelf: 'flex-start', borderRadius: 10 },
  toolbar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-end',
    gap: 16,
    padding: 18,
    borderWidth: 1,
    borderRadius: 16,
  },
  filter: { flexGrow: 1, flexBasis: 210, maxWidth: 300, gap: 8 },
  label: { fontSize: 12, lineHeight: 18 },
  pagination: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 16,
    marginTop: 4,
    borderTopWidth: 1,
  },
  pageButton: {
    width: 44,
    height: 44,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  error: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 12,
    padding: 18,
    borderWidth: 1,
    borderRadius: 16,
  },
});
