import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useTheme } from '../../../contexts/ThemeContext';
import type { ProfessionalHomeData } from '../../../services/dashboardService';
import { formatMadridDateKey, formatMadridInstant } from '../../../utils/madridTime';
import { AnimatedPressable } from '../../common';
import { networkNoticeTarget, networkNoticeTitle, type NetworkNotice } from '../../../services/networkAttention';
import type { SidebarNotice } from '../../navigation/sidebar/types';
import { formatDuration, formatTime, modality } from './professionalHomeDay';
import type { HomeStyles } from './professionalHomeStyles';

type Icon = React.ComponentProps<typeof Ionicons>['name'];
type SummaryProps = { styles: HomeStyles; data: ProfessionalHomeData };

export function HomeActionRow({ styles, icon, title, detail, action, onPress, warning = false }: {
  styles: HomeStyles;
  icon: Icon;
  title: string;
  detail?: string;
  action: string;
  onPress: () => void;
  warning?: boolean;
}) {
  const { theme } = useTheme();
  return (
    <AnimatedPressable style={styles.item} onPress={onPress} hoverLift={false} pressScale={0.99}>
      <View style={[styles.itemIcon, warning && { backgroundColor: theme.status.pending.bg }]}>
        <Ionicons name={icon} size={19} color={warning ? theme.status.pending.text : theme.textPrimary} />
      </View>
      <View style={styles.grow}>
        <Text style={styles.itemTitle}>{title}</Text>
        {detail && <Text style={styles.itemDetail}>{detail}</Text>}
      </View>
      <View style={styles.itemAction}>
        <Text style={styles.itemActionText}>{action}</Text>
        <Ionicons name="chevron-forward" size={14} color={theme.link} />
      </View>
    </AnimatedPressable>
  );
}

export function AttentionPanel({
  styles, data, hideNames, notices, networkItems, onNetworkNotice, unreadSupport, ready, stale, onRetry, onAgenda, onReview, onBilling, onNotice, onSupport,
}: SummaryProps & {
  hideNames: boolean;
  notices: SidebarNotice[];
  networkItems: NetworkNotice[];
  onNetworkNotice: (target: ReturnType<typeof networkNoticeTarget>) => void;
  unreadSupport: number;
  ready: boolean;
  stale: boolean;
  onRetry?: () => void;
  onAgenda: () => void;
  onReview: (id: string) => void;
  onBilling: () => void;
  onNotice: (notice: SidebarNotice) => void;
  onSupport: () => void;
}) {
  const { theme } = useTheme();
  const { pendingRequests, draftInvoices } = data;
  const count = pendingRequests.total + draftInvoices + unreadSupport + networkItems.length + notices.reduce((sum, item) => sum + item.count, 0);
  const remaining = pendingRequests.total - pendingRequests.items.length;
  return (
    <View style={styles.section}>
      <View style={styles.row}>
        <Text accessibilityRole="header" style={styles.heading}>Por revisar</Text>
        {count > 0 && <Text style={styles.count}>{count}</Text>}
      </View>
      <View>
        {pendingRequests.items.map(session => {
          const date = formatMadridInstant(session.startsAt, { weekday: 'short', day: 'numeric', month: 'short' });
          return (
            <HomeActionRow key={session.id} styles={styles} icon="calendar-outline" warning
              title={hideNames ? 'Solicitud de cita' : `Solicitud de ${session.patient.displayName}`}
              detail={`${date.charAt(0).toUpperCase()}${date.slice(1)}, ${formatTime(session.startsAt)} · ${modality[session.type].label}`}
              action="Revisar" onPress={() => onReview(session.id)} />
          );
        })}
        {remaining > 0 && (
          <HomeActionRow styles={styles} icon="calendar-outline" warning
            title={remaining === 1 ? '1 solicitud más' : `${remaining} solicitudes más`} action="Ver agenda" onPress={onAgenda} />
        )}
        {draftInvoices > 0 && (
          <HomeActionRow styles={styles} icon="document-text-outline"
            title={draftInvoices === 1 ? '1 factura por revisar' : `${draftInvoices} facturas por revisar`}
            detail="Borradores y envíos pendientes" action="Abrir" onPress={onBilling} />
        )}
        {notices.map(notice => (
          <HomeActionRow key={notice.code} styles={styles} icon="shield-checkmark-outline" warning
            title={notice.label} action="Completar" onPress={() => onNotice(notice)} />
        ))}
        {networkItems.map(item => {
          const target = networkNoticeTarget(item);
          return (
            <HomeActionRow key={item.kind + item.id + (item.versionId ?? '')} styles={styles}
              icon={target.route === 'Referrals' ? 'swap-horizontal-outline' : 'people-outline'}
              title={networkNoticeTitle(item)} detail={hideNames ? undefined : item.professional}
              action="Abrir" onPress={() => onNetworkNotice(target)} />
          );
        })}
        {unreadSupport > 0 && (
          <HomeActionRow styles={styles} icon="chatbubbles-outline"
            title={unreadSupport === 1 ? '1 respuesta de soporte' : `${unreadSupport} respuestas de soporte`}
            action="Leer" onPress={onSupport} />
        )}
        {onRetry ? (
          <AnimatedPressable onPress={onRetry} style={styles.action} hoverLift={false}>
            <Text style={[styles.body, styles.grow]}>No se pudieron comprobar todos los pendientes.</Text>
            <Text style={styles.link}>Reintentar</Text>
          </AnimatedPressable>
        ) : count === 0 && (
          <View style={styles.action}>
            <Ionicons name={ready ? 'checkmark-circle-outline' : stale ? 'cloud-offline-outline' : 'sync-outline'} size={19} color={theme.textPrimary} />
            <Text style={styles.body}>{ready ? 'Todo al día' : stale ? 'Pendientes sin actualizar' : 'Comprobando pendientes…'}</Text>
          </View>
        )}
      </View>
    </View>
  );
}

export function WeeklyPulse({ styles, data, onStatistics }: SummaryProps & { onStatistics: () => void }) {
  const { theme } = useTheme();
  const { week, today } = data;
  const peak = Math.max(1, ...week.days.map(day => day.sessions));
  const pending = week.pendingSessions;
  return (
    <View style={styles.summary}>
      <View style={styles.between}>
        <Text accessibilityRole="header" style={styles.heading}>Esta semana</Text>
        <AnimatedPressable onPress={onStatistics} style={styles.action} hoverLift={false}>
          <Ionicons name="stats-chart-outline" size={16} color={theme.link} />
          <Text style={styles.link}>Estadísticas</Text>
        </AnimatedPressable>
      </View>
      <View style={styles.metrics}>
        <View style={styles.metric}>
          <Text style={styles.metricValue}>{week.totalSessions}</Text>
          <Text style={styles.metricLabel}>{week.totalSessions === 1 ? 'cita' : 'citas'}</Text>
        </View>
        <View style={[styles.metric, styles.metricDivider, { flex: 1.48 }]}>
          <Text style={styles.metricValue}>{formatDuration(week.bookedMinutes)}</Text>
          <Text style={styles.metricLabel}>reservadas</Text>
        </View>
        <View style={[styles.metric, styles.metricDivider]}>
          <Text style={styles.metricValue}>{week.completedSessions}</Text>
          <Text style={styles.metricLabel}>{week.completedSessions === 1 ? 'completada' : 'completadas'}</Text>
        </View>
      </View>
      <View style={styles.bars}>
        {week.days.map(day => {
          const current = day.date === today.date;
          const weekday = formatMadridDateKey(day.date, { weekday: 'short' });
          const dayNumber = Number(day.date.slice(-2));
          const emphasized = current && styles.barEmphasis;
          const color = current ? theme.primary : day.date < today.date ? theme.textSecondary : theme.secondary;
          return (
            <View key={day.date} style={styles.barColumn} accessible
              accessibilityLabel={`${weekday} ${dayNumber}, ${day.sessions} ${day.sessions === 1 ? 'cita' : 'citas'}, ${formatDuration(day.bookedMinutes)}`}>
              {day.sessions > 0 && <Text style={[styles.barText, emphasized]}>{day.sessions}</Text>}
              <View style={[styles.bar, {
                height: day.sessions ? Math.max(5, day.sessions * 54 / peak) : 3,
                backgroundColor: day.sessions || current ? color : theme.navigationBorder,
              }]} />
              <View style={styles.barDate}>
                <Text style={[styles.barText, emphasized]}>{weekday.charAt(0).toUpperCase()}{weekday.slice(1)}</Text>
                <Text style={[styles.barText, emphasized]}>{dayNumber}</Text>
              </View>
            </View>
          );
        })}
      </View>
      {pending > 0 && (
        <View style={styles.row}>
          <Ionicons name="information-circle-outline" size={16} color={theme.textSecondary} />
          <Text style={styles.weekNote}>
            {pending === 1 ? 'El total incluye 1 cita por confirmar.' : `El total incluye ${pending} citas por confirmar.`}
          </Text>
        </View>
      )}
    </View>
  );
}

type AutomationSetting = keyof ProfessionalHomeData['automation'];

const automationRows = [
  { setting: 'sessionConfirmation', icon: 'calendar-outline', label: 'Confirmación de citas', automatic: 'Automática' },
  { setting: 'invoiceGeneration', icon: 'document-text-outline', label: 'Creación de borradores', automatic: 'Automática' },
  { setting: 'invoiceDelivery', icon: 'paper-plane-outline', label: 'Envío de facturas', automatic: 'Automático' },
] as const;

export function Automations({ styles, data, onConfigure }: SummaryProps & {
  onConfigure: (setting: AutomationSetting) => void;
}) {
  const { theme } = useTheme();
  const [hovered, setHovered] = useState<AutomationSetting>();
  return (
    <View style={styles.automations}>
      <Text accessibilityRole="header" style={styles.heading}>Automatizaciones</Text>
      <View style={styles.automationList}>
        {automationRows.map(({ setting, icon, label, automatic }) => {
          const enabled = data.automation[setting];
          const status = enabled ? automatic : 'Manual';
          return (
            <Pressable
              key={setting}
              accessibilityRole="button"
              style={({ pressed }) => [styles.automation, (pressed || hovered === setting) && styles.automationActive]}
              accessibilityLabel={`${label}, ${status}. Configurar`}
              onHoverIn={() => setHovered(setting)}
              onHoverOut={() => setHovered(undefined)}
              onPress={() => onConfigure(setting)}
            >
              <Ionicons name={icon} size={17} color={theme.textSecondary} />
              <Text style={styles.automationLabel}>{label}</Text>
              {enabled && <Ionicons name="checkmark-circle-outline" size={16} color={theme.success} />}
              <Text style={enabled ? styles.footerValue : styles.body}>{status}</Text>
              <Ionicons name="chevron-forward" size={16} color={theme.link} />
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
