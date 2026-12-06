import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Alert, BackHandler, KeyboardAvoidingView, LayoutAnimation, Linking, Platform, ScrollView, Share, StyleSheet, Switch, Text, View, type ScrollViewInstance } from "react-native";
import {
  categoryLabel, errorMessage, incidentCategories, incidentSeverities, isApiError, reportableKinds, reportableLabel, severityLabel, workerApi,
  type Incident, type IncidentCategory, type IncidentOptions, type IncidentSeverity, type ReportableKind,
} from "../api";
import { useNavigation, useSession } from "../app-context";
import { Banner } from "../components/Banner";
import { Button } from "../components/Button";
import { Card } from "../components/Card";
import { Chip } from "../components/Chip";
import { FadeIn } from "../components/FadeIn";
import { Header } from "../components/Header";
import { Icon } from "../components/Icon";
import { Pressy } from "../components/Pressy";
import { CardSkeleton } from "../components/Skeleton";
import { TextField } from "../components/TextField";
import { formatDayShort, formatTime, formatTimeRange } from "../format";
import { colors, radius, space, type } from "../theme";

type When = "now" | "15" | "30" | "60" | "120" | "other";
const quickTimes: Array<[When, string]> = [["now", "Just now"], ["15", "15 min ago"], ["30", "30 min ago"], ["60", "1 hour ago"], ["120", "2 hours ago"], ["other", "Another time"]];
const severityTone: Record<IncidentSeverity, string> = { low: colors.success, medium: colors.warning, high: "#c2410c", critical: colors.danger };

/** "14:30", "2:30pm", "2.30 pm", "2 pm" → hours and minutes, or undefined. */
function parseTime(text: string) {
  const match = /^\s*(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm)?\s*$/i.exec(text);
  if (!match) return undefined;
  let hours = Number(match[1]); const minutes = Number(match[2] ?? 0); const half = match[3]?.toLowerCase();
  if (minutes > 59 || hours > 23 || (half && (hours < 1 || hours > 12))) return undefined;
  if (half === "pm" && hours < 12) hours += 12;
  if (half === "am" && hours === 12) hours = 0;
  return { hours, minutes };
}

function SectionTitle({ step, title, hint }: { step: number; title: string; hint?: string }) {
  return <View style={styles.sectionTitle}>
    <View style={styles.step}><Text style={styles.stepText}>{step}</Text></View>
    <View style={styles.fill}><Text style={type.heading}>{title}</Text>{hint ? <Text style={type.small}>{hint}</Text> : null}</View>
  </View>;
}

function ToggleRow({ label, value, onChange }: { label: string; value: boolean; onChange: (value: boolean) => void }) {
  return <View style={styles.toggleRow}>
    <Text style={[type.body, styles.fill]}>{label}</Text>
    <Switch value={value} onValueChange={onChange} trackColor={{ true: colors.brand, false: colors.borderStrong }} thumbColor={colors.white} ios_backgroundColor={colors.borderStrong} accessibilityLabel={label} />
  </View>;
}

/** A row that works like a radio button. */
function Choice({ selected, onPress, title, hint, dot }: { selected: boolean; onPress: () => void; title: string; hint?: string; dot?: string }) {
  return <Pressy accessibilityRole="radio" accessibilityState={{ selected }} accessibilityLabel={title} onPress={onPress} scaleTo={0.98} style={[styles.choice, selected && styles.choiceOn]}>
    <View style={[styles.radio, selected && styles.radioOn]}>{selected ? <View style={styles.radioDot} /> : null}</View>
    {dot ? <View style={[styles.severityDot, { backgroundColor: dot }]} /> : null}
    <View style={styles.fill}>
      <Text style={[styles.choiceTitle, selected && styles.choiceTitleOn]}>{title}</Text>
      {hint ? <Text style={type.small}>{hint}</Text> : null}
    </View>
  </Pressy>;
}

/**
 * Report an incident from the phone. Opened from a shift (prefilled with it) or from a note being written; when it is
 * filed the worker sees the incident number, which is handed back to the note through `onReported`.
 */
export function ReportIncidentScreen({ shiftId, onReported }: { shiftId?: string; onReported?: (number: string) => void }) {
  const { token, shifts } = useSession();
  const { pop } = useNavigation();
  const scrollRef = useRef<ScrollViewInstance>(null);

  const [options, setOptions] = useState<IncidentOptions | null>(null);
  const [optionsError, setOptionsError] = useState("");
  const [category, setCategory] = useState<IncidentCategory | undefined>();
  const [summary, setSummary] = useState("");
  const [description, setDescription] = useState("");
  const [when, setWhen] = useState<When>("now");
  const [otherDay, setOtherDay] = useState<"today" | "yesterday">("today");
  const [otherTime, setOtherTime] = useState("");
  const [chosenShift, setChosenShift] = useState<string | undefined>(shiftId);
  const [participantId, setParticipantId] = useState<string | undefined>();
  const [location, setLocation] = useState(() => shifts.find((item) => item.id === shiftId)?.location ?? "");
  const [others, setOthers] = useState("");
  const [severity, setSeverity] = useState<IncidentSeverity | undefined>();
  const [injury, setInjury] = useState(false);
  const [medical, setMedical] = useState(false);
  const [police, setPolice] = useState(false);
  const [policeReference, setPoliceReference] = useState("");
  const [family, setFamily] = useState(false);
  const [actions, setActions] = useState("");
  const [reportable, setReportable] = useState<ReportableKind | "none" | undefined>();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [problems, setProblems] = useState<string[]>([]);
  const [filed, setFiled] = useState<Incident | null>(null);

  const loadOptions = useCallback(async () => {
    setOptionsError("");
    try { setOptions(await workerApi.incidentOptions(token)); }
    catch (cause) { setOptionsError(errorMessage(cause, "Couldn't load your shifts.")); }
  }, [token]);
  useEffect(() => { void loadOptions(); }, [loadOptions]);

  const shiftChoices = useMemo(() => (options?.shifts ?? []).slice(0, 8), [options]);
  const selectedShift = options?.shifts.find((item) => item.id === chosenShift) ?? (chosenShift ? shifts.find((item) => item.id === chosenShift) : undefined);

  const dirty = !filed && Boolean(category || summary || description || actions || severity || others);
  const leave = useCallback(() => {
    if (filed) { onReported?.(filed.number); pop(); return; }
    if (!dirty || submitting) { pop(); return; }
    Alert.alert("Leave without reporting?", "What you have written will be lost.", [{ text: "Keep going", style: "cancel" }, { text: "Leave", style: "destructive", onPress: pop }]);
  }, [dirty, filed, onReported, pop, submitting]);
  useEffect(() => {
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => { leave(); return true; });
    return () => subscription.remove();
  }, [leave]);

  /** The moment it happened, or a reason it can't be worked out. */
  function occurredAt(): Date | string {
    if (when !== "other") return new Date(Date.now() - (when === "now" ? 0 : Number(when)) * 60_000);
    const parsed = parseTime(otherTime);
    if (!parsed) return "Type the time it happened, like 2:30 pm.";
    const date = new Date();
    if (otherDay === "yesterday") date.setDate(date.getDate() - 1);
    date.setHours(parsed.hours, parsed.minutes, 0, 0);
    if (date.getTime() > Date.now() + 5 * 60_000) return "That time hasn't happened yet. Check the time, or pick Yesterday.";
    return date;
  }

  function check(): string[] {
    const list: string[] = [];
    if (!category) list.push("Choose what kind of incident it was.");
    if (summary.trim().length < 5) list.push("Give it a short title (at least 5 characters).");
    if (description.trim().length < 20) list.push("Describe what happened (at least 20 characters).");
    if (typeof occurredAt() === "string") list.push(occurredAt() as string);
    if (!severity) list.push("Choose how serious it is.");
    if (actions.trim().length < 5) list.push("Say what you did straight away.");
    if (!reportable) list.push("Answer whether it could be one of the serious incidents listed, or choose “None of these”.");
    return list;
  }

  async function submit() {
    const list = check();
    setProblems(list); setError("");
    if (list.length) { scrollRef.current?.scrollToEnd({ animated: true }); return; }
    setSubmitting(true);
    try {
      const at = occurredAt() as Date;
      const incident = await workerApi.reportIncident(token, {
        category: category!, severity: severity!, occurredAt: at.toISOString(), location: location.trim() || undefined,
        ...(chosenShift ? { shiftId: chosenShift } : participantId ? { participantId } : {}),
        summary: summary.trim(), description: description.trim(), immediateActions: actions.trim(), othersInvolved: others.trim() || undefined,
        injury, medicalAttention: medical, policeNotified: police, familyNotified: family, ...(police && policeReference.trim() ? { policeReference: policeReference.trim() } : {}),
        ...(reportable && reportable !== "none" ? { reportableKind: reportable } : {}),
      });
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
      setFiled(incident);
      scrollRef.current?.scrollTo({ y: 0, animated: false });
    } catch (cause) {
      const fields = isApiError(cause) && cause.fields ? Object.values(cause.fields).flat() : [];
      setError(fields.length ? fields.join(" ") : errorMessage(cause, "Couldn't send the report."));
      scrollRef.current?.scrollToEnd({ animated: true });
    } finally { setSubmitting(false); }
  }

  if (filed) {
    const done = () => { onReported?.(filed.number); pop(); };
    return <View style={styles.page}>
      <Header title="Incident reported" onBack={done} />
      <ScrollView contentContainerStyle={styles.content}>
        <FadeIn style={styles.doneHero}>
          <View style={styles.doneIcon}><Icon name="shield-checkmark" size={34} color={colors.success} /></View>
          <Text style={type.small}>Your incident number</Text>
          <Text style={styles.number} selectable accessibilityLabel={`Incident number ${filed.number.split("").join(" ")}`}>{filed.number}</Text>
          <Text style={[type.body, styles.center]}>Your report has been sent to the people who review incidents. Quote this number in your shift note and when you talk to your supervisor.</Text>
        </FadeIn>
        <FadeIn index={1}>
          <Button label="Share or copy the number" icon="share-outline" variant="secondary" onPress={() => { void Share.share({ message: filed.number }).catch(() => undefined); }} />
        </FadeIn>
        {filed.reportableKind ? <FadeIn index={2}>
          <Banner tone="warning" title="Call your supervisor now" message="You said this could be a serious incident. The NDIS Commission may need to be told within 24 hours, so make sure your supervisor knows straight away." />
        </FadeIn> : null}
        <FadeIn index={3}>
          <Button label={onReported ? "Done, add it to my note" : "Done"} icon="checkmark" onPress={done} />
        </FadeIn>
      </ScrollView>
    </View>;
  }

  const timeProblem = when === "other" && otherTime.trim() ? (typeof occurredAt() === "string" ? occurredAt() as string : undefined) : undefined;

  return <View style={styles.page}>
    <Header title="Report an incident" onBack={leave} />
    <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView ref={scrollRef} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <FadeIn>
          <Banner tone="danger" icon="call" title="If anyone is in danger, call 000 first" message="Make everyone safe, then tell your supervisor. Fill this in as soon as you can, while it is fresh.">
            <View style={styles.inline}><Button label="Call 000" icon="call" size="sm" variant="danger" onPress={() => { void Linking.openURL("tel:000").catch(() => undefined); }} /></View>
          </Banner>
        </FadeIn>

        <FadeIn index={1}>
          <Card>
            <SectionTitle step={1} title="What happened" />
            <Text style={type.label}>What kind of incident?</Text>
            <View style={styles.wrap}>{incidentCategories.map((item) => <Chip key={item} label={categoryLabel[item]} selected={category === item} onPress={() => setCategory(item)} />)}</View>
            <TextField label="Short title" value={summary} onChangeText={setSummary} maxLength={160} placeholder="e.g. Slipped on the bathroom floor" />
            <TextField label="Describe what happened" value={description} onChangeText={setDescription} multiline maxLength={5000} min={20} showCount
              placeholder="What you saw and heard, in order. Stick to the facts: who, what, where, and what led up to it." />
            <Text style={type.label}>When did it happen?</Text>
            <View style={styles.wrap}>{quickTimes.map(([value, label]) => <Chip key={value} label={label} selected={when === value} onPress={() => { LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut); setWhen(value); }} />)}</View>
            {when === "other" ? <View style={styles.otherTime}>
              <View style={styles.wrap}>
                <Chip label="Today" selected={otherDay === "today"} onPress={() => setOtherDay("today")} />
                <Chip label="Yesterday" selected={otherDay === "yesterday"} onPress={() => setOtherDay("yesterday")} />
              </View>
              <TextField label="Time" value={otherTime} onChangeText={setOtherTime} placeholder="e.g. 2:30 pm" autoCapitalize="none" keyboardType={Platform.OS === "ios" ? "numbers-and-punctuation" : "default"} hint={timeProblem} />
            </View> : null}
          </Card>
        </FadeIn>

        <FadeIn index={2}>
          <Card>
            <SectionTitle step={2} title="Who and where" hint="Pick the shift it happened on. The participant comes from the shift." />
            {options === null && !optionsError ? <CardSkeleton lines={2} /> : null}
            {optionsError ? <Banner tone="danger" message={optionsError}><View style={styles.inline}><Button label="Try again" size="sm" variant="ghost" icon="refresh" onPress={loadOptions} /></View></Banner> : null}
            {options ? <View style={styles.list}>
              {shiftChoices.map((item) => <Choice key={item.id} selected={chosenShift === item.id} onPress={() => { setChosenShift(item.id); setParticipantId(undefined); const local = shifts.find((entry) => entry.id === item.id); if (local?.location && !location.trim()) setLocation(local.location); }}
                title={item.participantName} hint={`${formatDayShort(item.startsAt)} · ${formatTimeRange(item.startsAt, item.endsAt)}`} />)}
              {chosenShift && !shiftChoices.some((item) => item.id === chosenShift) && selectedShift ? <Choice selected onPress={() => undefined} title={selectedShift.participantName} hint={`${formatDayShort(selectedShift.startsAt)} · ${formatTime(selectedShift.startsAt)}`} /> : null}
              <Choice selected={!chosenShift} onPress={() => setChosenShift(undefined)} title="Not during one of these shifts" hint="Choose who it involved below, if anyone." />
              {!chosenShift && options.participants.length ? <View style={styles.wrap}>
                {options.participants.map((person) => <Chip key={person.id} label={person.name} selected={participantId === person.id} onPress={() => setParticipantId(participantId === person.id ? undefined : person.id)} />)}
              </View> : null}
            </View> : null}
            <TextField label="Where did it happen? (optional)" value={location} onChangeText={setLocation} maxLength={200} placeholder="e.g. Kitchen at home, Westfield car park" />
            <TextField label="Anyone else involved or who saw it? (optional)" value={others} onChangeText={setOthers} maxLength={1000} multiline style={styles.short} placeholder="Names and how they were involved" />
          </Card>
        </FadeIn>

        <FadeIn index={3}>
          <Card>
            <SectionTitle step={3} title="How serious is it?" />
            <View style={styles.list}>{incidentSeverities.map((item) => <Choice key={item} selected={severity === item} onPress={() => setSeverity(item)} title={severityLabel[item].label} hint={severityLabel[item].hint} dot={severityTone[item]} />)}</View>
            <View style={styles.toggles}>
              <ToggleRow label="Someone was hurt" value={injury} onChange={setInjury} />
              <ToggleRow label="Medical help was needed" value={medical} onChange={setMedical} />
              <ToggleRow label="Police were called or told" value={police} onChange={setPolice} />
              {police ? <TextField label="Police event or reference number" value={policeReference} onChangeText={(value) => setPoliceReference(value.toUpperCase())} maxLength={60} autoCapitalize="characters" placeholder="e.g. E 123 456 789" hint="Don't have it yet? Leave it empty: a reviewer can add it later." /> : null}
              <ToggleRow label="Family or guardian was told" value={family} onChange={setFamily} />
            </View>
          </Card>
        </FadeIn>

        <FadeIn index={4}>
          <Card>
            <SectionTitle step={4} title="What you did" />
            <TextField label="What did you do straight away?" value={actions} onChangeText={setActions} multiline maxLength={3000} style={styles.short}
              placeholder="e.g. Gave first aid, called my supervisor, stayed with them until the ambulance came" />
          </Card>
        </FadeIn>

        <FadeIn index={5}>
          <Card>
            <SectionTitle step={5} title="Could it be one of these?" hint="Some serious incidents must be reported to the NDIS Commission. If you're not sure, pick the closest one: your reviewer decides." />
            <View style={styles.list}>
              {reportableKinds.map((item) => <Choice key={item} selected={reportable === item} onPress={() => { LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut); setReportable(item); }} title={reportableLabel[item]} />)}
              <Choice selected={reportable === "none"} onPress={() => { LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut); setReportable("none"); }} title="None of these" />
            </View>
            {reportable && reportable !== "none" ? <Banner tone="warning" title="This may need to be reported within 24 hours" message="Tell your supervisor by phone as soon as you send this, so the NDIS Commission can be told in time." /> : null}
          </Card>
        </FadeIn>

        {problems.length ? <Banner tone="danger" title="A few things to finish">
          {problems.map((item) => <Text key={item} style={styles.problem}>• {item}</Text>)}
        </Banner> : null}
        {error ? <Banner tone="danger" title="Couldn't send the report" message={error} /> : null}

        <Button label={submitting ? "Sending…" : "Send the report"} icon="shield-checkmark" loading={submitting} onPress={submit} />
        <Text style={[type.small, styles.center]}>You'll get an incident number straight away.</Text>
      </ScrollView>
    </KeyboardAvoidingView>
  </View>;
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background }, fill: { flex: 1 },
  content: { padding: space.xl, paddingTop: space.sm, gap: space.lg, paddingBottom: 56 },
  sectionTitle: { flexDirection: "row", gap: space.md, alignItems: "flex-start" },
  step: { width: 28, height: 28, borderRadius: 14, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center", marginTop: 1 },
  stepText: { color: colors.primaryText, fontWeight: "800", fontSize: 14 },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  list: { gap: space.sm },
  otherTime: { gap: space.md },
  short: { minHeight: 90 },
  toggles: { gap: 2, marginTop: space.xs },
  toggleRow: { flexDirection: "row", alignItems: "center", gap: space.md, minHeight: 46 },
  choice: { flexDirection: "row", alignItems: "center", gap: space.md, padding: space.md, borderRadius: radius.md, borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.surface, minHeight: 52 },
  choiceOn: { borderColor: colors.brand, backgroundColor: colors.primarySoft },
  choiceTitle: { fontSize: 15, fontWeight: "600", color: colors.ink }, choiceTitleOn: { fontWeight: "800" },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: colors.borderStrong, alignItems: "center", justifyContent: "center" },
  radioOn: { borderColor: colors.primary },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.primary },
  severityDot: { width: 10, height: 10, borderRadius: 5 },
  inline: { flexDirection: "row", marginTop: 6 },
  problem: { color: colors.danger, fontSize: 13.5, lineHeight: 20 },
  center: { textAlign: "center" },
  doneHero: { alignItems: "center", gap: space.sm, backgroundColor: colors.surface, borderRadius: radius.xl, padding: space.xl, borderWidth: 1, borderColor: colors.border },
  doneIcon: { width: 64, height: 64, borderRadius: 32, backgroundColor: colors.successSoft, alignItems: "center", justifyContent: "center", marginBottom: space.xs },
  number: { fontSize: 34, fontWeight: "900", letterSpacing: 0.5, color: colors.ink, fontVariant: ["tabular-nums"] },
});
