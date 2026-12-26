import { featureGroups } from "../../constants/professionalNavigation";
import React from "react";
import { ScrollView, Text, View, Linking, Image } from "react-native";
import {
  useRoute,
  useNavigation,
  type RouteProp,
} from "@react-navigation/native";
import type {
  RootStackParamList,
  AppNavigationProp,
} from "../../constants/types";
import { useTheme } from "../../contexts/ThemeContext";
import { Button } from "../../components/common/Button";
import { professionalPages, professionalRoutePages as pages } from "../../seo/professionalContent";

export function ProfessionalMarketingScreen(): React.ReactElement {
  const route = useRoute<RouteProp<RootStackParamList, keyof typeof pages>>();
  const navigation = useNavigation<AppNavigationProp>();
  const { theme, isDark } = useTheme();
  const page = professionalPages[pages[route.name]];
  const mode = isDark ? "dark" : "light";
  const isDirectory = page.image === "directory";
  const filename = isDirectory ? `directory-desktop-${mode}.webp` : `${page.image}-${mode}-1600.webp`;
  return (
    <ScrollView
      style={{ backgroundColor: theme.landingCanvas }}
      contentContainerStyle={{ padding: 24, gap: 24 }}
    >
      <Text
        style={{ color: theme.primary, fontFamily: theme.fontSansSemiBold }}
      >
        {page.eyebrow}
      </Text>
      <Text
        accessibilityRole="header"
        style={{
          fontFamily: theme.fontDisplay,
          fontSize: 36,
          color: theme.textPrimary,
        }}
      >
        {page.heading}
      </Text>
      <Text
        style={{
          fontFamily: theme.fontSans,
          fontSize: 18,
          lineHeight: 28,
          color: theme.textSecondary,
        }}
      >
        {page.intro}
      </Text>
      <Button onPress={() => navigation.navigate("Pricing")}>
        Ver planes y precios
      </Button>
      {pages[route.name] === "features" && featureGroups.map(group => (
        <View key={group.title} style={{ gap: 12 }}>
          <Text accessibilityRole="header" style={{ fontFamily: theme.fontDisplay, fontSize: 24, color: theme.textPrimary }}>
            {group.title}
          </Text>
          {group.items.map(item => (
            <Button key={item.label} onPress={() => void Linking.openURL("https://www.health-hera.com" + item.href)}>
              {item.label}{item.status ? " · " + item.status : ""}
            </Button>
          ))}
        </View>
      ))}
      {page.image && <Image
        source={{ uri: "https://www.health-hera.com/marketing/product/" + filename }}
        accessibilityLabel={page.eyebrow + " · Datos de demostración"}
        style={{ width: "100%", aspectRatio: isDirectory ? 1440 / 526 : 1.6, borderRadius: 12 }}
        resizeMode="contain"
      />}
      <Button onPress={() => navigation.navigate("ProfessionalShowcase")}>
        Ver HERA por dentro
      </Button>
      {page.sections.map((section) => (
        <View key={section.title} style={{ gap: 16, paddingVertical: 20 }}>
          <Text
            accessibilityRole="header"
            style={{
              fontFamily: theme.fontDisplay,
              fontSize: 28,
              color: theme.textPrimary,
            }}
          >
            {section.title}
          </Text>
          <Text
            style={{
              fontFamily: theme.fontSans,
              fontSize: 16,
              lineHeight: 26,
              color: theme.textSecondary,
            }}
          >
            {section.text}
          </Text>
          {section.link ? (
            <Button
              children={section.link.label}
              onPress={() =>
                void Linking.openURL(
                  "https://www.health-hera.com" + section.link?.href,
                )
              }
            />
          ) : null}
        </View>
      ))}
      {page.faqs.map((faq) => (
        <View key={faq.question} style={{ gap: 10 }}>
          <Text
            style={{
              fontFamily: theme.fontSansSemiBold,
              color: theme.textPrimary,
              fontSize: 18,
            }}
          >
            {faq.question}
          </Text>
          <Text
            style={{
              fontFamily: theme.fontSans,
              color: theme.textSecondary,
              lineHeight: 24,
            }}
          >
            {faq.answer}
          </Text>
        </View>
      ))}
    </ScrollView>
  );
}
