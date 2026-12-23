import React, { useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { AnimatedPressable, Button } from '../../components/common';
import { SimpleDropdown, type DropdownOption } from '../../components/common/SimpleDropdown';
export { CalendarField as WorkflowDate } from '../../components/scheduling/CalendarField';
import { useTheme } from '../../contexts/ThemeContext';
import { ReferralCard } from './ReferralElements';
import { DetailDialog } from '../../components/professional/patient-detail/PatientDetailPrimitives';

type Icon = React.ComponentProps<typeof Ionicons>['name'];
export function WorkflowButton(props: React.ComponentProps<typeof Button>) {
  const { theme } = useTheme();
  return <Button {...props} style={{ maxWidth: '100%', alignSelf: props.fullWidth ? 'stretch' : 'flex-start', flexShrink: 1, borderRadius: 10, minHeight: 44, ...(props.variant === 'outline' ? { borderColor: theme.border } : {}), ...props.style }} textStyle={{ fontSize: 14, flexShrink: 1, ...(props.variant === 'outline' ? { color: theme.textPrimary } : {}), ...props.textStyle }} />;
}
interface RefreshProps {
  onPress: () => void;
  loading: boolean;
  disabled?: boolean;
  label?: string;
}

const compactHeaderWidth = 500;

export function WorkflowRefreshButton({ onPress, loading, disabled, label = 'Actualizar' }: RefreshProps) {
  const { theme } = useTheme();
  const compact = useWindowDimensions().width < compactHeaderWidth;
  const blocked = loading || !!disabled;
  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ busy: loading, disabled: blocked }}
      disabled={blocked}
      onPress={onPress}
      hoverLift={false}
      style={[workflow.headerButton, !compact && { paddingHorizontal: 14 }, {
        backgroundColor: theme.bgCard, borderColor: theme.border, opacity: blocked ? 0.65 : 1,
      }]}
    >
      {loading ? <ActivityIndicator size="small" color={theme.textPrimary} />
        : <Ionicons name="refresh" size={20} color={theme.textPrimary} />}
      {!compact && <Text style={{ fontFamily: theme.fontSansSemiBold, fontSize: 14, color: theme.textPrimary }}>
        {label}
      </Text>}
    </AnimatedPressable>
  );
}

export function WorkflowDetailHeader({ title, backLabel, onBack, refresh, subtitle, action, secondary }: {
  title: string;
  backLabel: string;
  onBack: () => void;
  refresh?: RefreshProps;
  subtitle?: React.ReactNode;
  action?: React.ReactNode;
  secondary?: boolean;
}) {
  const { theme } = useTheme();
  const { width } = useWindowDimensions();
  const compact = width < compactHeaderWidth;
  const wide = width >= 950;
  const description = subtitle ? <WorkflowHint>{subtitle}</WorkflowHint> : null;
  return (
    <View style={{ gap: 8 }}>
      <View style={[workflow.inline, { gap: compact ? 8 : 14 }]}>
        <AnimatedPressable accessibilityRole="button" accessibilityLabel={backLabel} onPress={onBack} hoverLift={false}
          style={[workflow.headerButton, { backgroundColor: theme.secondaryMuted, borderColor: theme.border }]}>
          <Ionicons name="arrow-back" size={22} color={theme.textPrimary} />
        </AnimatedPressable>
        <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
          <Text accessibilityRole="header" style={{
            fontFamily: theme.fontHeading, color: theme.textPrimary,
            fontSize: secondary || compact ? 20 : 26, lineHeight: secondary || compact ? 25 : 32,
          }}>{title}</Text>
          {wide && description}
        </View>
        {wide && action}
        {refresh && <WorkflowRefreshButton {...refresh} />}
      </View>
      {!wide && description}
      {!wide && action}
    </View>
  );
}

export function WorkflowHeader({ title, subtitle, eyebrow, action }: { title: string; subtitle: React.ReactNode; eyebrow?: string; action?: React.ReactNode }) {
  const { theme } = useTheme();
  return <View style={workflow.header}><View style={workflow.headerCopy}>{eyebrow ? <Text style={{ color: theme.textMuted, fontFamily: theme.fontSansSemiBold, fontSize: 11, letterSpacing: 1.4 }}>{eyebrow}</Text> : null}<Text accessibilityRole="header" style={{ color: theme.textPrimary, fontFamily: theme.fontHeading, fontSize: 27, lineHeight: 34 }}>{title}</Text><WorkflowHint>{subtitle}</WorkflowHint></View>{action}</View>;
}
export function WorkflowHeading({ title, subtitle, number, icon }: { title: string; subtitle?: string; number?: string; icon?: Icon }) {
  const { theme } = useTheme();
  return <View style={{ gap: 8 }}><View style={workflow.inline}>{number || icon ? <View style={[workflow.icon, { backgroundColor: theme.bg }]}>{icon ? <Ionicons name={icon} size={20} color={theme.textSecondary} /> : <Text style={{ color: theme.textSecondary, fontFamily: theme.fontSansSemiBold }}>{number}</Text>}</View> : null}<Text accessibilityRole="header" style={{ flex: 1, color: theme.textPrimary, fontFamily: theme.fontHeading, fontSize: 20, lineHeight: 27 }}>{title}</Text></View>{subtitle ? <WorkflowHint>{subtitle}</WorkflowHint> : null}</View>;
}
export function WorkflowHint({ children }: { children: React.ReactNode }) {
  const { theme } = useTheme();
  return <Text style={{ color: theme.textSecondary, fontFamily: theme.fontSans, fontSize: 14, lineHeight: 22 }}>{children}</Text>;
}
export function WorkflowTabs<T extends string>({value,options,onSelect,disabled=false}: {value:T;options:readonly {value:T;label:string;icon?:React.ComponentProps<typeof Ionicons>['name'];accessibilityLabel?:string}[];onSelect:(value:T)=>void;disabled?:boolean}) {
  const {theme} = useTheme();
  return <View accessibilityRole="tablist" style={{flexDirection:'row',flexWrap:'wrap',alignItems:'center',gap:4}}>
    {options.map(option => {
      const selected = option.value === value;
      return <AnimatedPressable key={option.value} accessibilityRole="tab" accessibilityLabel={option.accessibilityLabel ?? option.label} disabled={disabled}
        accessibilityState={{selected,disabled}} onPress={()=>onSelect(option.value)} hoverLift={false}
        style={{minHeight:44,maxWidth:'100%',flexDirection:'row',alignItems:'center',gap:6,justifyContent:'center',paddingHorizontal:12,borderBottomWidth:3,borderColor:selected ? theme.secondaryDark : 'transparent'}}>
        {option.icon && <Ionicons name={option.icon} size={16} color={selected ? theme.secondaryDark : theme.textSecondary}/>}<Text style={{fontFamily:selected ? theme.fontSansBold : theme.fontSansMedium,color:selected ? theme.secondaryDark : theme.textSecondary,fontSize:14}}>{option.label}</Text>
      </AnimatedPressable>;
    })}
  </View>;
}
export function WorkflowSummary({ title, children }: React.PropsWithChildren<{ title: string }>) {
  const [open, setOpen] = useState(false);
  const { theme } = useTheme();
  return <>
    <WorkflowButton size="small" variant="outline" accessibilityLabel={title}
      icon={<Ionicons name="stats-chart-outline" size={16} color={theme.textSecondary} />}
      onPress={() => setOpen(true)}>Resumen</WorkflowButton>
    {open && <DetailDialog visible title={title} onClose={() => setOpen(false)}>
      {children}
    </DetailDialog>}
  </>;
}

export function WorkflowMetric({value, label, icon}: {value: string | number; label: string; icon?: Icon}) {
  const { theme } = useTheme();
  return <View style={{alignSelf:'stretch',flexGrow:1,flexBasis:124,minWidth:112,padding:14,gap:5,borderWidth:1,borderRadius:12,borderColor:theme.border,backgroundColor:theme.bgCard}}>
    <View style={{flexDirection:'row',alignItems:'center',gap:9}}>{icon && <Ionicons name={icon} size={20} color={theme.secondaryDark} />}<Text style={{fontFamily:theme.fontSansSemiBold,color:theme.secondaryDark,fontSize:23,flexShrink:1}}>{value}</Text></View>
    <Text style={{fontFamily:theme.fontSans,color:theme.textSecondary,fontSize:13}}>{label}</Text>
  </View>;
}
export function WorkflowBadge({ label, tone = 'neutral' }: { label: string; tone?: 'success' | 'pending' | 'neutral' }) {
  const { theme } = useTheme();
  return <View style={[workflow.badge, { backgroundColor: tone === 'success' ? theme.successLight : tone === 'pending' ? theme.warningBg : theme.bg, borderColor: theme.border }]}><Text style={{ color: theme.textPrimary, fontFamily: theme.fontSansSemiBold, fontSize: 12, lineHeight: 18 }}>{label}</Text></View>;
}
export function WorkflowDisclosure({ title, children, initiallyOpen = false }: { title: string; children: React.ReactNode; initiallyOpen?: boolean }) {
  const [open, setOpen] = useState(initiallyOpen);
  return <View style={{ gap: 12 }}><WorkflowButton variant="ghost" accessibilityState={{ expanded: open }} onPress={() => setOpen(value => !value)}>{open ? 'Ocultar' : 'Mostrar'} {title}</WorkflowButton>{open ? children : null}</View>;
}
export function WorkflowNotice({ children, icon = 'information-circle-outline' }: { children: React.ReactNode; icon?: Icon }) {
  const { theme } = useTheme();
  return <View style={[workflow.notice, { backgroundColor: theme.bgCard, borderColor: theme.border }]}><Ionicons name={icon} size={21} color={theme.textSecondary} /><View style={{ flex: 1 }}><WorkflowHint>{children}</WorkflowHint></View></View>;
}
export function WorkflowEmpty({ title, description, icon = 'file-tray-outline', action }: { title: string; description: string; icon?: Icon; action?: React.ReactNode }) {
  const { theme } = useTheme();
  return <ReferralCard style={workflow.empty}><View style={[workflow.emptyIcon, { backgroundColor: theme.bg }]}><Ionicons name={icon} size={30} color={theme.textSecondary} /></View><WorkflowHeading title={title} /><View style={{ maxWidth: 580 }}><WorkflowHint>{description}</WorkflowHint></View>{action}</ReferralCard>;
}
export function WorkflowColumns({ children, primaryWeight = 1, gap = 20 }: {
  children: React.ReactNode; primaryWeight?: number; gap?: number;
}) {
  const [wide, setWide] = useState(false);
  return (
    <View onLayout={event => setWide(event.nativeEvent.layout.width >= 860)}
      style={{ flexDirection: wide ? 'row' : 'column', gap, width: '100%' }}>
      {React.Children.toArray(children).filter(Boolean).map((child, index) => (
        <View key={index} style={{ flex: wide ? (index === 0 ? primaryWeight : 1) : undefined, minWidth: 0, gap }}>
          {child}
        </View>
      ))}
    </View>
  );
}
export function WorkflowSelect<T extends string>({ label, value, options, onSelect, disabled }: { disabled?: boolean; label: string; value: T; options: readonly DropdownOption<T>[]; onSelect: (value: T) => void }) {
  const { theme } = useTheme();
  return <View style={{ gap: 7 }}><Text style={{ color: theme.textPrimary, fontFamily: theme.fontSansSemiBold, fontSize: 14 }}>{label}</Text><SimpleDropdown disabled={disabled} accessibilityLabel={label} value={value} options={options} onSelect={onSelect} presentation="portal" selectionIndicator="radio" highlightSelection={false} maxHeight={300} /></View>;
}

export function WorkflowSearch({label, placeholder, value, onChange, onSubmit, maxLength}: {
  label:string; placeholder:string; value:string; onChange:(value:string)=>void; onSubmit:()=>void; maxLength:number;
}) {
  const { theme } = useTheme();
  return <View style={{gap:7, flexGrow:1, flexBasis:190, minWidth:0}}>
    <Text style={{fontFamily:theme.fontSansSemiBold,color:theme.textPrimary,fontSize:14}}>Buscar</Text>
    <View style={{flexDirection:'row',alignItems:'center',minHeight:48,borderWidth:1,borderRadius:10,borderColor:theme.border,backgroundColor:theme.bgCard,paddingLeft:12}}>
      <TextInput value={value} accessibilityLabel={label} placeholder={placeholder} maxLength={maxLength}
        onChangeText={onChange} returnKeyType="search" onSubmitEditing={onSubmit} placeholderTextColor={theme.textMuted}
        style={{flex:1,minWidth:0,minHeight:44,color:theme.textPrimary,fontFamily:theme.fontSans,fontSize:14}} />
      <AnimatedPressable accessibilityRole="button" accessibilityLabel="Buscar" onPress={onSubmit} hoverLift={false} style={{width:44,minHeight:44,alignItems:'center',justifyContent:'center'}}>
        <Ionicons name="search-outline" size={19} color={theme.link} />
      </AnimatedPressable>
    </View>
  </View>;
}

export const workflow = StyleSheet.create({
  actions: {flexDirection:'row',flexWrap:'wrap',gap:10,alignItems:'center'},
  actionEnd: {flexDirection:'row',flexWrap:'wrap',justifyContent:'flex-end',alignItems:'center',gap:10},
  filterbar: {flexDirection:'row',flexWrap:'wrap',alignItems:'flex-end',gap:12},
  filterButton: {alignSelf:'flex-end',minHeight:48},
  panel: { flexGrow: 1 },
  filterItem: {flexGrow:1,flexBasis:154,minWidth:0},
  page: { width: '100%', maxWidth: 1400, alignSelf: 'center', padding: 20, gap: 20 },
  headerButton: {
    minWidth: 44, minHeight: 44, borderRadius: 12, borderWidth: 1, flexDirection: 'row',
    alignItems: 'center', justifyContent: 'center', gap: 8,
  },
  header: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 20, paddingVertical: 6 }, headerCopy: { flex: 1, minWidth: 220, gap: 8 },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 10 }, icon: { width: 36, height: 36, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  notice: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, padding: 16, borderWidth: 1, borderRadius: 14 },
  badge: { borderWidth: 1, borderRadius: 20, paddingHorizontal: 11, paddingVertical: 6, alignSelf: 'flex-start' },
  empty: { padding: 28, gap: 14, alignItems: 'flex-start', minHeight: 230, justifyContent: 'center' }, emptyIcon: { width: 58, height: 58, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  fieldRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 16 }, field: { flex: 1, minWidth: 220 },
  footer: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 16 },
});
