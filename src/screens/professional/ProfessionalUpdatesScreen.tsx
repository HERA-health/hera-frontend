import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, Text, View, useWindowDimensions } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useTheme } from '../../contexts/ThemeContext';
import { fetchUpdates, type Update } from '../../services/productUpdates';
import { UpdateSubscription } from '../../components/updates/UpdateSubscription';
import { UpdateDialog, UpdateImage } from '../../components/updates/UpdateDialog';
import { Button } from '../../components/common/Button';

const date = new Intl.DateTimeFormat('es-ES', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'Europe/Madrid',
});

export function ProfessionalUpdatesScreen() {
  const { theme: t } = useTheme();
  const mobile = useWindowDimensions().width < 760;
  const focused = useIsFocused();
  const [items, setItems] = useState<Update[]>();
  const [selected, setSelected] = useState<Update[]>([]);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!focused) {
      setSelected([]);
      setItems(undefined);
      return;
    }
    let current = true;
    setFailed(false);
    void fetchUpdates()
      .then((entries) => {
        if (!current) return;
        setItems(entries);
      })
      .catch(() => {
        if (current) setFailed(true);
      });
    return () => {
      current = false;
    };
  }, [focused, retry]);
  const opened = useCallback((id: string) => {
    setItems((old) => old?.map((i) => (i.id === id ? { ...i, unread: false } : i)));
  }, []);
  const body = { color: t.textSecondary, fontFamily: t.fontSans, fontSize: 16, lineHeight: 22 };
  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      <FlatList
        data={items ?? []}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{
          alignSelf: 'center',
          width: '100%',
          maxWidth: 1040,
          padding: mobile ? 16 : 32,
          gap: 16,
          paddingBottom: 50,
        }}
        ListHeaderComponent={
          <View style={{ gap: 9, marginBottom: 8 }}>
            <Text
              accessibilityRole="header"
              style={{ fontFamily: t.fontDisplay, fontSize: mobile ? 27 : 33, color: t.textPrimary }}
            >
              Novedades de HERA
            </Text>
            <Text style={body}>
              Aquí puedes volver a ver las mejoras de tu panel y descubrir cómo usarlas.
            </Text>
            {focused && <UpdateSubscription placement="history" />}
            {failed && (
              <View style={{ gap: 10, alignItems: 'flex-start' }}>
                <Text accessibilityRole="alert" style={body}>
                  No hemos podido cargar las novedades.
                </Text>
                <Button variant="outline" onPress={() => setRetry((n) => n + 1)}>
                  Volver a intentar
                </Button>
              </View>
            )}
          </View>
        }
        ListEmptyComponent={
          failed ? null : items ? (
            <Text style={body}>Cuando haya algo nuevo, te lo contaremos aquí.</Text>
          ) : (
            <ActivityIndicator color={t.primary} />
          )
        }
        renderItem={({ item }) => (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={item.title + (item.unread ? ', sin abrir' : '')}
            onPress={() => setSelected([item])}
            style={({ pressed }) => ({
              backgroundColor: pressed ? t.bgMuted : t.bgCard,
              borderWidth: 1,
              borderColor: t.border,
              borderRadius: 18,
              padding: mobile ? 16 : 24,
              flexDirection: mobile ? 'column' : 'row',
              alignItems: mobile ? 'stretch' : 'center',
              gap: mobile ? 14 : 24,
            })}
          >
            <View style={mobile ? undefined : { width: '32%' }}>
              <UpdateImage item={item} />
            </View>
            <View style={{ flexShrink: 1, flexGrow: 1, gap: 8 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                <Text style={[body, { fontSize: 14 }]}>{date.format(new Date(item.publishedAt))}</Text>
                {item.unread && (
                  <Text style={{ fontFamily: t.fontSansSemiBold, color: t.primary }}>● Sin abrir</Text>
                )}
              </View>
              <Text style={{ fontFamily: t.fontDisplay, fontSize: 23, color: t.textPrimary }}>
                {item.title}
              </Text>
              <Text style={body}>{item.summary}</Text>
              <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
                <Text style={{ fontFamily: t.fontSansSemiBold, fontSize: 15, color: t.primary }}>
                  Ver novedad
                </Text>
                <Ionicons name="arrow-forward" color={t.primary} size={16} />
              </View>
            </View>
          </Pressable>
        )}
      />
      {focused && <UpdateDialog items={selected} onClose={() => setSelected([])} onOpened={opened} />}
    </View>
  );
}
