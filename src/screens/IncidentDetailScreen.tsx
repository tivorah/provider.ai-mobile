import { useCallback, useEffect, useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, RefreshControl, ScrollView, StyleSheet, Text, View, type ScrollViewInstance } from "react-native";
import { categoryLabel, errorMessage, incidentStatusLabel, reportableLabel, severityLabel, teamApi, workerApi, type Incident, type IncidentStatus } from "../api";
import { Chip } from "../components/Chip";
import { useWork } from "../work";
import { commissionClock } from "./IncidentsReviewScreen";
import { useNavigation, useSession } from "../app-context";
import { Banner } from "../components/Banner";
import { Button } from "../components/Button";
import { Card } from "../components/Card";
import { EmptyState } from "../components/EmptyState";
import { FadeIn } from "../components/FadeIn";
import { Header } from "../components/Header";
import { Icon, type IconName } from "../components/Icon";
import { ListSkeleton } from "../components/Skeleton";
import { TextField } from "../components/TextField";
import { formatDay, formatDayShort, formatRelative, formatTime } from "../format";
import { colors, radius, space, type } from "../theme";
import { IncidentStatusText, incidentStatusColour } from "./MyIncidentsScreen";

const steps: IncidentStatus[] = ["submitted", "reviewing", "actions", "closed"];
const stepHint: Record<IncidentStatus, string> = {
  submitted: "Your report has been sent. Someone who reviews incidents will look at it soon.",
  reviewing: "A reviewer is looking into what happened. They may contact you.",
  actions: "Changes have been agreed to stop it happening again and are under way.",
  closed: "The review is finished and the report is closed.",
};
const updateIcon: Record<string, IconName> = { submitted: "paper-plane", comment: "chatbubble-ellipses", status: "flag", reportable: "alert-circle", commission: "business", review: "search", note_linked: "document-text" };

function Fact({ label, value, half }: { label: string; value: string; half?: boolean }) {
  return <View style={[styles.fact, half && styles.fill]}><Text style={styles.factLabel}>{label}</Text><Text style={type.body} selectable>{value}</Text></View>;
}

/** One of the worker's own reports: what they said, where it is up to, the timeline, and a box to add more. */
export function IncidentDetailScreen({ incidentId }: { incidentId: string }) {
  const { token, principal } = useSession();
  const { pop } = useNavigation();
  const work = useWork();
  const reviewer = work.can.managesIncidents;
  const [moving, setMoving] = useState(false);
  const [moveError, setMoveError] = useState("");
  const scrollRef = useRef<ScrollViewInstance>(null);
  const [incident, setIncident] = useState<Incident | null>(null);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [addition, setAddition] = useState("");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState("");
  const [sent, setSent] = useState(false);

  const load = useCallback(async () => {
    try { setIncident(await workerApi.incident(token, incidentId)); setError(""); }
    catch (cause) { setError(errorMessage(cause, "Couldn't load this report.")); }
  }, [incidentId, token]);
  useEffect(() => { void load(); }, [load]);

  async function add() {
    const body = addition.trim();
    if (body.length < 2) { setSendError("Write a little more first."); return; }
    setSending(true); setSendError(""); setSent(false);
    try {
      setIncident(await workerApi.addIncidentUpdate(token, incidentId, body));
      setAddition(""); setSent(true);
    } catch (cause) { setSendError(errorMessage(cause, "Couldn't add that. Please try again.")); }
    finally { setSending(false); }
  }

  /** Move the report along. It changes on screen straight away and goes back if the server says no. */
  async function move(status: IncidentStatus) {
    if (!incident || incident.status === status || moving) return;
    const before = incident;
    setIncident({ ...incident, status }); setMoving(true); setMoveError("");
    try { setIncident(await teamApi.setIncidentStatus(token, incidentId, status)); void work.refresh(); }
    catch (cause) { setIncident(before); setMoveError(errorMessage(cause, "Couldn't change where it's up to.")); }
    finally { setMoving(false); }
  }

  if (!incident) {
    return <View style={styles.page}>
      <Header title="Incident report" onBack={pop} />
      <View style={styles.content}>{error ? <EmptyState icon="alert-circle-outline" title="Couldn't load this report" message={error}><Button label="Try again" size="md" variant="secondary" icon="refresh" onPress={load} /></EmptyState> : <ListSkeleton count={3} lines={3} />}</View>
    </View>;
  }

  const current = steps.indexOf(incident.status);
  const what = [
    incident.injury && "Someone was hurt", incident.medicalAttention && "Medical help was needed",
    incident.policeNotified && (incident.policeReference ? `Police were told (ref ${incident.policeReference})` : "Police were called or told"), incident.familyNotified && "Family or guardian was told",
  ].filter(Boolean) as string[];

  return <View style={styles.page}>
    <Header title={incident.number} onBack={pop} />
    <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView ref={scrollRef} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} tintColor={colors.brand} colors={[colors.brand]} />}>
        <FadeIn style={styles.top}>
          <IncidentStatusText status={incident.status} />
          <Text style={type.title}>{incident.summary}</Text>
          <Text style={styles.when}>{formatDay(incident.occurredAt)}, {formatTime(incident.occurredAt)}</Text>
        </FadeIn>

        {error ? <Banner tone="danger" message={error} /> : null}

        <FadeIn index={1}>
          <Card>
            <Text style={type.label}>Where it is up to</Text>
            <View style={styles.steps}>
              {steps.map((step, index) => {
                const reached = index <= current;
                const colour = reached ? incidentStatusColour[incident.status] : colors.borderStrong;
                return <View key={step} style={styles.stepRow}>
                  <View style={[styles.stepDot, { borderColor: colour, backgroundColor: reached ? colour : colors.surface }]}>{reached ? <Icon name="checkmark" size={12} color={colors.white} /> : null}</View>
                  <Text style={[styles.stepLabel, reached ? { color: colors.ink } : null, index === current ? { color: colour } : null]}>{incidentStatusLabel[step]}</Text>
                </View>;
              })}
            </View>
            <Text style={type.small}>{stepHint[incident.status]}</Text>
            {reviewer ? <View style={styles.move}>
              <Text style={styles.factLabel}>Move it to</Text>
              <View style={styles.chips}>{steps.map((step) => <Chip key={step} label={incidentStatusLabel[step]} selected={incident.status === step} onPress={() => void move(step)} />)}</View>
              {moveError ? <Banner tone="danger" message={moveError} /> : null}
              <Text style={type.small}>Investigation notes, actions and Commission details are filled in on the web.</Text>
            </View> : null}
          </Card>
        </FadeIn>

        {work.can.seesAllIncidents && incident.commissionDueAt && incident.status !== "closed" ? <FadeIn index={2}>
          <Banner tone={commissionClock(incident.commissionDueAt).late ? "danger" : "warning"} icon="time-outline" title={`NDIS Commission: ${commissionClock(incident.commissionDueAt).text}`}
            message={`If this is a reportable incident, tell the Commission by ${formatDayShort(incident.commissionDueAt)}, ${formatTime(incident.commissionDueAt)}. Record it on the web once done.`} />
        </FadeIn> : null}

        {incident.reportableKind && incident.status !== "closed" ? <FadeIn index={2}>
          <Banner tone="warning" title="Possibly a serious incident" message={`You said it could be: ${reportableLabel[incident.reportableKind].toLowerCase()}. Your reviewer decides whether the NDIS Commission must be told. If you haven't already, call your supervisor.`} />
        </FadeIn> : null}

        <FadeIn index={3}>
          <Card>
            <Text style={type.label}>{incident.reporterName && principal && incident.reporterName !== `${principal.firstName} ${principal.lastName}` ? `What ${incident.reporterName} reported` : "What you reported"}</Text>
            <View style={styles.facts}>
              <Fact half label="Kind of incident" value={categoryLabel[incident.category]} />
              <Fact half label="How serious" value={severityLabel[incident.severity].label} />
            </View>
            {incident.participantName ? <Fact label="Who it involved" value={incident.participantName} /> : null}
            {incident.location ? <Fact label="Where" value={incident.location} /> : null}
            <Fact label="What happened" value={incident.description} />
            <Fact label="What you did straight away" value={incident.immediateActions} />
            {incident.othersInvolved ? <Fact label="Others involved" value={incident.othersInvolved} /> : null}
            {what.length ? <View style={styles.tags}>{what.map((item) => <Text key={item} style={styles.tag}>{item}</Text>)}</View> : null}
          </Card>
        </FadeIn>

        <FadeIn index={4}>
          <Card>
            <Text style={type.label}>Timeline</Text>
            {incident.updates.length === 0 ? <Text style={type.small}>Nothing yet.</Text> : incident.updates.map((update, index) => <View key={update.id} style={styles.update}>
              <View style={styles.rail}>
                <View style={styles.updateIcon}><Icon name={updateIcon[update.kind] ?? "ellipse"} size={14} color={colors.primaryText} /></View>
                {index < incident.updates.length - 1 ? <View style={styles.line} /> : null}
              </View>
              <View style={[styles.fill, styles.updateBody]}>
                <Text style={type.body}>{update.body}</Text>
                <Text style={type.small}>{update.authorName} · {formatDayShort(update.createdAt)}, {formatTime(update.createdAt)} ({formatRelative(update.createdAt)})</Text>
              </View>
            </View>)}
          </Card>
        </FadeIn>

        <FadeIn index={5}>
          <Card>
            <TextField label="Add something you remember" value={addition} onChangeText={(value) => { setAddition(value); setSent(false); setSendError(""); }} multiline maxLength={3000} style={styles.short}
              placeholder="Anything you left out, or that happened afterwards. It's added to the timeline for your reviewer." />
            {sendError ? <Banner tone="danger" message={sendError} /> : null}
            {sent ? <Banner tone="success" message="Added to the report. Your reviewer can see it." /> : null}
            <Button label={sending ? "Adding…" : "Add to the report"} icon="add-circle-outline" size="md" loading={sending} disabled={addition.trim().length < 2} onPress={add} />
          </Card>
        </FadeIn>
      </ScrollView>
    </KeyboardAvoidingView>
  </View>;
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background }, fill: { flex: 1 },
  content: { padding: space.xl, paddingTop: space.sm, gap: space.lg, paddingBottom: 56 },
  top: { gap: space.sm },
  when: { fontSize: 14, fontWeight: "700", color: colors.primaryText },
  steps: { gap: space.sm },
  stepRow: { flexDirection: "row", alignItems: "center", gap: space.md },
  stepDot: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, alignItems: "center", justifyContent: "center" },
  stepLabel: { fontSize: 15, fontWeight: "700", color: colors.subtle },
  facts: { flexDirection: "row", gap: space.lg },
  fact: { gap: 3 },
  factLabel: { fontSize: 12, fontWeight: "700", color: colors.muted },
  tags: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  tag: { fontSize: 12, fontWeight: "600", color: colors.warning, backgroundColor: colors.warningSoft, paddingHorizontal: 8, paddingVertical: 4, borderRadius: radius.pill, overflow: "hidden" },
  update: { flexDirection: "row", gap: space.md },
  rail: { alignItems: "center", width: 28 },
  updateIcon: { width: 28, height: 28, borderRadius: 14, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center" },
  line: { flex: 1, width: 2, backgroundColor: colors.border, marginVertical: 2 },
  updateBody: { gap: 2, paddingBottom: space.md },
  short: { minHeight: 90 },
  move: { gap: space.sm, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: space.md },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
});
