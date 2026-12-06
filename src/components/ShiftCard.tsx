import { StyleSheet, Text, View } from "react-native";
import type { Shift } from "../api";
import { dateParts, formatDuration, formatTimeRange } from "../format";
import { colors, radius, space, type } from "../theme";
import { ShiftStatusBadge } from "./Badge";
import { cardStyle } from "./Card";
import { Icon } from "./Icon";
import { Pressy } from "./Pressy";

export function ShiftCard({ shift, onPress }: { shift: Shift; onPress: () => void }) {
  const parts = dateParts(shift.startsAt);
  const live = shift.status === "in_progress";
  const muted = shift.status === "cancelled";
  return <Pressy accessibilityRole="button" accessibilityLabel={`${shift.participantName}, ${parts.weekday} ${parts.day} ${parts.month}, ${formatTimeRange(shift.startsAt, shift.endsAt)}`} onPress={onPress}
    style={[cardStyle, styles.card, live && styles.live, muted && styles.muted]}>
    <View style={[styles.date, live && styles.dateLive]}>
      <Text style={[styles.weekday, live && styles.onBrand]}>{parts.weekday}</Text>
      <Text style={[styles.day, live && styles.onBrand]}>{parts.day}</Text>
      <Text style={[styles.month, live && styles.onBrand]}>{parts.month}</Text>
    </View>
    <View style={styles.body}>
      <View style={styles.top}>
        <Text style={styles.time}>{formatTimeRange(shift.startsAt, shift.endsAt)} · {formatDuration(shift.startsAt, shift.endsAt)}</Text>
      </View>
      <Text style={[type.heading, muted && styles.strike]} numberOfLines={1}>{shift.participantName}</Text>
      <View style={styles.locationRow}>
        <Icon name="location-outline" size={14} color={colors.muted} />
        <Text style={[type.small, styles.fill]} numberOfLines={1}>{shift.location || "Location to be confirmed"}</Text>
      </View>
      <ShiftStatusBadge status={shift.status} />
    </View>
    <Icon name="chevron-forward" size={18} color={colors.subtle} />
  </Pressy>;
}

const styles = StyleSheet.create({
  card: { flexDirection: "row", alignItems: "center", gap: space.md },
  live: { borderColor: colors.brand, borderWidth: 1.5, backgroundColor: "#fffaf6" },
  muted: { opacity: 0.7 },
  date: { width: 56, paddingVertical: 8, borderRadius: radius.md, backgroundColor: colors.primarySoft, alignItems: "center" },
  dateLive: { backgroundColor: colors.brand },
  weekday: { fontSize: 11, fontWeight: "700", color: colors.primaryText, textTransform: "uppercase" },
  day: { fontSize: 22, fontWeight: "800", color: colors.ink, lineHeight: 26 },
  month: { fontSize: 11, fontWeight: "600", color: colors.muted },
  onBrand: { color: colors.white },
  body: { flex: 1, gap: 5 },
  top: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  time: { fontSize: 13, fontWeight: "700", color: colors.primaryText },
  locationRow: { flexDirection: "row", alignItems: "center", gap: 4 }, fill: { flex: 1 },
  strike: { textDecorationLine: "line-through", color: colors.muted },
});
