import { StyleSheet, Text } from "react-native";
import { colors, radius } from "../theme";
import { Pressy } from "./Pressy";

export function Chip({ label, selected, onPress, prefix, count }: { label: string; selected: boolean; onPress: () => void; prefix?: string; count?: number }) {
  return <Pressy accessibilityRole="button" accessibilityState={{ selected }} accessibilityLabel={label} onPress={onPress} scaleTo={0.94}
    style={[styles.chip, selected && styles.selected]}>
    <Text style={[styles.label, selected && styles.selectedLabel]}>{prefix ? `${prefix}  ` : ""}{label}{count !== undefined ? `  ${count}` : ""}</Text>
  </Pressy>;
}

const styles = StyleSheet.create({
  chip: { paddingHorizontal: 14, minHeight: 38, justifyContent: "center", borderRadius: radius.pill, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderStrong },
  selected: { backgroundColor: colors.primary, borderColor: colors.primary },
  label: { fontSize: 14, fontWeight: "700", color: colors.text },
  selectedLabel: { color: colors.white },
});
