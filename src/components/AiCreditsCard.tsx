import { useEffect, useRef } from "react";
import { Animated, Easing, StyleSheet, Text, View } from "react-native";
import type { AiCreditsBrief } from "../api";
import { colors, radius, space, type } from "../theme";
import { Card } from "./Card";
import { Icon } from "./Icon";
import { Skeleton } from "./Skeleton";

const whole = (value: number) => Math.round(value).toLocaleString("en-AU");
const dayMonth = (iso: string) => new Date(iso).toLocaleDateString("en-AU", { day: "numeric", month: "short" });

/**
 * This month's AI credits for people allowed to see them: a meter that fills as the page opens, days until the 1st,
 * and what the month is likely to come to. Limits and buying more are in Settings on the web.
 */
export function AiCreditsCard({ data, loading }: { data: AiCreditsBrief | null; loading: boolean }) {
  const fill = useRef(new Animated.Value(0)).current;
  const percent = Math.min(100, data?.percent ?? 0);
  useEffect(() => { Animated.timing(fill, { toValue: percent, duration: 900, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start(); }, [fill, percent]);
  if (loading && !data) return <Card><Skeleton height={18} width={140} /><Skeleton height={10} rounded={5} style={styles.gapTop} /><Skeleton height={14} width={200} style={styles.gapTop} /></Card>;
  if (!data) return null;
  const tone = data.status === "used_up" ? colors.danger : data.status === "low" ? colors.warning : colors.primary;
  const runsOut = data.forecast?.runsOutOn;
  return <Card>
    <View style={styles.head}>
      <View style={styles.title}><Icon name="sparkles-outline" size={16} color={colors.primaryText} /><Text style={type.label}>AI credits</Text></View>
      <Text style={[styles.badge, { color: tone }]}>{data.status === "used_up" ? "Used up" : data.status === "low" ? "Running low" : "Plenty left"}</Text>
    </View>
    <Text style={styles.big} accessibilityLabel={`${whole(data.used)} of ${whole(data.plan.credits)} AI credits used this month`}>{whole(data.used)}<Text style={styles.of}> of {whole(data.plan.credits)} used</Text></Text>
    <View style={styles.track} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(percent) }}>
      <Animated.View style={[styles.bar, { backgroundColor: tone, width: fill.interpolate({ inputRange: [0, 100], outputRange: ["0%", "100%"] }) }]} />
    </View>
    <Text style={styles.line}>Resets in {data.month.daysLeft} {data.month.daysLeft === 1 ? "day" : "days"}{data.forecast ? ` · likely ${whole(data.forecast.projected)} by month end` : ""}{data.topUpsLeft > 0 ? ` · ${whole(data.topUpsLeft)} bought credits left` : ""}</Text>
    {runsOut ? <Text style={[styles.line, styles.warn]}>Likely to run out around {dayMonth(runsOut)}. Change limits or add credits in Settings on the web.</Text> : null}
  </Card>;
}

const styles = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  title: { flexDirection: "row", alignItems: "center", gap: 6 },
  badge: { fontSize: 12.5, fontWeight: "800" },
  big: { fontSize: 26, fontWeight: "800", color: colors.ink, letterSpacing: -0.6, marginTop: space.sm },
  of: { fontSize: 14, fontWeight: "600", color: colors.muted, letterSpacing: 0 },
  track: { height: 10, borderRadius: radius.pill, backgroundColor: colors.border, overflow: "hidden", marginTop: space.sm },
  bar: { height: "100%", borderRadius: radius.pill },
  line: { fontSize: 13, color: colors.muted, marginTop: space.sm, lineHeight: 18 },
  warn: { color: colors.warning, fontWeight: "700" },
  gapTop: { marginTop: space.sm },
});
