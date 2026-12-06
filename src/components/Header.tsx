import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import { colors, space, type } from "../theme";
import { Icon } from "./Icon";
import { Pressy } from "./Pressy";

/** Top bar for pushed screens: back button, centred title, optional trailing action. */
export function Header({ title, onBack, right }: { title: string; onBack: () => void; right?: ReactNode }) {
  return <View style={styles.bar}>
    <Pressy accessibilityRole="button" accessibilityLabel="Back" onPress={onBack} hitSlop={10} style={styles.back} scaleTo={0.9}>
      <Icon name="chevron-back" size={22} color={colors.ink} />
    </Pressy>
    <Text style={[type.heading, styles.title]} numberOfLines={1} accessibilityRole="header">{title}</Text>
    <View style={styles.right}>{right}</View>
  </View>;
}

/** Large title for tab roots. */
export function TabTitle({ eyebrow, title, right }: { eyebrow?: string; title: string; right?: ReactNode }) {
  return <View style={styles.tabTitle}>
    <View style={styles.fill}>
      {eyebrow ? <Text style={type.eyebrow} numberOfLines={1}>{eyebrow}</Text> : null}
      <Text style={type.display} accessibilityRole="header">{title}</Text>
    </View>
    {right}
  </View>;
}

const styles = StyleSheet.create({
  bar: { flexDirection: "row", alignItems: "center", paddingHorizontal: space.md, paddingVertical: space.sm, gap: space.sm, minHeight: 54 },
  back: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: colors.border },
  title: { flex: 1, textAlign: "center" },
  right: { minWidth: 40, alignItems: "flex-end" },
  tabTitle: { flexDirection: "row", alignItems: "flex-end", gap: space.md, paddingTop: space.md, paddingBottom: space.sm },
  fill: { flex: 1, gap: 4 },
});
