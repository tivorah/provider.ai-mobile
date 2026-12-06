import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, BackHandler, KeyboardAvoidingView, LayoutAnimation, Platform, ScrollView, StyleSheet, Switch, Text, View, type ScrollViewInstance } from "react-native";
import { errorMessage, fieldError, INCIDENT_NUMBER, isApiError, noteAudioUrl, workerApi, type NoteSource, type Recording, type ShiftIncident, type ShiftNote, type Wellbeing } from "../api";
import { useNavigation, useSession } from "../app-context";
import { Banner } from "../components/Banner";
import { Button } from "../components/Button";
import { Card } from "../components/Card";
import { Chip } from "../components/Chip";
import { FadeIn } from "../components/FadeIn";
import { Header } from "../components/Header";
import { Icon } from "../components/Icon";
import { TextField } from "../components/TextField";
import { VoiceRecorder } from "../components/VoiceRecorder";
import { WellbeingPicker } from "../components/WellbeingPicker";
import { formatDayShort, formatTimeRange } from "../format";
import { colors, radius, space, type } from "../theme";

const BODY_MIN = 10;
const BODY_MAX = 5000;
const GOALS_MAX = 1500;

export function NoteEditorScreen({ shiftId, note }: { shiftId: string; note?: ShiftNote }) {
  const { token, shifts, notesChanged } = useSession();
  const { pop, replace, push } = useNavigation();
  const shift = shifts.find((item) => item.id === shiftId);
  const editing = Boolean(note);

  const [body, setBody] = useState(note?.body ?? "");
  const [wellbeing, setWellbeing] = useState<Wellbeing | undefined>(note?.wellbeing);
  const [goals, setGoals] = useState(note?.goals ?? "");
  const [incident, setIncident] = useState(note?.incidentOccurred ?? false);
  const originalNumber = note?.incident?.number ?? "";
  const [incidentNumber, setIncidentNumber] = useState(originalNumber);
  const [numberError, setNumberError] = useState("");
  const [shiftIncidents, setShiftIncidents] = useState<ShiftIncident[]>([]);
  const [recording, setRecording] = useState<Recording | null>(null);
  const [recordingActive, setRecordingActive] = useState(false);
  const [transcript, setTranscript] = useState<string | undefined>();
  const [aiUsed, setAiUsed] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [drafting, setDrafting] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  /** Set once the note itself is saved, so a failed audio upload can be retried without duplicating the note. */
  const [saved, setSaved] = useState<ShiftNote | null>(null);
  const [audioFailed, setAudioFailed] = useState("");
  const scrollRef = useRef<ScrollViewInstance>(null);

  const dirty = !saved && (body !== (note?.body ?? "") || wellbeing !== note?.wellbeing || goals !== (note?.goals ?? "") || incident !== (note?.incidentOccurred ?? false) || incidentNumber.trim() !== originalNumber || recording !== null);
  const participantName = shift?.participantName ?? note?.participantName ?? "Participant";
  const startsAt = shift?.startsAt ?? note?.shiftStartsAt;
  const endsAt = shift?.endsAt ?? note?.shiftEndsAt;

  const leave = useCallback(() => {
    if (recordingActive) { Alert.alert("Still recording", "Stop the recording before leaving this screen."); return; }
    if (!dirty || submitting) { pop(); return; }
    Alert.alert("Discard this note?", "Your changes and any recording will be lost.", [{ text: "Keep editing", style: "cancel" }, { text: "Discard", style: "destructive", onPress: pop }]);
  }, [dirty, pop, recordingActive, submitting]);

  useEffect(() => {
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => { leave(); return true; });
    return () => subscription.remove();
  }, [leave]);

  // Reports already filed for this shift, so the worker can pick the number instead of typing it.
  const loadShiftIncidents = useCallback(async () => {
    try { setShiftIncidents(await workerApi.shiftIncidents(token, shiftId)); } catch { setShiftIncidents([]); }
  }, [shiftId, token]);
  useEffect(() => { if (incident) void loadShiftIncidents(); }, [incident, loadShiftIncidents]);
  const reportNow = () => push({ name: "report-incident", shiftId, onReported: (number) => { LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut); setIncidentNumber(number); setNumberError(""); void loadShiftIncidents(); } });

  const fail = (message: string) => { setError(message); scrollRef.current?.scrollToEnd({ animated: true }); };

  function applyText(text: string) {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setBody(text.slice(0, BODY_MAX));
  }

  async function transcribe() {
    if (!recording) return;
    setTranscribing(true); setError(""); setInfo("");
    try {
      const result = await workerApi.transcribe(token, shiftId, recording);
      const text = result.transcript.trim();
      if (!text) { setInfo("We couldn't hear any words in that recording. Type your note instead — the recording will still be attached."); return; }
      setTranscript(text);
      if (!body.trim()) applyText(text);
      else Alert.alert("Use the transcript?", "Your note already has text.", [
        { text: "Cancel", style: "cancel" },
        { text: "Add to the end", onPress: () => applyText(`${body.trimEnd()}\n\n${text}`) },
        { text: "Replace", style: "destructive", onPress: () => applyText(text) },
      ]);
    } catch (cause) {
      if (isApiError(cause, "AI_NOT_CONFIGURED") || isApiError(cause, "AI_TRANSCRIBE_FAILED")) {
        setInfo(isApiError(cause, "AI_NOT_CONFIGURED")
          ? "Transcription isn't enabled for your organisation. Please type your note — your recording will still be attached for your supervisor."
          : "Transcription didn't work this time. Please type your note — your recording will still be attached for your supervisor.");
      } else fail(errorMessage(cause, "Couldn't transcribe the recording."));
    } finally { setTranscribing(false); }
  }

  async function polish() {
    setDrafting(true); setError(""); setInfo("");
    try {
      const result = await workerApi.draftNote(token, shiftId, body.trim().slice(0, 2000));
      applyText(result.note);
      setAiUsed(true);
    } catch (cause) {
      if (isApiError(cause, "AI_NOT_CONFIGURED")) setInfo("AI writing help isn't enabled for your organisation. Your note is fine as you've written it.");
      else fail(errorMessage(cause, "Couldn't draft the note."));
    } finally { setDrafting(false); }
  }

  function finish(result: ShiftNote) {
    notesChanged();
    // Edits are opened from the note itself, which reloads on notesChanged; new notes open their detail.
    if (editing) pop();
    else replace({ name: "note", noteId: result.id, note: result });
  }

  async function uploadAudio(target: ShiftNote) {
    if (!recording) return finish(target);
    try {
      const withAudio = await workerApi.attachAudio(token, target.id, recording);
      finish(withAudio);
    } catch (cause) {
      setAudioFailed(errorMessage(cause, "The recording didn't upload."));
      scrollRef.current?.scrollToEnd({ animated: true });
    }
  }

  async function submit() {
    const number = incident ? incidentNumber.trim().toUpperCase() : "";
    if (number && !INCIDENT_NUMBER.test(number)) { setNumberError("Incident numbers look like INC-2026-0001."); scrollRef.current?.scrollToEnd({ animated: true }); return; }
    // On an edit, only send the number when it changed: a new one links the note, null takes the link off.
    const numberChange: { incidentNumber?: string | null } = note && number !== originalNumber ? { incidentNumber: number || null } : {};
    setSubmitting(true); setError(""); setAudioFailed(""); setNumberError("");
    try {
      if (saved) { await uploadAudio(saved); return; }
      const source: NoteSource | undefined = recording ? "voice" : aiUsed ? "ai_assisted" : editing ? undefined : "manual";
      const trimmedGoals = goals.trim();
      const result = note
        ? await workerApi.reviseNote(token, note.id, { body: body.trim(), wellbeing: wellbeing ?? null, goals: trimmedGoals || null, incidentOccurred: incident, ...numberChange, ...(source ? { source } : {}), ...(transcript ? { transcript } : {}) })
        : await workerApi.createNote(token, shiftId, { body: body.trim(), incidentOccurred: incident, ...(number ? { incidentNumber: number } : {}), source: source ?? "manual", ...(wellbeing ? { wellbeing } : {}), ...(trimmedGoals ? { goals: trimmedGoals } : {}), ...(transcript ? { transcript } : {}) });
      setSaved(result);
      await uploadAudio(result);
    } catch (cause) {
      if (isApiError(cause, "INCIDENT_NOT_FOUND")) { setNumberError(`${cause.message}. ${fieldError(cause, "incidentNumber") ?? "Check the number, or report the incident to get one."}`); scrollRef.current?.scrollToEnd({ animated: true }); }
      else fail(fieldError(cause, "incidentNumber") ?? errorMessage(cause, "Couldn't save the note."));
    } finally { setSubmitting(false); }
  }

  const length = body.trim().length;
  const busy = submitting || transcribing || drafting;
  const canSubmit = length >= BODY_MIN && !busy && !recordingActive;
  const canPolish = (shift?.status === "in_progress" || shift?.status === "completed") && length >= 20 && !busy && !recordingActive && !saved;
  const submitLabel = saved ? "Retry upload" : editing ? (note?.status === "returned" ? "Resubmit note" : "Save changes") : "Submit note";

  return <View style={styles.page}>
    <Header title={editing ? "Edit note" : "New note"} onBack={leave} />
    <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView ref={scrollRef} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <FadeIn style={styles.context}>
          <View style={styles.contextIcon}><Icon name="person" size={18} color={colors.primaryText} /></View>
          <View style={styles.fill}>
            <Text style={type.heading} numberOfLines={1}>{participantName}</Text>
            {startsAt && endsAt ? <Text style={type.small}>{formatDayShort(startsAt)} · {formatTimeRange(startsAt, endsAt)}</Text> : null}
          </View>
        </FadeIn>

        {note?.status === "returned" ? <FadeIn index={1}>
          <Banner tone="danger" title={`${note.reviewedByName ?? "Your supervisor"} asked for changes`} icon="chatbubble-ellipses" message={note.reviewComment ?? "Update the note and resubmit it."} />
        </FadeIn> : null}

        <FadeIn index={1}>
          <VoiceRecorder
            recording={recording}
            onChange={(value) => { LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut); setRecording(value); setTranscript(undefined); setInfo(""); }}
            existing={note?.hasAudio ? { source: { uri: noteAudioUrl(note.id), headers: { authorization: `Bearer ${token}` } }, durationSeconds: note.audioDurationSeconds } : undefined}
            onTranscribe={transcribe}
            transcribing={transcribing}
            disabled={submitting || Boolean(saved)}
            onRecordingChange={setRecordingActive}
          />
        </FadeIn>
        {info ? <Banner tone="info" message={info} /> : null}

        <FadeIn index={2}>
          <Card>
            <TextField label="What happened?" value={body} onChangeText={setBody} multiline maxLength={BODY_MAX} min={BODY_MIN} showCount editable={!saved}
              placeholder="Support provided, how the participant was, anything your supervisor should know…" />
            {canPolish ? <Button label={drafting ? "Polishing…" : "Tidy up with AI"} icon="sparkles" variant="ghost" size="sm" loading={drafting} onPress={polish} style={styles.alignStart} /> : null}
            {aiUsed ? <Banner tone="warning" title="AI-assisted — check it carefully" message="Make sure every detail is accurate before you submit." /> : null}
          </Card>
        </FadeIn>

        <FadeIn index={3}>
          <Card>
            <WellbeingPicker value={wellbeing} onChange={setWellbeing} />
          </Card>
        </FadeIn>

        <FadeIn index={4}>
          <Card>
            <TextField label="Progress towards goals (optional)" value={goals} onChangeText={setGoals} multiline maxLength={GOALS_MAX} editable={!saved}
              placeholder="e.g. Made a shopping list independently" style={styles.goals} />
          </Card>
        </FadeIn>

        <FadeIn index={5}>
          <Card style={incident ? styles.incidentOn : undefined}>
            <View style={styles.switchRow}>
              <View style={[styles.contextIcon, incident && styles.incidentIcon]}><Icon name="warning" size={18} color={incident ? colors.warning : colors.muted} /></View>
              <View style={styles.fill}>
                <Text style={type.heading}>An incident occurred</Text>
                <Text style={type.small}>Injury, behaviour of concern, hazard or near miss.</Text>
              </View>
              <Switch value={incident} onValueChange={(value) => { LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut); setIncident(value); }} disabled={Boolean(saved)}
                trackColor={{ true: colors.brand, false: colors.borderStrong }} thumbColor={colors.white} ios_backgroundColor={colors.borderStrong} accessibilityLabel="An incident occurred" />
            </View>
            {incident ? <>
              <Banner tone="warning" title="Also tell your supervisor now" message="This note flags the incident, but it isn't the incident report. Report it below to get an incident number, and call or message your supervisor. If anyone is in danger, call 000." />
              <Text style={type.label}>Incident report number</Text>
              {shiftIncidents.length ? <>
                <Text style={type.small}>Reports already made for this shift. Tap one to use its number.</Text>
                <View style={styles.chips}>{shiftIncidents.map((item) => <Chip key={item.id} label={item.number} selected={incidentNumber.trim().toUpperCase() === item.number}
                  onPress={() => { setIncidentNumber(incidentNumber.trim().toUpperCase() === item.number ? "" : item.number); setNumberError(""); }} />)}</View>
              </> : null}
              <TextField label="Type the number, if you have one" value={incidentNumber} onChangeText={(value) => { setIncidentNumber(value.toUpperCase()); setNumberError(""); }} editable={!saved}
                placeholder="INC-2026-0001" autoCapitalize="characters" autoCorrect={false} maxLength={20} hint={numberError || undefined} />
              {numberError ? <Banner tone="danger" message={numberError} /> : null}
              {!incidentNumber.trim() ? <Button label="Report it now" icon="shield-checkmark" variant="secondary" size="md" onPress={reportNow} disabled={Boolean(saved)} accessibilityHint="Opens the incident report form for this shift" /> : null}
              {!incidentNumber.trim() ? <Text style={type.small}>No number yet? You can still submit the note and add the number later, but please report it as soon as you can.</Text> : null}
            </> : null}
          </Card>
        </FadeIn>

        {error ? <Banner tone="danger" title="Couldn't save" message={error} /> : null}
        {audioFailed ? <Banner tone="warning" title="Note saved — recording not uploaded" message={`${audioFailed} Retry the upload, or finish without the recording.`}>
          <View style={styles.inline}>
            <Button label="Finish without recording" size="sm" variant="ghost" onPress={() => saved && finish(saved)} />
          </View>
        </Banner> : null}

        <Button label={submitting ? "Saving…" : submitLabel} icon={saved ? "cloud-upload-outline" : "paper-plane"} loading={submitting} disabled={!canSubmit} onPress={submit} />
        {recordingActive ? <Text style={[type.small, styles.center]}>Stop the recording to submit.</Text>
          : length < BODY_MIN && !saved ? <Text style={[type.small, styles.center]}>Write at least {BODY_MIN} characters{recording ? " or transcribe your recording" : ""}.</Text> : null}
      </ScrollView>
    </KeyboardAvoidingView>
  </View>;
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background }, fill: { flex: 1 },
  content: { padding: space.xl, paddingTop: space.sm, gap: space.lg, paddingBottom: 56 },
  context: { flexDirection: "row", alignItems: "center", gap: space.md },
  contextIcon: { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center" },
  alignStart: { alignSelf: "flex-start" },
  goals: { minHeight: 90 },
  switchRow: { flexDirection: "row", alignItems: "center", gap: space.md },
  incidentOn: { borderColor: "#f1cf8a", backgroundColor: "#fffcf4" },
  incidentIcon: { backgroundColor: colors.warningSoft },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  inline: { flexDirection: "row", marginTop: 4, borderRadius: radius.sm },
  center: { textAlign: "center" },
});
