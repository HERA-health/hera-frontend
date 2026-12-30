import React, { useEffect, useRef, useState } from 'react';
import { Image, Modal, Platform, Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useNavigation } from '@react-navigation/native';
import { useTheme } from '../../contexts/ThemeContext';
import { useAuth } from '../../contexts/AuthContext';
import type { AppNavigationProp } from '../../constants/types';
import { navigateProfessionalSection } from '../../navigation/professionalNavigation';
import { destinations, imageUrl, markOpened, type Update } from '../../services/productUpdates';
import { PROFESSIONAL_ASSISTANT_ENABLED } from '../../config/professionalAssistant';
import { ProfessionalAssistant } from '../professional/ProfessionalAssistant';
import { UpdateSubscription } from './UpdateSubscription';
import { Button } from '../common/Button';

export function UpdateImage({ item }: { item: Update }) {
  const [failed, setFailed] = useState(false);
  const { theme: t } = useTheme();
  if (failed) return null;
  return (
    <Image
      source={{ uri: imageUrl(item) }}
      onError={() => setFailed(true)}
      resizeMode="contain"
      accessible
      accessibilityLabel={item.alt}
      style={{
        width: '100%',
        aspectRatio: 2.32,
        backgroundColor: '#FFFDF9',
        borderRadius: 13,
        borderWidth: 1,
        borderColor: t.border,
      }}
    />
  );
}

type Props = {
  items: Update[];
  fromHome?: boolean;
  onClose: () => void;
  onOpened?: (id: string) => void;
};
export function UpdateDialog({ items, fromHome, onClose, onOpened }: Props) {
  const { theme: t } = useTheme();
  const { user } = useAuth();
  const navigation = useNavigation<AppNavigationProp>();
  const { width, height } = useWindowDimensions();
  const compact = width < 540;
  const [index, setIndex] = useState(0);
  const [assistant, setAssistant] = useState(false);
  const [visible, setVisible] = useState(false);
  const visited = useRef(new Set<string>());
  const closeRef = useRef<View>(null);
  const item = items[index];
  const multi = items.length > 1;
  const last = index === items.length - 1;
  const padding = compact ? 17 : 28;
  const close = () => {
    setVisible(false);
    setIndex(0);
    onClose();
  };
  useEffect(() => {
    if (!item || Platform.OS !== 'web') return;
    const previous = document.activeElement;
    const timer = requestAnimationFrame(() => closeRef.current?.focus());
    return () => {
      cancelAnimationFrame(timer);
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus();
    };
  }, [!!item]);
  useEffect(() => {
    if (!item || !visible || !item.unread || visited.current.has(item.id)) return;
    visited.current.add(item.id);
    void markOpened(item)
      .then(() => onOpened?.(item.id))
      .catch(() => visited.current.delete(item.id));
  }, [item, visible, onOpened]);

  const canOpenAssistant = PROFESSIONAL_ASSISTANT_ENABLED && user?.type === 'professional';
  if (assistant && canOpenAssistant)
    return (
      <ProfessionalAssistant
        key={user?.id}
        displayName={user?.name}
        route={fromHome ? 'ProfessionalHome' : 'ProfessionalUpdates'}
        navigation={navigation}
        onClose={() => setAssistant(false)}
      />
    );
  if (!item) return null;
  const go = () => {
    close();
    if (item.target === 'assistant') setAssistant(true);
    if (item.target === 'reviews')
      navigateProfessionalSection(navigation, 'ProfessionalProfile', { initialTab: 'reviews' });
  };
  const accent = { color: t.primary, fontFamily: t.fontSansSemiBold, fontSize: 15 };
  return (
    <Modal transparent visible animationType="fade" onRequestClose={close} onShow={() => setVisible(true)}>
      <View
        style={{
          flex: 1,
          padding: compact ? 12 : 24,
          justifyContent: 'center',
          alignItems: 'center',
          backgroundColor: t.overlay,
        }}
      >
        <View
          accessibilityViewIsModal
          style={{
            width: '100%',
            maxWidth: 578,
            maxHeight: height * 0.91,
            backgroundColor: t.bgCard,
            borderRadius: 22,
            overflow: 'hidden',
          }}
        >
          <View
            style={{
              paddingLeft: padding,
              paddingRight: 12,
              paddingVertical: 8,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 9,
            }}
          >
            <Ionicons name="megaphone-outline" size={19} color={t.primary} />
            <Text style={[accent, { flex: 1 }]}>Novedades de HERA</Text>
            {multi && (
              <Text
                accessibilityLiveRegion="polite"
                style={{ fontFamily: t.fontSansSemiBold, color: t.textSecondary }}
              >
                {index + 1} de {items.length}
              </Text>
            )}
            <Pressable
              ref={closeRef}
              accessibilityRole="button"
              accessibilityLabel="Cerrar novedades"
              onPress={close}
              style={{
                width: 44,
                height: 44,
                borderRadius: 22,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Ionicons name="close" size={23} color={t.textSecondary} />
            </Pressable>
          </View>
          <ScrollView
            key={item.id}
            style={{ flexGrow: 0, flexShrink: 1 }}
            contentContainerStyle={{ paddingHorizontal: padding, paddingBottom: 20, gap: 13 }}
          >
            <UpdateImage item={item} />
            <Text
              accessibilityRole="header"
              accessibilityLiveRegion="polite"
              style={{
                fontFamily: t.fontDisplay,
                color: t.textPrimary,
                fontSize: compact ? 24 : 29,
                marginTop: 6,
              }}
            >
              {item.title}
            </Text>
            <Text style={{ fontFamily: t.fontSans, fontSize: 17, lineHeight: 24, color: t.textPrimary }}>
              {item.summary}
            </Text>
            {(item.target !== 'assistant' || canOpenAssistant) && <>
              <Text style={{ fontFamily: t.fontSansSemiBold, color: t.textSecondary, fontSize: 15 }}>
                {destinations[item.target].path}
              </Text>
              <View style={{ alignSelf: compact ? 'stretch' : 'flex-start', marginTop: 5 }}>
                <Button
                  onPress={go}
                  iconPosition="right"
                  icon={<Ionicons name="arrow-forward" size={17} color={t.actionPrimaryText} />}
                >
                  {destinations[item.target].action}
                </Button>
              </View>
            </>}
            {fromHome && index === 0 && <UpdateSubscription placement="offer" />}
          </ScrollView>
          {fromHome && (
            <View
              style={{
                borderTopWidth: 1,
                borderColor: t.border,
                flexDirection: 'row',
                flexWrap: 'wrap',
                alignItems: 'center',
                paddingHorizontal: padding,
                paddingVertical: 9,
                gap: 8,
              }}
            >
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Ver todas las novedades"
                style={{ minHeight: 44, justifyContent: 'center', marginRight: 'auto' }}
                onPress={() => {
                  close();
                  navigateProfessionalSection(navigation, 'ProfessionalUpdates');
                }}
              >
                <Text style={accent}>{compact ? 'Ver todas' : 'Ver todas las novedades'}</Text>
              </Pressable>
              {multi && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Anterior"
                  disabled={!index}
                  accessibilityState={{ disabled: !index }}
                  style={{
                    height: 44,
                    width: 44,
                    alignItems: 'center',
                    justifyContent: 'center',
                    opacity: index ? 1 : 0.35,
                  }}
                  onPress={() => setIndex(index - 1)}
                >
                  <Ionicons name="chevron-back" size={22} color={t.textPrimary} />
                </Pressable>
              )}
              <Button size="small" variant="outline" onPress={() => (last ? close() : setIndex(index + 1))}>
                {last ? 'Listo' : 'Siguiente'}
              </Button>
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
}
