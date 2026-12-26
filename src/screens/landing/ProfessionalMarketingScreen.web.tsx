import { navigateProfessionalAnchor } from "../../constants/professionalNavigation";
import { getSubscriptionCatalog } from "../../services/subscriptionService";
import { catalogOffer, publicOfferSchema, type PublicOffer } from "../../seo/subscriptionCatalog";
import { takePublicBootstrap } from "../../seo/publicData";
import { FooterSection } from './components/FooterSection';
import { ProfessionalContact } from './components/ProfessionalContact';
import { useProfessionalDemo } from "./useProfessionalDemo.web";
import React, { useLayoutEffect, useMemo, useRef, useState } from "react";
import { View } from "react-native";
import { Asset } from "expo-asset";
import { LandingHeader } from "./components/LandingHeader";
import { CommonActions, useNavigation, useRoute, type RouteProp } from "@react-navigation/native";
import type { AppNavigationProp, RootStackParamList } from "../../constants/types";
import { useAuth } from "../../contexts/AuthContext";
import { useTheme } from "../../contexts/ThemeContext";
import { useWebPageMetadata } from "../../hooks/useWebPageMetadata";
import {
  professionalPages,
  marketingCaptures,
  professionalRoutePages,
  type MarketingCapture,
  type ProfessionalPageId,
} from "../../seo/professionalContent";
import {
  professionalCss,
  capturePath,
  directoryCapturePath,
  professionalRegisterHref,
  offerSummary,
  professionalHtml,
  professionalTourHtml,
  tourMetadata,
} from "../../seo/professionalPresentation";
import {
  publicThemeStyle,
  professionalHeaderLinks,
} from "../../seo/publicNavigation";
import { usePublicHtmlReady } from "../../seo/usePublicHtmlReady";

/** The exported document and React mount share this markup, including breakpoints. */
export function PublicMarketingDocument({
  html,
  section,
  initialStep,
}: {
  html: string;
  section?: string;
  initialStep?: MarketingCapture;
}): React.ReactElement {
  const { theme, isDark } = useTheme();
  const { isAuthenticated } = useAuth();
  const navigation = useNavigation<AppNavigationProp>();
  const container = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const origin = useRef<HTMLElement | null>(null);
  const image = useRef<HTMLImageElement>(null);
  const [fullImageUrl, setFullImageUrl] = useState<string>();
  const lastOffer = useRef<{ offer: PublicOffer; receivedAt: number } | null>(null);
  useLayoutEffect(() => {
    const prices = container.current?.querySelector<HTMLElement>(".pro-offer");
    if (!prices) return;
    const controller = new AbortController();
    const initial = takePublicBootstrap("/subscriptions/plans", publicOfferSchema);
    if (initial) lastOffer.current = { offer: initial, receivedAt: Date.now() };
    if (lastOffer.current) prices.innerHTML = offerSummary(lastOffer.current.offer);

    let loading = false;
    const refresh = async () => {
      if (loading || (lastOffer.current && Date.now() - lastOffer.current.receivedAt < 60_000)) return;
      loading = true;
      try {
        const catalog = await getSubscriptionCatalog(controller.signal);
        if (controller.signal.aborted) return;
        const offer = catalogOffer(catalog);
        lastOffer.current = { offer, receivedAt: Date.now() };
        // Changing just the offer preserves an open FAQ or a selected demo.
        prices.innerHTML = offerSummary(offer);
      } catch {
        if (!controller.signal.aborted) {
          lastOffer.current = null;
          prices.innerHTML = offerSummary();
        }
      } finally {
        loading = false;
      }
    };
    void refresh();
    const unsubscribe = navigation.addListener("focus", refresh);
    return () => { controller.abort(); unsubscribe(); };
  }, [html, navigation]);
  useProfessionalDemo(container, html);
  const markup = useMemo(() => ({ __html: html }), [html]);
  useLayoutEffect(() => {
    const page = container.current?.querySelector<HTMLElement>(".pro-page");
    const steps = Array.from(
      page?.querySelectorAll<HTMLElement>(".pro-tour-step") || [],
    );
    if (!page || !steps.length) return;
    const selectStep = () => {
      const selected =
        steps.find((step) => `#${step.id}` === window.location.hash) ||
        steps.find((step) => step.id === `tour-${initialStep}`) || steps[0];
      // :target still refers to the initial document's removed element after mount.
      // Keep the same selection explicitly, including reload and browser history.
      page.dataset.tourSelection = selected.id;
      const nav = page.querySelector<HTMLElement>(".pro-tour-nav");
      nav?.querySelectorAll<HTMLAnchorElement>("a").forEach((item) => {
        if (item.hash === `#${selected.id}`) item.setAttribute("aria-current", "step");
        else item.removeAttribute("aria-current");
      });
      const link = nav?.querySelector<HTMLAnchorElement>(
        `a[href="#${selected.id}"]`,
      );
      if (nav && link && nav.scrollWidth > nav.clientWidth)
        nav.scrollLeft +=
          link.getBoundingClientRect().left -
          nav.getBoundingClientRect().left -
          8;
    };
    const navigateStep = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target instanceof Element
        ? event.target.closest<HTMLAnchorElement>(".pro-tour-nav a, .tour-pager a")
        : null;
      if (!link || !steps.some((step) => `#${step.id}` === link.hash)) return;
      event.preventDefault();
      // Change the screen in place; anchors remain usable before React loads.
      // This is a selector within one page, not a new navigation entry.
      // Preserve React Navigation's state and the reader's scroll position.
      if (window.location.hash !== link.hash)
        window.history.replaceState(window.history.state, "", link.hash);
      selectStep();
      if (link.closest(".tour-pager")) {
        const panel = steps.find(step => "#" + step.id === link.hash);
        panel?.focus({ preventScroll: true });
      }
    };
    selectStep();
    page.addEventListener("click", navigateStep);
    window.addEventListener("hashchange", selectStep);
    window.addEventListener("popstate", selectStep);
    return () => {
      page.removeEventListener("click", navigateStep);
      window.removeEventListener("hashchange", selectStep);
      window.removeEventListener("popstate", selectStep);
    };
  }, [html, initialStep]);
  const canVisitLanding = navigation.getState().routeNames.includes('Landing');
  const handleAccess = () => {
    if (!isAuthenticated) navigation.navigate('Welcome');
    else navigation.dispatch(CommonActions.navigate(navigation.getState().routeNames[0]));
  };
  usePublicHtmlReady(true, container);
  useLayoutEffect(() => {
    const id = initialStep ? `tour-${initialStep}` : section;
    if (!id) return;
    const frame = requestAnimationFrame(() => {
      if (!navigation.isFocused()) return;
      const url = new URL(window.location.href);
      // Back/Forward may restore a screen selected later within this tour.
      const target = Array.from(container.current?.querySelectorAll<HTMLElement>(".pro-section[id], .pro-tour-step") ?? [])
        .find(element => element.id === (url.hash.slice(1) || id));
      if (!target) return;
      url.searchParams.delete("vista");
      url.hash = target.id;
      window.history.replaceState(window.history.state, "", url);
      target.scrollIntoView({ block: "start" });
    });
    return () => cancelAnimationFrame(frame);
  }, [navigation, section, initialStep]);
  useLayoutEffect(() => {
    document.documentElement.dataset.heraTheme = isDark ? "dark" : "light";
  }, [isDark]);
  return (
    <View style={{ flex: 1, backgroundColor: theme.landingCanvas }}>
      <LandingHeader
        context="professional"
        isScrolled={false}
        onLogoPress={isAuthenticated ? undefined : () => navigation.navigate("Landing")}
        accessLabel={isAuthenticated ? "Mi espacio" : "Acceder"}
        onAccess={handleAccess}
        navigationItems={professionalHeaderLinks.map((item) => ({
          ...item,
          onPress: () => navigation.navigate(item.route),
        }))}
      />
      <div
        ref={container}
        className="public-surface pro-mounted"
        style={{
          ...publicThemeStyle(theme),
          ...{
            "--hera-public-logo": `url("${Asset.fromModule(require("../../../assets/main-logo.webp")).uri}")`,
            "--hera-public-logo-dark": `url("${Asset.fromModule(require("../../../assets/Logo-Hera-beige-oscuro.webp")).uri}")`,
          },
          height: "100%",
          overflowY: "auto",
          overflowX: "hidden",
        }}
        onClick={(event) => {
          if (!(event.target instanceof Element)) return;
          const target = event.target.closest<HTMLAnchorElement>("a");
          // Leave modified clicks and new-tab actions to the browser.
          if (!target || event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey ||
              event.shiftKey || event.altKey || target.target || target.hasAttribute("download")) return;
          const href = target.getAttribute("href");
          if (href === professionalRegisterHref && navigation.getState().routeNames.includes("Register")) {
            event.preventDefault();
            navigation.navigate("Register", { userType: "PROFESSIONAL" });
            return;
          }
          if (href === "/especialistas" && navigation.getState().routeNames.includes("PublicSpecialists")) {
            event.preventDefault();
            navigation.navigate("PublicSpecialists");
            return;
          }
          if (href && target.hash && navigateProfessionalAnchor(navigation, href)) {
            event.preventDefault();
            return;
          }
          const destination = professionalHeaderLinks.find(item => item.href === href);
          if (destination) {
            event.preventDefault();
            navigation.navigate(destination.route);
            return;
          }
          const capture = marketingCaptures.find((shot) => shot.id === target.dataset.capture);
          const directory = target.dataset.capture === "directory";
          if ((directory || capture) && image.current && dialog.current) {
            event.preventDefault();
            origin.current = target;
            const mode = isDark ? "dark" : "light";
            const url = capture ? capturePath(capture.id, mode) : directoryCapturePath(window.matchMedia("(max-width:760px)").matches ? "mobile" : "desktop", mode);
            image.current.src = url;
            image.current.alt = `${capture?.label ?? "Directorio de psicólogos"} — HERA con datos de demostración`;
            setFullImageUrl(url);
            dialog.current.showModal();
            const zoom = image.current.parentElement;
            if (zoom) {
              // The assistant opens in the middle of the dashboard.
              const left = capture?.id === "assistant" ? (zoom.scrollWidth - zoom.clientWidth) / 2 : 0;
              zoom.scrollTo(left, 0);
            }
          }
        }}
      >
        <style>{professionalCss}</style>
        <div dangerouslySetInnerHTML={markup} />
        <ProfessionalContact />
        <FooterSection
          professionalActionLabel={isAuthenticated ? 'Mi espacio' : 'Crear cuenta profesional'}
          professionalActionHref={isAuthenticated ? '/acceso' : professionalRegisterHref}
          onProfessionalAction={isAuthenticated ? handleAccess : () => navigation.navigate('Register', { userType: 'PROFESSIONAL' })}
          professionalLoginHref={isAuthenticated ? '/acceso' : undefined}
          onProfessionalLogin={isAuthenticated ? handleAccess : () => navigation.navigate('Login', { userType: 'PROFESSIONAL' })}
          onFindSpecialist={() => navigation.navigate('PublicSpecialists')}
          onViewPlans={() => navigation.navigate('Pricing')}
          onScrollToSection={canVisitLanding ? section => navigation.navigate('Landing', { section }) : undefined}
        />
        <dialog
          ref={dialog}
          className="pro-dialog"
          aria-label="Captura ampliada de HERA"
          onClose={() => origin.current?.focus()}
          onClick={(event) => {
            if (event.target === dialog.current) dialog.current.close();
          }}
        >
          <button
            className="pub-button secondary"
            type="button"
            autoFocus
            onClick={() => dialog.current?.close()}
          >
            Cerrar imagen
          </button>
          {fullImageUrl && !fullImageUrl.includes("/directory-mobile-") && (
            <span className="pro-pan-hint">Desliza para recorrer la captura.</span>
          )}
          <div className="pro-zoom" tabIndex={0} role="region" aria-label="Detalle de la captura">
            <img ref={image} alt="" />
          </div>
          <p>
            Aplicación HERA · Datos de demostración ·{" "}
            {fullImageUrl && <a href={fullImageUrl} target="_blank" rel="noopener">
              Abrir imagen a tamaño completo
            </a>}
          </p>
        </dialog>
      </div>
    </View>
  );
}
export function ProfessionalMarketingScreen(): React.ReactElement {
  const route =
    useRoute<
      RouteProp<RootStackParamList, keyof typeof professionalRoutePages>
    >();
  const id: ProfessionalPageId = professionalRoutePages[route.name];
  const page = professionalPages[id];
  useWebPageMetadata({
    title: page.title,
    description: page.description,
    canonicalPath: page.path,
    indexable: true,
    structuredWebPage: true,
  });
  const { isAuthenticated } = useAuth();
  const html = useMemo(() => professionalHtml(id,
    Asset.fromModule(require("../../../assets/landing/psychologist-portrait-480.webp")).uri,
    !isAuthenticated,
  ), [id, isAuthenticated]);
  return <PublicMarketingDocument html={html} section={route.params?.vista} />;
}
export function ProfessionalShowcaseScreen(): React.ReactElement {
  useWebPageMetadata({ ...tourMetadata, indexable: true, structuredWebPage: true });
  const route = useRoute<RouteProp<RootStackParamList, "ProfessionalShowcase">>();
  const { isAuthenticated } = useAuth();
  return <PublicMarketingDocument html={professionalTourHtml(!isAuthenticated)} initialStep={route.params?.vista} />;
}
