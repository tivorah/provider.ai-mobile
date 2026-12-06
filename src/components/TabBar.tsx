import { useEffect, useRef } from "react";
import { Animated, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors, space } from "../theme";
import { Icon, type IconName } from "./Icon";
import { Pressy } from "./Pressy";

export type TabKey = "home" | "shifts" | "roster" | "todo" | "team" | "pay" | "notes" | "profile";
export const tabCatalogue: Record<TabKey, { label: string; icon: IconName; activeIcon: IconName }> = {
  home: { label: "Home", icon: "home-outline", activeIcon: "home" },
  shifts: { label: "Shifts", icon: "calendar-outline", activeIcon: "calendar" },
  roster: { label: "Roster", icon: "calendar-outline", activeIcon: "calendar" },
  todo: { label: "To do", icon: "checkmark-done-circle-outline", activeIcon: "checkmark-done-circle" },
  team: { label: "Team", icon: "people-outline", activeIcon: "people" },
  pay: { label: "Pay", icon: "wallet-outline", activeIcon: "wallet" },
  notes: { label: "My notes", icon: "document-text-outline", activeIcon: "document-text" },
  profile: { label: "Me", icon: "person-circle-outline", activeIcon: "person-circle" },
};
type Tab = { key: TabKey; label: string; icon: IconName; activeIcon: IconName };

function TabButton({ tab, active, badge, onPress }: { tab: Tab; active: boolean; badge?: number; onPress: () => void }) {
  const progress = useRef(new Animated.Value(active ? 1 : 0)).current;
  useEffect(() => { Animated.spring(progress, { toValue: active ? 1 : 0, useNativeDriver: true, speed: 18, bounciness: 8 }).start(); }, [active, progress]);
  return <Pressy accessibilityRole="tab" accessibilityState={{ selected: active }} accessibilityLabel={badge ? `${tab.label}, ${badge} need attention` : tab.label} onPress={onPress} style={styles.tab} scaleTo={0.9}>
    <View>
      <Animated.View style={[styles.pill, { opacity: progress, transform: [{ scaleX: progress.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) }] }]} />
      <View style={styles.iconWrap}><Icon name={active ? tab.activeIcon : tab.icon} size={23} color={active ? colors.primaryText : colors.muted} /></View>
      {badge ? <View style={styles.badge}><Text style={styles.badgeText}>{badge > 9 ? "9+" : badge}</Text></View> : null}
    </View>
    <Text style={[styles.label, active && styles.activeLabel]}>{tab.label}</Text>
  </Pressy>;
}

/** The tabs this person's role needs, at most five, in order. */
export function TabBar({ tabs: keys, active, onChange, badges }: { tabs: TabKey[]; active: TabKey; onChange: (tab: TabKey) => void; badges?: Partial<Record<TabKey, number>> }) {
  const insets = useSafeAreaInsets();
  const tabs: Tab[] = keys.map((key) => ({ key, ...tabCatalogue[key] }));
  return <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, space.sm) }]} accessibilityRole="tablist">
    {tabs.map((tab) => <TabButton key={tab.key} tab={tab} active={tab.key === active} badge={badges?.[tab.key]} onPress={() => onChange(tab.key)} />)}
  </View>;
}

const styles = StyleSheet.create({
  bar: { flexDirection: "row", backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: space.sm, paddingHorizontal: space.sm },
  tab: { flex: 1, alignItems: "center", gap: 3, minHeight: 50 },
  pill: { position: "absolute", left: -6, right: -6, top: -3, bottom: -3, borderRadius: 16, backgroundColor: colors.primarySoft },
  iconWrap: { width: 52, height: 30, alignItems: "center", justifyContent: "center" },
  label: { fontSize: 11.5, fontWeight: "600", color: colors.muted }, activeLabel: { color: colors.primaryText, fontWeight: "800" },
  badge: { position: "absolute", top: -4, right: 6, minWidth: 18, height: 18, borderRadius: 9, backgroundColor: colors.danger, alignItems: "center", justifyContent: "center", paddingHorizontal: 4, borderWidth: 2, borderColor: colors.surface },
  badgeText: { color: colors.white, fontSize: 10, fontWeight: "800" },
});
