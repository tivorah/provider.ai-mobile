import { useCallback, useEffect, useState } from "react";
import { LayoutAnimation, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { errorMessage, noteAudioUrl, workerApi, type ShiftNote } from "../api";
import { useNavigation, useSession } from "../app-context";
import { AudioPlaybackBar } from "../components/AudioPlaybackBar";
import { Badge, NoteStatusBadge } from "../components/Badge";
import { Banner } from "../components/Banner";
import { Button } from "../components/Button";
import { Card } from "../components/Card";
import { EmptyState } from "../components/EmptyState";
import { FadeIn } from "../components/FadeIn";
import { Header } from "../components/Header";
import { Icon } from "../components/Icon";
import { Pressy } from "../components/Pressy";
import { ListSkeleton } from "../components/Skeleton";
import { wellbeingOptions } from "../components/WellbeingPicker";
import { formatDay, formatDayShort, formatRelative, formatTime, formatTimeRange } from "../format";
import { colors, space, type } from "../theme";

const sourceLabel = { manual: "Typed", ai_assisted: "AI assisted", voice: "Voice note" } as const;

export function NoteDetailScreen({ noteId, initial }: { noteId: string; initial?: ShiftNote }) {
  const { token, principal, notesVersion } = useSession();
  const { pop, push } = useNavigation();
  const [note, setNote] = useState<ShiftNote | undefined>(initial);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [showTranscript, setShowTranscript] = useState(false);

  const load = useCallback(async () => {
    try { setNote(await workerApi.note(token, noteId)); setError(""); }
    catch (cause) { setError(errorMessage(cause, "Couldn't load this note.")); }
  }, [noteId, token]);
  useEffect(() => { void load(); }, [load, notesVersion]);

  if (!note) {
    return <View style={styles.page}>
      <Header title="Shift note" onBack={pop} />
      <View style={styles.content}>{error ? <EmptyState icon="alert-circle-outline" title="Couldn't load this note" message={error}><Button label="Try again" size="md" variant="secondary" icon="refresh" onPress={load} /></EmptyState> : <ListSkeleton count={2} lines={4} />}</View>
    </View>;
  }

  const mine = note.authorUserId === principal.id;
  const editable = mine && note.status !== "approved";
  const mood = wellbeingOptions.find((option) => option.value === note.wellbeing);
  const edit = () => push({ name: "note-editor", shiftId: note.shiftId, note });

  return <View style={styles.page}>
    <Header title={note.kind === "completion" ? "Completion note" : "Shift note"} onBack={pop} />
    <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} tintColor={colors.brand} colors={[colors.brand]} />}>
      <FadeIn style={styles.top}>
        <NoteStatusBadge status={note.status} />
        <Text style={type.title}>{note.participantName}</Text>
        <Text style={styles.when}>{formatDay(note.shiftStartsAt)} · {formatTimeRange(note.shiftStartsAt, note.shiftEndsAt)}</Text>
      </FadeIn>

      {error ? <Banner tone="danger" message={error} /> : null}

      {note.status === "returned" ? <FadeIn index={1}>
        <Banner tone="danger" icon="chatbubble-ellipses" title={`Returned by ${note.reviewedByName ?? "your supervisor"}${note.reviewedAt ? ` · ${formatRelative(note.reviewedAt)}` : ""}`} message={note.reviewComment ?? "Please update this note and resubmit it."}>
          {editable ? <Button label="Edit & resubmit" icon="create-outline" size="md" onPress={edit} style={styles.bannerButton} /> : null}
        </Banner>
      </FadeIn> : null}
      {note.status === "approved" ? <FadeIn index={1}>
        <Banner tone="success" title={`Approved${note.reviewedByName ? ` by ${note.reviewedByName}` : ""}`} message={note.reviewComment || (note.reviewedAt ? `${formatDayShort(note.reviewedAt)} at ${formatTime(note.reviewedAt)}. Approved notes are final.` : "Approved notes are final.")} />
      </FadeIn> : null}
      {note.status === "submitted" ? <FadeIn index={1}><Banner tone="info" title="Waiting for review" message="Your supervisor will approve this note or ask for changes. You can still edit it until then." /></FadeIn> : null}

      {note.hasAudio ? <FadeIn index={2}>
        <AudioPlaybackBar source={{ uri: noteAudioUrl(note.id), headers: { authorization: `Bearer ${token}` } }} durationSeconds={note.audioDurationSeconds} label="Voice note" />
      </FadeIn> : null}

      <FadeIn index={3}>
        <Card>
          <Text style={type.label}>Note</Text>
          <Text style={[type.body, styles.body]} selectable>{note.body}</Text>
          {note.transcript ? <>
            <Pressy accessibilityRole="button" accessibilityState={{ expanded: showTranscript }} onPress={() => { LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut); setShowTranscript(!showTranscript); }} style={styles.transcriptToggle}>
              <Icon name={showTranscript ? "chevron-up" : "chevron-down"} size={16} color={colors.primaryText} />
              <Text style={styles.link}>{showTranscript ? "Hide" : "Show"} original transcript</Text>
            </Pressy>
            {showTranscript ? <Text style={[type.small, styles.transcript]} selectable>{note.transcript}</Text> : null}
          </> : null}
        </Card>
      </FadeIn>

      <FadeIn index={4}>
        <Card>
          <View style={styles.facts}>
            <View style={styles.fact}><Text style={styles.factLabel}>Wellbeing</Text><Text style={styles.factValue}>{mood ? `${mood.emoji} ${mood.label}` : "Not recorded"}</Text></View>
            <View style={styles.fact}><Text style={styles.factLabel}>Written</Text><Text style={styles.factValue}>{sourceLabel[note.source]}</Text></View>
          </View>
          {note.goals ? <View style={styles.goal}><Text style={styles.factLabel}>Progress towards goals</Text><Text style={type.body}>{note.goals}</Text></View> : null}
          {note.incidentOccurred ? <Badge tone="warning" icon="warning" label={note.incident ? `Incident ${note.incident.number}` : "Incident flagged"} /> : null}
          {note.incidentOccurred && !note.incident && editable ? <Banner tone="warning" title="No incident report number yet" message="Report the incident to get a number, then edit this note to add it.">
            <View style={styles.reportRow}>
              <Button label="Report it now" icon="shield-checkmark" size="sm" variant="secondary" onPress={() => push({ name: "report-incident", shiftId: note.shiftId })} />
            </View>
          </Banner> : null}
          <Text style={type.small}>{note.authorName ? `${note.authorName} · ` : ""}Created {formatRelative(note.createdAt)}{note.updatedAt !== note.createdAt ? ` · updated ${formatRelative(note.updatedAt)}` : ""}</Text>
        </Card>
      </FadeIn>

      {editable && note.status !== "returned" ? <Button label="Edit note" icon="create-outline" variant="secondary" onPress={edit} /> : null}
    </ScrollView>
  </View>;
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  content: { padding: space.xl, paddingTop: space.sm, gap: space.lg, paddingBottom: 48 },
  top: { gap: space.sm },
  when: { fontSize: 14, fontWeight: "700", color: colors.primaryText },
  bannerButton: { marginTop: space.sm, alignSelf: "flex-start" },
  body: { color: colors.ink },
  transcriptToggle: { flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start", paddingVertical: 4 },
  link: { color: colors.primaryText, fontWeight: "700", fontSize: 13 },
  transcript: { fontStyle: "italic" },
  facts: { flexDirection: "row", gap: space.lg },
  fact: { flex: 1, gap: 3 },
  factLabel: { fontSize: 12, fontWeight: "700", color: colors.muted },
  factValue: { fontSize: 15, fontWeight: "700", color: colors.ink },
  goal: { gap: 3 },
  reportRow: { flexDirection: "row", marginTop: space.sm },
});
