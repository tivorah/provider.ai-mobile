import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import { radius, space } from "../theme";
import { toneColors, type Tone } from "./Badge";
import { Icon, type IconName } from "./Icon";

const defaultIcon: Record<Tone, IconName> = {
  brand: "sparkles", success: "checkmark-circle", danger: "alert-circle", warning: "warning", info: "information-circle", neutral: "information-circle",
};

export function Banner({ tone = "info", title, message, icon, children }: { tone?: Tone; title?: string; message?: string; icon?: IconName; children?: ReactNode }) {
  const { bg, fg } = toneColors[tone];
  return <View style={[styles.banner, { backgroundColor: bg, borderColor: `${fg}22` }]} accessibilityRole={tone === "danger" ? "alert" : undefined}>
    <Icon name={icon ?? defaultIcon[tone]} size={20} color={fg} />
    <View style={styles.fill}>
      {title ? <Text style={[styles.title, { color: fg }]}>{title}</Text> : null}
      {message ? <Text style={[styles.message, { color: fg }]}>{message}</Text> : null}
      {children}
    </View>
  </View>;
}

const styles = StyleSheet.create({
  banner: { flexDirection: "row", gap: space.md, padding: space.md + 2, borderRadius: radius.md, borderWidth: 1, alignItems: "flex-start" },
  fill: { flex: 1, gap: 3 },
  title: { fontSize: 14, fontWeight: "800" },
  message: { fontSize: 13.5, lineHeight: 20 },
});
