import { forwardRef, useState } from "react";
import { StyleSheet, Text, TextInput, View, type TextInputInstance, type TextInputProps } from "react-native";
import { colors, radius, type } from "../theme";

type Props = TextInputProps & { label: string; hint?: string; min?: number; showCount?: boolean; trailing?: React.ReactNode };

export const TextField = forwardRef<TextInputInstance, Props>(function TextField({ label, hint, min, showCount, maxLength, value, multiline, style, onFocus, onBlur, trailing, ...rest }, ref) {
  const [focused, setFocused] = useState(false);
  const length = value?.trim().length ?? 0;
  const short = min !== undefined && length > 0 && length < min;
  return <View style={styles.wrap}>
    <View style={styles.labelRow}>
      <Text style={type.label}>{label}</Text>
      {showCount && maxLength ? <Text style={[styles.count, short && styles.countWarn]}>{min && length < min ? `${length}/${min} min` : `${value?.length ?? 0}/${maxLength}`}</Text> : null}
    </View>
    <View style={[styles.box, focused && styles.focused]}>
      <TextInput
        ref={ref}
        {...rest}
        value={value}
        maxLength={maxLength}
        multiline={multiline}
        accessibilityLabel={rest.accessibilityLabel ?? label}
        placeholderTextColor={colors.subtle}
        textAlignVertical={multiline ? "top" : "center"}
        onFocus={(event) => { setFocused(true); onFocus?.(event); }}
        onBlur={(event) => { setFocused(false); onBlur?.(event); }}
        style={[styles.input, multiline && styles.multiline, style]}
      />
      {trailing}
    </View>
    {hint ? <Text style={type.small}>{hint}</Text> : null}
  </View>;
});

const styles = StyleSheet.create({
  wrap: { gap: 7 },
  labelRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  count: { fontSize: 12, color: colors.subtle, fontVariant: ["tabular-nums"] }, countWarn: { color: colors.warning, fontWeight: "700" },
  box: { flexDirection: "row", alignItems: "center", backgroundColor: colors.surface, borderWidth: 1.5, borderColor: colors.borderStrong, borderRadius: radius.md },
  focused: { borderColor: colors.brand, backgroundColor: colors.white },
  input: { flex: 1, minHeight: 50, paddingHorizontal: 14, fontSize: 16, color: colors.ink },
  multiline: { minHeight: 150, paddingTop: 14, paddingBottom: 14, lineHeight: 22 },
});
