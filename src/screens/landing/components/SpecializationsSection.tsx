import React from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { AnimatedPressable } from '../../../components/common/AnimatedPressable';
import { MotionView } from '../../../components/common/MotionView';
import { useTheme } from '../../../contexts/ThemeContext';
import type { ProfessionalSpecialtyValue } from '../../../constants/professionalMatchingOptions';
import { psychologyPages, topicForSpecialty } from '../../../seo/publicContent';

interface SpecializationsSectionProps {
  onSpecializationPress: (specializationId: ProfessionalSpecialtyValue) => void;
}

const SPECIALIZATIONS: ReadonlyArray<{
  id: ProfessionalSpecialtyValue;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
}> = [
  { id: 'anxiety', label: 'Ansiedad y estrés', icon: 'pulse-outline' },
  { id: 'depression', label: 'Depresión', icon: 'rainy-outline' },
  { id: 'couples', label: 'Terapia de pareja', icon: 'people-outline' },
  { id: 'trauma', label: 'Trauma', icon: 'shield-outline' },
  { id: 'self-esteem', label: 'Autoestima', icon: 'heart-outline' },
  { id: 'grief', label: 'Duelo', icon: 'leaf-outline' },
  { id: 'sleep', label: 'Problemas de sueño', icon: 'moon-outline' },
  { id: 'ocd', label: 'TOC y pensamientos intrusivos', icon: 'compass-outline' },
];

export const SpecializationsSection: React.FC<SpecializationsSectionProps> = ({
  onSpecializationPress,
}) => {
  const { width } = useWindowDimensions();
  const { theme } = useTheme();
  const isDesktop = width >= 1024;
  const isTablet = width >= 640;

  return (
    <View
      style={[
        styles.container,
        isDesktop && styles.containerDesktop,
        { backgroundColor: theme.landingCanvas },
      ]}
    >
      <View style={styles.content}>
        <MotionView entering="fadeIn" style={styles.header}>
          <Text
            style={[
              styles.eyebrow,
              { color: theme.primary, fontFamily: theme.fontSansSemiBold },
            ]}
          >
            EXPLORA POR ESPECIALIDAD
          </Text>
          <Text
            accessibilityRole="header"
            aria-level={2}
            style={[
              styles.title,
              isDesktop && styles.titleDesktop,
              { color: theme.textPrimary, fontFamily: theme.fontDisplay },
            ]}
          >
            ¿Qué te gustaría trabajar en terapia?
          </Text>
          <Text
            style={[
              styles.subtitle,
              { color: theme.textSecondary, fontFamily: theme.fontSans },
            ]}
          >
            Explora áreas como ansiedad, autoestima o terapia de pareja para encontrar perfiles que trabajen con lo que necesitas. Después podrás comparar modalidad y precio.
          </Text>
        </MotionView>

        <View style={[styles.grid, isTablet && styles.gridWide]}>
          {SPECIALIZATIONS.map((specialization, index) => {
            const topic = topicForSpecialty(specialization.id);
            return (
              <MotionView
                key={specialization.id}
                entering="fadeIn"
                delay={50 + index * 35}
                style={isTablet ? styles.itemMotion : undefined}
              >
                <AnimatedPressable
                  href={topic ? psychologyPages[topic].path : `/especialistas?specialty=${specialization.id}`}
                  onPress={() => onSpecializationPress(specialization.id)}
                  pressScale={0.98}
                  hoverLift={false}
                  accessibilityRole="link"
                  accessibilityLabel={`Ver especialistas en ${specialization.label}`}
                  style={[
                    styles.item,
                    {
                      backgroundColor: 'transparent',
                      borderColor: theme.border,
                    },
                  ]}
                >
                  <View style={[styles.icon, { backgroundColor: 'transparent' }]}>
                    <Ionicons name={specialization.icon} size={22} color={theme.primary} />
                  </View>
                  <Text
                    style={[
                      styles.itemLabel,
                      { color: theme.textPrimary, fontFamily: theme.fontSansSemiBold },
                    ]}
                  >
                    {specialization.label}
                  </Text>
                  <Ionicons name="arrow-forward" size={17} color={theme.textMuted} />
                </AnimatedPressable>
              </MotionView>
            );
          })}
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    paddingVertical: 64,
    paddingHorizontal: 20,
  },
  containerDesktop: {
    paddingTop: 88,
    paddingBottom: 92,
    paddingHorizontal: 60,
  },
  content: {
    width: '100%',
    maxWidth: 1200,
    alignSelf: 'center',
  },
  header: {
    maxWidth: 760,
    marginBottom: 40,
  },
  eyebrow: {
    fontSize: 12,
    letterSpacing: 1.5,
    marginBottom: 12,
  },
  title: {
    fontSize: 34,
    lineHeight: 42,
    marginBottom: 12,
  },
  titleDesktop: {
    fontSize: 44,
    lineHeight: 52,
  },
  subtitle: {
    fontSize: 17,
    lineHeight: 26,
  },
  grid: {
    gap: 12,
  },
  gridWide: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  itemMotion: {
    width: '48.8%',
    flexGrow: 1,
  },
  item: {
    minHeight: 76,
    height: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 0,
    paddingVertical: 14,
    borderBottomWidth: 1,
    gap: 12,
  },
  icon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemLabel: {
    flex: 1,
    fontSize: 15,
    lineHeight: 21,
  },
});
