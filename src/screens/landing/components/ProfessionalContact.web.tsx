import React from "react";
import { useTheme } from "../../../contexts/ThemeContext";
import { publicThemeStyle } from "../../../seo/publicNavigation";
import { professionalContactCss, professionalContactHtml } from "../../../seo/professionalContact";

export function ProfessionalContact() {
  const { theme } = useTheme();
  return <div style={publicThemeStyle(theme)}>
    <style>{professionalContactCss}</style>
    <div dangerouslySetInnerHTML={{ __html: professionalContactHtml }} />
  </div>;
}
