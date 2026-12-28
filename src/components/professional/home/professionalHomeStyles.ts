import { StyleSheet } from 'react-native';
import type { Theme } from '../../../constants/theme';

export const HOME_COLUMNS_MIN_WIDTH = 800;
const MAX_CONTENT_WIDTH = 1560;

export function createProfessionalHomeStyles(theme: Theme, width: number, hasFloatingAssistant: boolean) {
  const columns = width >= HOME_COLUMNS_MIN_WIDTH;
  const mobile = width < 600;
  const roomy = width >= 1190;
  const compact = mobile || (columns && width < 1020);
  const narrowColumns = columns && width < 920;
  const stackedDates = width < 375 || (columns && !roomy);
  const inset = mobile || narrowColumns ? 17 : roomy ? 33 : 22;
  const railInset = roomy ? 31 : inset;
  // Keep the chart and automation controls clear of the floating button as the page scrolls.
  const outerGutter = Math.max(0, (width - MAX_CONTENT_WIDTH) / 2);
  const assistantInset = hasFloatingAssistant ? Math.max(0, 80 - railInset - outerGutter) : 0;
  const tightActions = (columns && !roomy) || width < 375;
  const body = { fontFamily: theme.fontSans, color: theme.textSecondary, fontSize: mobile ? 13 : 14 };
  const strong = { fontFamily: theme.fontSansSemiBold, color: theme.textPrimary, fontSize: mobile ? 15 : 16 };
  const display = { fontFamily: theme.fontDisplay, color: theme.textPrimary, letterSpacing: -0.5 };
  const rule = { borderBottomWidth: 1, borderBottomColor: theme.navigationBorder };
  const row = { flexDirection: 'row', alignItems: 'center', gap: 8 } as const;

  return StyleSheet.create({
    screen: { flex: 1, backgroundColor: theme.bgCard },
    scroll: { flexGrow: 1 },
    layout: { flexGrow: 1, width: '100%', maxWidth: MAX_CONTENT_WIDTH, alignSelf: 'center', flexDirection: columns ? 'row' : 'column' },
    day: {
      minWidth: 0, paddingHorizontal: inset, paddingTop: mobile ? 18 : 28,
      paddingBottom: columns ? 44 : 8, ...(columns && { flex: 64 }),
    },
    rail: {
      minWidth: columns ? (narrowColumns ? 322 : 338) : 0, paddingHorizontal: railInset,
      paddingTop: columns ? 28 : 18, paddingBottom: columns ? 84 : 16,
      ...(columns && { flex: 36, borderLeftWidth: 1, borderLeftColor: theme.navigationBorder }),
    },
    below: { paddingHorizontal: inset, paddingBottom: 52, gap: 20 },
    extra: { marginTop: 24, gap: 18 },
    row,
    between: { ...row, justifyContent: 'space-between', flexWrap: 'wrap' },
    grow: { flex: 1, minWidth: 0 },
    shrink: { flexShrink: 1, minWidth: 0 },
    body,
    heading: { ...display, fontSize: mobile ? 21 : 23 },
    greeting: { ...display, letterSpacing: -0.8, fontSize: mobile ? 27 : roomy ? 35 : 31 },
    date: { ...body, fontSize: mobile ? 14 : 16, marginTop: 5 },
    privacy: { ...row, minWidth: 44, minHeight: 44, justifyContent: 'center', gap: 6 },
    privacyText: { ...body, fontSize: 13 },
    dayHeader: { ...row, ...rule, justifyContent: 'space-between', marginTop: 14, paddingBottom: 7 },
    daySummary: { ...row, alignItems: mobile ? 'flex-start' : 'center', flexDirection: mobile ? 'column' : 'row', gap: mobile ? 3 : 15, flex: 1 },
    link: { ...strong, color: theme.link, fontSize: mobile ? 13 : 14 },
    action: { ...row, gap: 6, minHeight: mobile ? 44 : 38 },
    timelineRow: { flexDirection: 'row', alignItems: 'stretch' },
    milestone: { ...row, flex: 1, gap: mobile ? 8 : 14, minHeight: mobile ? 56 : 70 },
    nowNode: { width: 10, height: 10, borderRadius: 5, backgroundColor: theme.secondary },
    nowText: { ...strong, fontSize: 14 },
    time: { width: mobile ? 46 : 67, justifyContent: 'center', gap: 4 },
    start: { ...strong, fontSize: mobile ? 16 : 20 },
    hotStart: { ...strong, color: theme.primary, fontSize: mobile ? 16 : 23 },
    end: { ...body, fontSize: mobile ? 12 : 14 },
    track: { width: mobile ? 21 : 36, alignItems: 'center', justifyContent: 'center', marginRight: mobile ? 5 : 8 },
    connector: { width: 1.5, flex: 1, backgroundColor: theme.navigationBorder },
    invisible: { opacity: 0 },
    node: { width: 11, height: 11, borderRadius: 6, borderWidth: 2, borderColor: theme.secondary, backgroundColor: theme.bgCard },
    hotNode: { width: 18, height: 18, borderRadius: 9, backgroundColor: theme.primaryAlpha12, alignItems: 'center', justifyContent: 'center' },
    core: { width: 13, height: 13, borderRadius: 7, backgroundColor: theme.primary, borderColor: theme.bgCard, borderWidth: 2 },
    fold: { ...row, minHeight: 57, gap: 10, flex: 1 },
    foldText: { ...body, fontSize: 14, flexShrink: 1 },
    pause: { ...row, minHeight: 30, paddingLeft: mobile ? 1 : 16, gap: 7 },
    pauseText: { ...body, fontSize: 13 },
    pauseLine: { flex: 1, borderTopWidth: 1, borderColor: theme.navigationBorder, borderStyle: 'dashed' },
    session: { ...row, flex: 1, minHeight: 68, paddingVertical: 12, paddingHorizontal: mobile ? 0 : 15, gap: 12 },
    sessionBody: { flex: 1, minWidth: 0, gap: compact ? 5 : 14, flexDirection: compact ? 'column' : 'row', alignItems: compact ? 'flex-start' : 'center', justifyContent: 'space-between' },
    sessionName: { ...strong, fontSize: 17 },
    meta: { ...row, gap: 7, marginTop: 4 },
    metaText: { ...body, fontSize: mobile ? 13 : 14, flexShrink: 1, lineHeight: 19 },
    state: { ...row, gap: 5, marginRight: compact ? 0 : 7 },
    dot: { width: 7, height: 7, borderRadius: 4 },
    stateText: { ...body, fontSize: 13 },
    hero: {
      flexDirection: compact ? 'column' : 'row', alignItems: compact ? 'flex-start' : 'center',
      paddingVertical: 16, paddingHorizontal: mobile ? 15 : roomy ? 24 : 18,
      gap: mobile ? 12 : 16, minHeight: mobile ? 0 : 120, borderRadius: 16,
      backgroundColor: theme.landingCta, borderColor: theme.landingPanelBorder, borderWidth: 1,
    },
    heroContainer: { flex: 1, justifyContent: 'center', minWidth: 0, paddingVertical: 5 },
    heroBody: { minWidth: 0, gap: 4, ...(compact ? { width: '100%' } : { flex: 1 }) },
    heroLabel: { ...strong, color: theme.landingCtaText, fontSize: 13, flexShrink: 1 },
    serviceName: { ...body, color: theme.landingCtaMutedText, fontSize: 13 },
    heroTitle: { ...display, color: theme.landingCtaText, fontSize: mobile ? 23 : roomy ? 28 : 25, marginVertical: 2 },
    heroActions: { ...row, flexWrap: 'wrap', gap: mobile ? 10 : 16, flexShrink: 0 },
    heroLink: { ...body, fontSize: 14, color: theme.landingCtaText },
    heroButton: { backgroundColor: theme.landingCtaText, borderColor: theme.landingCtaText, paddingHorizontal: mobile ? 12 : 17, minHeight: 40, shadowOpacity: 0 },
    heroButtonText: { ...strong, color: theme.landingCta, fontSize: 14 },
    empty: { paddingTop: 16 },
    dayFooter: { ...row, flexWrap: 'wrap', columnGap: 20, rowGap: 4, borderTopWidth: 1, borderColor: theme.navigationBorder, paddingTop: 8, marginTop: 12 },
    dayDivider: { width: 1, height: 19, backgroundColor: theme.navigationBorder, display: compact ? 'none' : 'flex' },
    footerLabel: { ...body, fontSize: 13, flexShrink: 1 },
    footerValue: { ...strong, fontSize: 13 },
    section: { gap: 11 },
    count: { ...strong, color: theme.textPrimary, fontSize: 14, borderRadius: 8, paddingVertical: 3, paddingHorizontal: 8, backgroundColor: theme.navigationActive },
    item: { ...row, ...rule, minHeight: 62, paddingVertical: 12, gap: roomy ? 13 : 9 },
    itemIcon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.secondaryMuted },
    itemTitle: { ...strong, fontSize: 15 },
    itemDetail: { ...body, fontSize: 13, marginTop: 3, lineHeight: 18 },
    itemAction: { ...row, gap: 4 },
    itemActionText: { ...strong, fontSize: 13, color: theme.link },
    preparation: { gap: 7 },
    summary: { marginTop: 23, gap: 12 },
    metrics: { ...row, alignItems: 'flex-start', gap: 0 },
    metric: { flex: 1, gap: 4 },
    metricDivider: { borderLeftWidth: 1, borderColor: theme.navigationBorder, paddingLeft: roomy ? 16 : 9 },
    metricValue: { ...display, fontSize: roomy ? 22 : 19 },
    metricLabel: { ...body, fontSize: 13 },
    bars: { flexDirection: 'row', alignItems: 'flex-end', marginTop: 5, paddingRight: assistantInset },
    barColumn: { flex: 1, alignItems: 'center', gap: 5 },
    bar: { width: '62%', maxWidth: 34, borderTopLeftRadius: 5, borderTopRightRadius: 5, borderBottomLeftRadius: 2, borderBottomRightRadius: 2 },
    barDate: { flexDirection: stackedDates ? 'column' : 'row', alignItems: 'center', gap: stackedDates ? 0 : 3 },
    barText: { ...body, fontSize: 12 },
    barEmphasis: { fontFamily: theme.fontSansSemiBold, color: theme.primary },
    weekNote: { ...body, fontSize: 13, flex: 1 },
    automations: { borderTopWidth: 1, borderColor: theme.navigationBorder, marginTop: 23, paddingTop: 22, gap: 10 },
    automationList: { marginRight: assistantInset },
    automation: {
      ...row, minHeight: 44, gap: tightActions ? 6 : 10,
      marginHorizontal: -7, paddingHorizontal: 7, paddingVertical: 6, borderRadius: 9,
    },
    automationActive: { backgroundColor: theme.primaryAlpha12 },
    automationLabel: { ...body, fontSize: tightActions ? 13 : body.fontSize, flex: 1 },
    notice: { ...row, flexWrap: 'wrap', backgroundColor: theme.warningBg, paddingHorizontal: 16, paddingVertical: 9, borderRadius: 12 },
    loading: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, backgroundColor: theme.bg, padding: 22 },
  });
}

export type HomeStyles = ReturnType<typeof createProfessionalHomeStyles>;
