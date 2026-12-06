import type { ReactNode } from "react";
import { Alert, Linking, StyleSheet, Text, TextInput, View, type StyleProp, type ViewStyle } from "react-native";
import { initials } from "../format";
import { colors, radius, shadow, space, type } from "../theme";
import { Icon, type IconName } from "./Icon";
import { Pressy } from "./Pressy";

/** A heading over a group on Home and the management screens, with an optional link on the right. */
export function SectionTitle({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  return <View style={styles.sectionTitle}>
    <Text style={type.heading} accessibilityRole="header">{title}</Text>
    {action && onAction ? <Pressy accessibilityRole="button" accessibilityLabel={action} onPress={onAction} hitSlop={8} scaleTo={0.94}><Text style={styles.sectionAction}>{action}</Text></Pressy> : null}
  </View>;
}

/** A big square shortcut: one tap to the thing. A count shows what is waiting behind it. */
export function Tile({ icon, label, hint, count, tone = "neutral", onPress }: { icon: IconName; label: string; hint?: string; count?: number; tone?: "neutral" | "brand" | "danger"; onPress: () => void }) {
  const accent = tone === "danger" ? colors.danger : colors.primaryText;
  return <Pressy accessibilityRole="button" accessibilityLabel={`${label}${count ? `, ${count} waiting` : ""}`} accessibilityHint={hint} onPress={onPress} scaleTo={0.95} style={[styles.tile, tone === "brand" && styles.tileBrand]}>
    <View style={[styles.tileIcon, tone === "brand" && styles.tileIconBrand, tone === "danger" && styles.tileIconDanger]}><Icon name={icon} size={21} color={tone === "brand" ? colors.white : accent} /></View>
    <Text style={[styles.tileLabel, tone === "brand" && styles.white]} numberOfLines={2}>{label}</Text>
    {hint ? <Text style={[styles.tileHint, tone === "brand" && styles.whiteSoft]} numberOfLines={1}>{hint}</Text> : null}
    {count ? <View style={[styles.tileCount, tone === "danger" && styles.tileCountDanger]}><Text style={styles.tileCountText}>{count > 99 ? "99+" : count}</Text></View> : null}
  </Pressy>;
}

/** Tiles two to a row (three on wide phones), wrapping. */
export function TileGrid({ children }: { children: ReactNode }) {
  return <View style={styles.grid}>{children}</View>;
}

/** One number with a label, tappable when there is somewhere to go. */
export function Stat({ value, label, tone, onPress }: { value: number | string; label: string; tone?: "brand" | "danger"; onPress?: () => void }) {
  const body = <>
    <Text style={[styles.statValue, tone === "brand" && { color: colors.primaryText }, tone === "danger" && { color: colors.danger }]}>{value}</Text>
    <Text style={styles.statLabel} numberOfLines={2}>{label}</Text>
  </>;
  return onPress ? <Pressy accessibilityRole="button" accessibilityLabel={`${value} ${label}`} onPress={onPress} scaleTo={0.96} style={styles.stat}>{body}</Pressy>
    : <View style={styles.stat} accessible accessibilityLabel={`${value} ${label}`}>{body}</View>;
}

export function Avatar({ first, last, size = 42, tone = "soft" }: { first?: string; last?: string; size?: number; tone?: "soft" | "brand" }) {
  return <View style={[styles.avatar, { width: size, height: size, borderRadius: size / 2 }, tone === "brand" && styles.avatarBrand]}>
    <Text style={[styles.avatarText, { fontSize: size * 0.36 }, tone === "brand" && styles.white]}>{initials(first, last)}</Text>
  </View>;
}

const open = async (url: string, what: string) => {
  try { await Linking.openURL(url); } catch { Alert.alert(`Couldn't ${what}`, "This phone can't open that. The details are on screen to copy."); }
};
/** Call, text and email buttons. A missing phone number turns the first two off rather than hiding them. */
export function ContactButtons({ name, phone, email, style }: { name: string; phone?: string; email?: string; style?: StyleProp<ViewStyle> }) {
  const digits = phone?.replace(/[^\d+]/g, "");
  return <View style={[styles.contacts, style]}>
    <ContactButton icon="call" label={`Call ${name}`} disabled={!digits} onPress={() => void open(`tel:${digits}`, "start a call")} />
    <ContactButton icon="chatbubble-ellipses" label={`Text ${name}`} disabled={!digits} onPress={() => void open(`sms:${digits}`, "start a message")} />
    <ContactButton icon="mail" label={`Email ${name}`} disabled={!email} onPress={() => void open(`mailto:${email}`, "start an email")} />
  </View>;
}
function ContactButton({ icon, label, disabled, onPress }: { icon: IconName; label: string; disabled: boolean; onPress: () => void }) {
  return <Pressy accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} hitSlop={6} scaleTo={0.9} style={[styles.contact, disabled && styles.contactOff]}>
    <Icon name={icon} size={18} color={disabled ? colors.subtle : colors.primaryText} />
  </Pressy>;
}

export function SearchField({ value, onChangeText, placeholder, onFocus, autoFocus }: { value: string; onChangeText: (value: string) => void; placeholder: string; onFocus?: () => void; autoFocus?: boolean }) {
  return <View style={styles.search}>
    <Icon name="search" size={18} color={colors.muted} />
    <TextInput value={value} onChangeText={onChangeText} placeholder={placeholder} placeholderTextColor={colors.subtle} onFocus={onFocus} autoFocus={autoFocus}
      style={styles.searchInput} returnKeyType="search" autoCorrect={false} accessibilityLabel={placeholder} clearButtonMode="while-editing" />
    {value ? <Pressy accessibilityRole="button" accessibilityLabel="Clear search" onPress={() => onChangeText("")} hitSlop={8} scaleTo={0.9}><Icon name="close-circle" size={18} color={colors.subtle} /></Pressy> : null}
  </View>;
}

/** A row in a list card: icon or avatar, two lines of text, and something on the right. */
export function ListRow({ left, title, subtitle, right, onPress, label }: { left?: ReactNode; title: string; subtitle?: string; right?: ReactNode; onPress?: () => void; label?: string }) {
  const body = <>
    {left}
    <View style={styles.fill}>
      <Text style={styles.rowTitle} numberOfLines={1}>{title}</Text>
      {subtitle ? <Text style={type.small} numberOfLines={2}>{subtitle}</Text> : null}
    </View>
    {right}
  </>;
  return onPress ? <Pressy accessibilityRole="button" accessibilityLabel={label ?? title} onPress={onPress} scaleTo={0.98} style={styles.row}>{body}</Pressy> : <View style={styles.row}>{body}</View>;
}

const styles = StyleSheet.create({
  fill: { flex: 1, gap: 2 },
  white: { color: colors.white }, whiteSoft: { color: "#fff3ea" },
  sectionTitle: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space.md, marginTop: space.sm },
  sectionAction: { fontSize: 14, fontWeight: "800", color: colors.primaryText },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: space.md },
  tile: { flexGrow: 1, flexBasis: "45%", minHeight: 112, backgroundColor: colors.surface, borderRadius: radius.lg, padding: space.lg, gap: 6, borderWidth: 1, borderColor: colors.border, ...shadow },
  tileBrand: { backgroundColor: colors.brand, borderColor: colors.brand },
  tileIcon: { width: 38, height: 38, borderRadius: 12, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center", marginBottom: 2 },
  tileIconBrand: { backgroundColor: "rgba(255,255,255,0.22)" }, tileIconDanger: { backgroundColor: colors.dangerSoft },
  tileLabel: { fontSize: 15, fontWeight: "800", color: colors.ink, letterSpacing: -0.2 },
  tileHint: { fontSize: 12.5, color: colors.muted },
  tileCount: { position: "absolute", top: space.md, right: space.md, minWidth: 24, height: 24, borderRadius: 12, paddingHorizontal: 6, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center" },
  tileCountDanger: { backgroundColor: colors.danger },
  tileCountText: { color: colors.white, fontSize: 12, fontWeight: "800" },
  stat: { flex: 1, backgroundColor: colors.surface, borderRadius: radius.lg, padding: space.md, borderWidth: 1, borderColor: colors.border, gap: 2, minHeight: 78 },
  statValue: { fontSize: 26, fontWeight: "800", color: colors.ink, letterSpacing: -0.6 },
  statLabel: { fontSize: 12.5, fontWeight: "600", color: colors.muted },
  avatar: { backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center" },
  avatarBrand: { backgroundColor: colors.brand },
  avatarText: { fontWeight: "800", color: colors.primaryText },
  contacts: { flexDirection: "row", gap: space.sm },
  contact: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center" },
  contactOff: { backgroundColor: colors.surfaceMuted },
  search: { flexDirection: "row", alignItems: "center", gap: space.sm, backgroundColor: colors.surface, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.borderStrong, paddingHorizontal: space.lg, minHeight: 48 },
  searchInput: { flex: 1, fontSize: 15.5, color: colors.ink, paddingVertical: 10 },
  row: { flexDirection: "row", alignItems: "center", gap: space.md, paddingVertical: space.sm },
  rowTitle: { fontSize: 15.5, fontWeight: "700", color: colors.ink },
});
