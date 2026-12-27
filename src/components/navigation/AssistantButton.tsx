import Ionicons from '@expo/vector-icons/Ionicons';
import { useNavigation } from '@react-navigation/native';
import React, { useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { PROFESSIONAL_ASSISTANT_ENABLED } from '../../config/professionalAssistant';
import type { AppNavigationProp } from '../../constants/types';
import { useAuth } from '../../contexts/AuthContext';
import { useProfessionalWorkspace } from '../../contexts/ProfessionalWorkspaceContext';
import { useTheme } from '../../contexts/ThemeContext';
import { AnimatedPressable, type AnimatedPressableHandle } from '../common/AnimatedPressable';
import { useOptionalProfessionalTour } from '../onboarding/professionalTourContext';
import { ProfessionalAssistant } from '../professional/ProfessionalAssistant';

type Trigger = React.RefObject<AnimatedPressableHandle | null>;
const AssistantContext = React.createContext<{
  trigger: Trigger | null;
  open: (button: Trigger) => void;
} | null>(null);

// Keep the conversation mounted when a resize replaces its launch button.
export function AssistantHost({ currentRoute, children }: { currentRoute: string; children: React.ReactNode }) {
  const { user } = useAuth();
  const navigation = useNavigation<AppNavigationProp>();
  const [trigger, setTrigger] = useState<Trigger | null>(null);
  useEffect(() => { setTrigger(null); }, [currentRoute, user?.id]);

  if (!PROFESSIONAL_ASSISTANT_ENABLED || user?.type !== 'professional') return <>{children}</>;

  const close = () => {
    setTrigger(null);
    if (Platform.OS === 'web') requestAnimationFrame(() => trigger?.current?.focus());
  };
  return (
    <AssistantContext.Provider value={{ trigger, open: setTrigger }}>
      {children}
      {trigger && <ProfessionalAssistant key={user.id} displayName={user.name} route={currentRoute}
        navigation={navigation} onClose={close} />}
    </AssistantContext.Provider>
  );
}

type Props = {
  placement: 'header' | 'sidebar' | 'floating';
  iconOnly?: boolean;
  onOpen?: () => void;
};

export function AssistantButton({ placement, iconOnly, onOpen }: Props) {
  const { theme } = useTheme();
  const assistant = React.useContext(AssistantContext);
  const tour = useOptionalProfessionalTour();
  const { floatingAssistantVisible, setFloatingAssistantVisible } = useProfessionalWorkspace();
  const trigger = useRef<AnimatedPressableHandle>(null);
  const floating = placement === 'floating';
  const sidebar = placement === 'sidebar';
  const header = placement === 'header';

  if (!assistant) return null;
  if (floating && (!floatingAssistantVisible || tour?.isRunning)) return null;

  const label = 'Asistente HERA';
  return (
    <View pointerEvents="box-none" style={[
      sidebar && [styles.footer, { borderTopColor: theme.navigationBorder }],
      floating && styles.floating,
    ]}>
      <AnimatedPressable
        focusRef={trigger}
        accessibilityLabel={sidebar ? label : floating ? 'Abrir el Asistente HERA flotante' : 'Abrir el Asistente HERA'}
        accessibilityState={{ expanded: assistant.trigger === trigger }}
        onPress={() => { onOpen?.(); assistant.open(trigger); }}
        hoverLift={false}
        style={[
          styles.button,
          { backgroundColor: theme.primary },
          header && [styles.header, { backgroundColor: theme.primaryAlpha12, borderColor: theme.border }],
          sidebar && (iconOnly ? styles.collapsed : styles.expanded),
          floating && [styles.circle, { shadowColor: theme.shadowStrong }],
        ]}
      >
        <Ionicons name="sparkles-outline" size={header ? 16 : floating ? 26 : 21}
          color={header ? theme.textPrimary : theme.textOnPrimary} />
        {!iconOnly && !floating && (
          <Text numberOfLines={1} style={{ color: header ? theme.textPrimary : theme.textOnPrimary, fontFamily: theme.fontSansSemiBold }}>
            {label}
          </Text>
        )}
      </AnimatedPressable>
      {floating && (
        <AnimatedPressable
          accessibilityLabel="Ocultar botón flotante del Asistente HERA"
          accessibilityHint="Puedes recuperarlo en Apariencia, en el menú de usuario."
          onPress={() => setFloatingAssistantVisible(false)}
          hoverLift={false}
          style={[styles.hide, { backgroundColor: theme.bgElevated, borderColor: theme.navigationBorder }]}
        >
          <Ionicons name="close" size={16} color={theme.textPrimary} />
        </AnimatedPressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  footer: { marginHorizontal: 12, paddingVertical: 10, borderTopWidth: 1, alignItems: 'center' },
  button: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 12 },
  header: { minWidth: 40, height: 40, gap: 4, paddingHorizontal: 7, borderWidth: 1 },
  expanded: { alignSelf: 'stretch', height: 46 },
  collapsed: { width: 46, height: 46, borderRadius: 23 },
  floating: { position: 'absolute', right: 19, bottom: 24, paddingRight: 9, paddingTop: 10 },
  circle: {
    width: 52, height: 52, borderRadius: 26, elevation: 5,
    shadowOffset: { width: 0, height: 4 }, shadowOpacity: 1, shadowRadius: 9,
  },
  hide: {
    position: 'absolute', right: 0, top: 0, width: 26, height: 26, borderRadius: 13,
    borderWidth: 1, alignItems: 'center', justifyContent: 'center', elevation: 6,
  },
});
