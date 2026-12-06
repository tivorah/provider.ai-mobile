import { StyleSheet, Text, View } from "react-native";
import type { Wellbeing } from "../api";
import { colors, radius, type } from "../theme";
import { Pressy } from "./Pressy";

export const wellbeingOptions: { value: Wellbeing; label: string; emoji: string }[] = [
  { value: "great", label: "Great", emoji: "😄" },
  { value: "good", label: "Good", emoji: "🙂" },
  { value: "okay", label: "Okay", emoji: "😐" },
  { value: "low", label: "Low", emoji: "😔" },
  { value: "distressed", label: "Distressed", emoji: "😣" },
];

export function WellbeingPicker({ value, onChange }: { value?: Wellbeing; onChange: (value: Wellbeing | undefined) => void }) {
  return <View style={styles.wrap}>
    <Text style={type.label}>How was the participant's wellbeing?</Text>
    <View style={styles.row} accessibilityRole="radiogroup">
      {wellbeingOptions.map((option) => {
        const selected = option.value === value;
        return <Pressy key={option.value} accessibilityRole="radio" accessibilityState={{ selected }} accessibilityLabel={option.label} scaleTo={0.9}
          onPress={() => onChange(selected ? undefined : option.value)} style={[styles.option, selected && styles.selected]}>
          <Text style={styles.emoji}>{option.emoji}</Text>
          <Text style={[styles.label, selected && styles.selectedLabel]} numberOfLines={1} adjustsFontSizeToFit>{option.label}</Text>
        </Pressy>;
      })}
    </View>
  </View>;
}

const styles = StyleSheet.create({
  wrap: { gap: 9 },
  row: { flexDirection: "row", gap: 6 },
  option: { flex: 1, alignItems: "center", gap: 3, paddingVertical: 10, borderRadius: radius.md, borderWidth: 1.5, borderColor: colors.borderStrong, backgroundColor: colors.surface },
  selected: { borderColor: colors.brand, backgroundColor: colors.primarySoft },
  emoji: { fontSize: 24 },
  label: { fontSize: 11, fontWeight: "700", color: colors.muted }, selectedLabel: { color: colors.primaryText },
});
