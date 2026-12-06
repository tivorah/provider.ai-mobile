import { useCallback, useEffect, useState } from "react";
import { Alert, LayoutAnimation, Linking, Platform, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { errorMessage, workerApi, type ShiftNote } from "../api";
import { useNavigation, useSession } from "../app-context";
import { Banner } from "../components/Banner";
import { ShiftStatusBadge } from "../components/Badge";
import { Button } from "../components/Button";
import { Card } from "../components/Card";
import { EmptyState } from "../components/EmptyState";
import { FadeIn } from "../components/FadeIn";
import { Header } from "../components/Header";
import { Icon, type IconName } from "../components/Icon";
import { NoteCard } from "../components/NoteCard";
import { Pressy } from "../components/Pressy";
import { ShiftBriefSection } from "../components/ShiftBrief";
import { CardSkeleton } from "../components/Skeleton";
import { canAddNotes, formatDay, formatDuration, formatTime } from "../format";
import { colors, radius, space, type } from "../theme";

function DetailRow({ icon, label, value, onPress }: { icon: IconName; label: string; value: string; onPress?: () => void }) {
  const content = <>
    <View style={styles.rowIcon}><Icon name={icon} size={18} color={colors.primaryText} /></View>
    <View style={styles.fill}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue}>{value}</Text>
    </View>
    {onPress ? <Icon name="navigate-circle-outline" size={22} color={colors.primaryText} /> : null}
  </>;
  return onPress
    ? <Pressy accessibilityRole="link" accessibilityLabel={`${label}: ${value}. Open in maps`} onPress={onPress} style={styles.row}>{content}</Pressy>
    : <View style={styles.row}>{content}</View>;
}

function openMaps(address: string) {
  const query = encodeURIComponent(address);
  const url = Platform.OS === "ios" ? `http://maps.apple.com/?q=${query}` : `geo:0,0?q=${query}`;
  Linking.openURL(url).catch(() => Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${query}`));
}

export function ShiftDetailScreen({ shiftId }: { shiftId: string }) {
  const { token, shifts, upsertShift, refreshShifts, notesVersion } = useSession();
  const { pop, push } = useNavigation();
  const shift = shifts.find((item) => item.id === shiftId);
  const [notes, setNotes] = useState<ShiftNote[] | null>(null);
  const [notesError, setNotesError] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const hasNotes = shift ? shift.status === "in_progress" || shift.status === "completed" : false;

  const loadNotes = useCallback(async () => {
    if (!hasNotes) { setNotes([]); return; }
    try {
      const items = await workerApi.shiftNotes(token, shiftId);
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
      setNotes([...items].reverse());
      setNotesError("");
    } catch (cause) {
      setNotesError(errorMessage(cause, "Couldn't load notes for this shift."));
      setNotes((current) => current ?? []);
    }
  }, [hasNotes, shiftId, token]);

  useEffect(() => { void loadNotes(); }, [loadNotes, notesVersion]);

  async function onRefresh() {
    setRefreshing(true);
    await Promise.all([refreshShifts(), loadNotes()]);
    setRefreshing(false);
  }

  if (!shift) {
    return <View style={styles.page}>
      <Header title="Shift" onBack={pop} />
      <EmptyState icon="calendar-clear-outline" title="Shift unavailable" message="This shift may have been changed or removed by your coordinator." />
    </View>;
  }

  async function clockIn() {
    if (!shift) return;
    setBusy(true); setError("");
    try {
      const updated = await workerApi.clockIn(token, shift.id);
      LayoutAnimation.configureNext(LayoutAnimation.Presets.spring);
      upsertShift(updated);
    } catch (cause) {
      setError(errorMessage(cause, "Couldn't clock in."));
    } finally { setBusy(false); }
  }

  const confirmClockIn = () => Alert.alert("Clock in?", `Start your shift with ${shift.participantName} now.`, [{ text: "Cancel", style: "cancel" }, { text: "Clock in", onPress: () => void clockIn() }]);
  const notesOpen = canAddNotes(shift);
  const returned = notes?.filter((note) => note.status === "returned").length ?? 0;

  return <View style={styles.page}>
    <Header title="Shift" onBack={pop} />
    <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.brand} colors={[colors.brand]} />}>
      <FadeIn>
        <View style={[styles.hero, shift.status === "in_progress" && styles.heroLive]}>
          <ShiftStatusBadge status={shift.status} />
          <Text style={type.display} numberOfLines={2}>{shift.participantName}</Text>
          <Text style={styles.heroDate}>{formatDay(shift.startsAt)}</Text>
          <View style={styles.timeRow}>
            <View style={styles.timeBlock}><Text style={styles.timeLabel}>Start</Text><Text style={styles.timeValue}>{formatTime(shift.startsAt)}</Text></View>
            <Icon name="arrow-forward" size={18} color={colors.subtle} />
            <View style={styles.timeBlock}><Text style={styles.timeLabel}>End</Text><Text style={styles.timeValue}>{formatTime(shift.endsAt)}</Text></View>
            <View style={styles.durationPill}><Text style={styles.durationText}>{formatDuration(shift.startsAt, shift.endsAt)}</Text></View>
          </View>
        </View>
      </FadeIn>

      <FadeIn index={1}>
        <Card>
          <DetailRow icon="location" label="Location" value={shift.location || "To be confirmed"} onPress={shift.location ? () => openMaps(shift.location) : undefined} />
          {shift.notes ? <DetailRow icon="clipboard-outline" label="Notes from your coordinator" value={shift.notes} /> : null}
          {shift.clockedInAt ? <DetailRow icon="log-in-outline" label="Clocked in" value={formatTime(shift.clockedInAt)} /> : null}
          {shift.clockedOutAt ? <DetailRow icon="log-out-outline" label="Clocked out" value={formatTime(shift.clockedOutAt)} /> : null}
        </Card>
      </FadeIn>

      {shift.status !== "cancelled" ? <ShiftBriefSection shiftId={shift.id} /> : null}

      {error ? <Banner tone="danger" title="That didn't work" message={error} /> : null}

      {shift.status === "published" ? <FadeIn index={2} style={styles.actions}>
        <Button label={busy ? "Clocking in…" : "Clock in"} icon="finger-print" loading={busy} onPress={confirmClockIn} />
        <Text style={[type.small, styles.center]}>You can clock in from 30 minutes before {formatTime(shift.startsAt)} until the shift ends.</Text>
      </FadeIn> : null}
      {shift.status === "in_progress" ? <FadeIn index={2} style={styles.actions}>
        <Button label="Add note" icon="create-outline" variant="secondary" onPress={() => push({ name: "note-editor", shiftId: shift.id })} />
        <Button label="Clock out" icon="log-out-outline" onPress={() => push({ name: "clock-out", shiftId: shift.id })} />
      </FadeIn> : null}
      {shift.status === "in_progress" || shift.status === "completed" ? <FadeIn index={3}>
        <Button label="Report an incident" icon="shield-checkmark" variant="danger" size="md" onPress={() => push({ name: "report-incident", shiftId: shift.id })} accessibilityHint="Opens the incident report form for this shift" />
        {shift.status === "completed" ? <Button label="Travel and expenses" icon="car-outline" variant="secondary" size="md" style={styles.travel} onPress={() => push({ name: "claims", shiftId: shift.id, title: shift.participantName })} accessibilityHint="See or add kilometres, travel time and expenses for this shift" /> : null}
      </FadeIn> : null}
      {shift.status === "cancelled" ? <Banner tone="warning" title="This shift was cancelled" message="Contact your coordinator if you think this is a mistake." /> : null}

      {hasNotes ? <View style={styles.notes}>
        <View style={styles.notesHeader}>
          <Text style={type.heading}>Shift notes</Text>
          {notesOpen && shift.status === "completed" ? <Button label="Add note" icon="add" size="sm" variant="secondary" onPress={() => push({ name: "note-editor", shiftId: shift.id })} /> : null}
        </View>
        {returned ? <Banner tone="danger" title={`${returned} note${returned > 1 ? "s" : ""} returned`} message="Your supervisor asked for changes. Open the note to edit and resubmit." /> : null}
        {shift.status === "completed" && !notesOpen ? <Text style={type.small}>Notes can be added up to 7 days after a shift. Talk to your supervisor if something is missing.</Text> : null}
        {notesError ? <Banner tone="danger" message={notesError} /> : null}
        {notes === null ? <><CardSkeleton lines={3} /><CardSkeleton lines={3} /></>
          : notes.length === 0 ? <Card style={styles.emptyNotes}><Icon name="document-text-outline" size={22} color={colors.subtle} /><Text style={[type.small, styles.fill]}>No notes yet. Record what happened as you go — voice notes are the fastest way.</Text></Card>
          : notes.map((note, index) => <FadeIn key={note.id} index={index}><NoteCard note={note} onPress={() => push({ name: "note", noteId: note.id, note })} /></FadeIn>)}
      </View> : null}
    </ScrollView>
  </View>;
}

const styles = StyleSheet.create({
  travel: { marginTop: space.sm },
  page: { flex: 1, backgroundColor: colors.background },
  content: { padding: space.xl, paddingTop: space.sm, gap: space.lg, paddingBottom: 48 },
  hero: { backgroundColor: colors.surface, borderRadius: radius.xl, padding: space.xl, gap: space.sm, borderWidth: 1, borderColor: colors.border },
  heroLive: { borderColor: colors.brand, borderWidth: 1.5, backgroundColor: "#fffaf6" },
  heroDate: { fontSize: 15, fontWeight: "700", color: colors.primaryText },
  timeRow: { flexDirection: "row", alignItems: "center", gap: space.md, marginTop: space.sm },
  timeBlock: { gap: 2 },
  timeLabel: { fontSize: 11, fontWeight: "700", color: colors.muted, textTransform: "uppercase", letterSpacing: 0.8 },
  timeValue: { fontSize: 20, fontWeight: "800", color: colors.ink },
  durationPill: { marginLeft: "auto", backgroundColor: colors.primarySoft, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 5 },
  durationText: { color: colors.primaryText, fontWeight: "800", fontSize: 13 },
  row: { flexDirection: "row", alignItems: "center", gap: space.md },
  rowIcon: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center" },
  rowLabel: { fontSize: 12, fontWeight: "700", color: colors.muted },
  rowValue: { fontSize: 15, color: colors.ink, lineHeight: 21 },
  fill: { flex: 1 },
  actions: { gap: space.md },
  center: { textAlign: "center" },
  notes: { gap: space.md },
  notesHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: space.sm },
  emptyNotes: { flexDirection: "row", alignItems: "center" },
});
