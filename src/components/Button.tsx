import { ActivityIndicator, StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";
import { colors, radius } from "../theme";
import { Icon, type IconName } from "./Icon";
import { Pressy } from "./Pressy";

type Variant = "primary" | "secondary" | "ghost" | "danger" | "dark";
interface Props {
  label: string; onPress: () => void; variant?: Variant; icon?: IconName; loading?: boolean; disabled?: boolean;
  size?: "md" | "lg" | "sm"; style?: StyleProp<ViewStyle>; accessibilityHint?: string;
}

const palette: Record<Variant, { bg: string; fg: string; border?: string }> = {
  primary: { bg: colors.primary, fg: colors.white },
  secondary: { bg: colors.primarySoft, fg: colors.primaryText, border: colors.primaryTint },
  ghost: { bg: "transparent", fg: colors.primaryText },
  danger: { bg: colors.dangerSoft, fg: colors.danger },
  dark: { bg: colors.ink, fg: colors.white },
};

export function Button({ label, onPress, variant = "primary", icon, loading, disabled, size = "lg", style, accessibilityHint }: Props) {
  const tone = palette[variant];
  const inactive = disabled || loading;
  return <Pressy
    accessibilityRole="button" accessibilityLabel={label} accessibilityHint={accessibilityHint} accessibilityState={{ disabled: !!inactive, busy: !!loading }}
    onPress={onPress} disabled={inactive}
    style={[styles.base, styles[size], { backgroundColor: tone.bg, borderColor: tone.border ?? "transparent" }, variant === "primary" && styles.lift, inactive && styles.disabled, style]}
  >
    <View style={styles.row}>
      {loading ? <ActivityIndicator size="small" color={tone.fg} /> : icon ? <Icon name={icon} size={size === "sm" ? 16 : 19} color={tone.fg} /> : null}
      <Text style={[styles.label, size === "sm" && styles.labelSmall, { color: tone.fg }]} numberOfLines={1}>{label}</Text>
    </View>
  </Pressy>;
}

const styles = StyleSheet.create({
  base: { borderRadius: radius.pill, alignItems: "center", justifyContent: "center", paddingHorizontal: 20, borderWidth: 1 },
  lg: { minHeight: 54 }, md: { minHeight: 46 }, sm: { minHeight: 36, paddingHorizontal: 14 },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  label: { fontSize: 16, fontWeight: "700", letterSpacing: 0.1 }, labelSmall: { fontSize: 13 },
  lift: { shadowColor: colors.primary, shadowOpacity: 0.28, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 3 },
  disabled: { opacity: 0.45 },
});
