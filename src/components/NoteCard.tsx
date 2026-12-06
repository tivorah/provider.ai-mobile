import { StyleSheet, Text, View } from "react-native";
import type { ShiftNote } from "../api";
import { formatClock, formatDayShort, formatRelative } from "../format";
import { colors, radius, space, type } from "../theme";
import { NoteStatusBadge } from "./Badge";
import { cardStyle } from "./Card";
import { Icon } from "./Icon";
import { Pressy } from "./Pressy";
import { wellbeingOptions } from "./WellbeingPicker";

export function NoteCard({ note, onPress, showParticipant }: { note: ShiftNote; onPress: () => void; showParticipant?: boolean }) {
  const returned = note.status === "returned";
  const mood = wellbeingOptions.find((option) => option.value === note.wellbeing);
  return <Pressy accessibilityRole="button" accessibilityLabel={`${note.kind === "completion" ? "Completion" : "Progress"} note, ${note.status}`} onPress={onPress}
    style={[cardStyle, styles.card, returned && styles.returned]}>
    <View style={styles.top}>
      <NoteStatusBadge status={note.status} />
      <Text style={type.small}>{formatRelative(note.updatedAt)}</Text>
    </View>
    {showParticipant ? <Text style={type.heading} numberOfLines={1}>{note.participantName}</Text> : null}
    <Text style={styles.meta}>{note.kind === "completion" ? "Completion note" : "Progress note"} · {formatDayShort(note.shiftStartsAt)}</Text>
    <Text style={type.body} numberOfLines={3}>{note.body}</Text>
    {returned && note.reviewComment ? <View style={styles.comment}>
      <Icon name="chatbubble-ellipses" size={15} color={colors.danger} />
      <Text style={styles.commentText} numberOfLines={2}><Text style={styles.bold}>{note.reviewedByName ?? "Reviewer"}: </Text>{note.reviewComment}</Text>
    </View> : null}
    <View style={styles.tags}>
      {mood ? <Text style={styles.tag}>{mood.emoji} {mood.label}</Text> : null}
      {note.hasAudio ? <Text style={styles.tag}>🎙 {note.audioDurationSeconds ? formatClock(note.audioDurationSeconds) : "Voice"}</Text> : null}
      {note.source === "ai_assisted" ? <Text style={styles.tag}>✨ AI assisted</Text> : null}
      {note.incidentOccurred ? <Text style={[styles.tag, styles.incident]}>⚠️ {note.incident ? note.incident.number : "Incident"}</Text> : null}
    </View>
  </Pressy>;
}

const styles = StyleSheet.create({
  card: { gap: space.sm },
  returned: { borderColor: "#f3b4b4", borderWidth: 1.5 },
  top: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  meta: { fontSize: 12.5, fontWeight: "700", color: colors.primaryText },
  comment: { flexDirection: "row", gap: 8, backgroundColor: colors.dangerSoft, borderRadius: radius.sm, padding: 10, alignItems: "flex-start" },
  commentText: { flex: 1, color: colors.danger, fontSize: 13, lineHeight: 19 }, bold: { fontWeight: "800" },
  tags: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  tag: { fontSize: 12, fontWeight: "600", color: colors.text, backgroundColor: colors.surfaceMuted, paddingHorizontal: 8, paddingVertical: 4, borderRadius: radius.pill, overflow: "hidden" },
  incident: { backgroundColor: colors.warningSoft, color: colors.warning },
});
