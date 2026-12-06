import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import { colors, space, type } from "../theme";
import { FadeIn } from "./FadeIn";
import { Icon, type IconName } from "./Icon";

export function EmptyState({ icon, title, message, children }: { icon: IconName; title: string; message: string; children?: ReactNode }) {
  return <FadeIn style={styles.wrap}>
    <View style={styles.circle}><Icon name={icon} size={30} color={colors.brand} /></View>
    <Text style={[type.heading, styles.center]}>{title}</Text>
    <Text style={[type.small, styles.center]}>{message}</Text>
    {children}
  </FadeIn>;
}

const styles = StyleSheet.create({
  wrap: { alignItems: "center", paddingVertical: 40, paddingHorizontal: space.xl, gap: space.sm },
  circle: { width: 72, height: 72, borderRadius: 36, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center", marginBottom: space.sm },
  center: { textAlign: "center" },
});
