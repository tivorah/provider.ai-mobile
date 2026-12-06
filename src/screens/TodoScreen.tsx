import { useCallback, useEffect, useMemo, useState } from "react";
import { Alert, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { claimText, errorMessage, teamApi, type ClaimRow, type ShiftNote, type TimesheetRow } from "../api";
import { useNavigation, useSession } from "../app-context";
import { Badge } from "../components/Badge";
import { Banner } from "../components/Banner";
import { Button } from "../components/Button";
import { Card } from "../components/Card";
import { Chip } from "../components/Chip";
import { EmptyState } from "../components/EmptyState";
import { FadeIn } from "../components/FadeIn";
import { Header, TabTitle } from "../components/Header";
import { Icon } from "../components/Icon";
import { Pressy } from "../components/Pressy";
import { ListSkeleton } from "../components/Skeleton";
import { formatDate, formatDayShort, formatHours, formatRelative, formatTimeRange } from "../format";
import { colors, radius, space, type } from "../theme";
import { timesheetWindow, useWork } from "../work";

type Kind = "notes" | "timesheets" | "claims";
const wellbeingWord: Record<string, string> = { great: "Great", good: "Good", okay: "Okay", low: "Low", distressed: "Distressed" };

/**
 * Approvals and reviews in one place: shift notes to review, timesheets to approve and travel or expense claims to decide.
 * Each list only appears for a role the server lets do it. Approving is instant on screen, and undone if the server says no.
 */
export function TodoScreen({ pushed }: { pushed?: boolean }) {
  const { token } = useSession();
  const { pop, push } = useNavigation();
  const work = useWork();
  const { can, waiting } = work;
  const kinds = useMemo<Kind[]>(() => [...(can.reviewsNotes ? ["notes" as const] : []), ...(can.approvesTimesheets ? ["timesheets" as const] : []), ...(can.approvesClaims ? ["claims" as const] : [])], [can]);
  const [kind, setKind] = useState<Kind | undefined>(kinds[0]);
  const [notes, setNotes] = useState<ShiftNote[] | null>(null);
  const [notesTotal, setNotesTotal] = useState(0);
  const [sheets, setSheets] = useState<TimesheetRow[] | null>(null);
  const [claims, setClaims] = useState<ClaimRow[] | null>(null);
  const [error, setError] = useState("");
  const [problem, setProblem] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [sending, setSending] = useState("");

  const load = useCallback(async () => {
    setError("");
    const { from, to } = timesheetWindow();
    try {
      await Promise.all([
        can.reviewsNotes ? teamApi.notesToReview(token, { limit: 50, offset: 0 }).then((page) => { setNotes(page.data); setNotesTotal(page.meta.total); }) : Promise.resolve(),
        can.approvesTimesheets ? teamApi.timesheets(token, from, to).then((rows) => setSheets(rows.filter((row) => row.status === "pending" && !row.inPayRun).sort((a, b) => a.startsAt.localeCompare(b.startsAt)))) : Promise.resolve(),
        can.approvesClaims ? teamApi.claims(token, "pending").then(setClaims) : Promise.resolve(),
      ]);
    } catch (cause) { setError(errorMessage(cause, "Couldn't load what's waiting.")); }
  }, [can, token]);
  useEffect(() => { void load(); }, [load]);

  async function onRefresh() { setRefreshing(true); try { await Promise.all([load(), work.refresh()]); } finally { setRefreshing(false); } }
  const close = () => { setOpen(null); setReason(""); };

  /** Take items off the list now; put them back if the server refuses. */
  async function optimistic<T extends { id?: string; shiftId?: string }>(list: T[] | null, set: (next: T[] | null) => void, keys: string[], key: (item: T) => string, run: () => Promise<unknown>, failure: string) {
    const before = list;
    set(list?.filter((item) => !keys.includes(key(item))) ?? null); setProblem(""); close();
    try { await run(); void work.refresh(); }
    catch (cause) { set(before); setProblem(errorMessage(cause, failure)); }
  }

  const approveNote = (note: ShiftNote) => optimistic(notes, setNotes, [note.id], (item) => item.id, async () => { await teamApi.reviewNote(token, note.id, "approved"); setNotesTotal((value) => Math.max(0, value - 1)); }, "Couldn't approve that note.");
  async function returnNote(note: ShiftNote) {
    if (reason.trim().length < 5) { setProblem("Tell the worker what to change (at least 5 characters)."); return; }
    setSending(note.id);
    const comment = reason.trim();
    await optimistic(notes, setNotes, [note.id], (item) => item.id, async () => { await teamApi.reviewNote(token, note.id, "returned", comment); setNotesTotal((value) => Math.max(0, value - 1)); }, "Couldn't send that note back.");
    setSending("");
  }
  const approveSheets = (rows: TimesheetRow[]) => optimistic(sheets, setSheets, rows.map((row) => row.shiftId), (item) => item.shiftId, () => teamApi.approveTimesheets(token, rows.map((row) => row.shiftId)), "Couldn't approve those hours.");
  const confirmAllSheets = () => sheets?.length && Alert.alert(`Approve ${sheets.length} timesheets?`, "They'll be ready for the next pay run. You can still change them on the web before it's approved.", [{ text: "Cancel", style: "cancel" }, { text: "Approve all", onPress: () => void approveSheets(sheets) }]);
  const approveClaims = (rows: ClaimRow[]) => optimistic(claims, setClaims, rows.map((row) => row.id), (item) => item.id, () => teamApi.decideClaims(token, rows.map((row) => row.id), "approve"), "Couldn't approve that claim.");
  async function rejectClaim(claim: ClaimRow) {
    if (reason.trim().length < 3) { setProblem("Say why, so the worker knows."); return; }
    setSending(claim.id);
    const why = reason.trim();
    await optimistic(claims, setClaims, [claim.id], (item) => item.id, () => teamApi.decideClaims(token, [claim.id], "reject", why), "Couldn't decline that claim.");
    setSending("");
  }

  const counts: Record<Kind, number | undefined> = { notes: notes ? notesTotal : waiting.notes, timesheets: sheets?.length ?? waiting.timesheets, claims: claims?.length ?? waiting.claims };
  const label: Record<Kind, string> = { notes: "Shift notes", timesheets: "Timesheets", claims: "Travel & expenses" };
  const list = kind === "notes" ? notes : kind === "timesheets" ? sheets : kind === "claims" ? claims : [];

  return <View style={styles.page}>
    {pushed ? <Header title="To do" onBack={pop} /> : null}
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.brand} colors={[colors.brand]} />}>
      {pushed ? null : <TabTitle eyebrow="Approvals and reviews" title="To do" />}
      {kinds.length > 1 ? <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        {kinds.map((item) => <Chip key={item} label={label[item]} count={counts[item]} selected={kind === item} onPress={() => { setKind(item); close(); }} />)}
      </ScrollView> : null}
      {can.seesAllIncidents ? <Pressy accessibilityRole="button" accessibilityLabel="Incident reports to review" onPress={() => push({ name: "incidents-review" })} scaleTo={0.98} style={styles.link}>
        <View style={styles.linkIcon}><Icon name="alert-circle-outline" size={18} color={waiting.toNotify ? colors.danger : colors.primaryText} /></View>
        <View style={styles.fill}><Text style={styles.linkTitle}>Incident reports</Text><Text style={type.small}>{waiting.toNotify ? `${waiting.toNotify} may need telling to the NDIS Commission` : waiting.incidents ? `${waiting.incidents} new to look at` : "Nothing new to look at"}</Text></View>
        <Icon name="chevron-forward" size={18} color={colors.subtle} />
      </Pressy> : null}
      {error ? <Banner tone="danger" title="Something didn't load" message={error} /> : null}
      {problem ? <Banner tone="danger" message={problem} /> : null}

      {!kind ? <EmptyState icon="checkmark-done-circle-outline" title="Nothing for you to approve" message="Your role doesn't approve notes, timesheets or claims. Incident reports are above if you review them." />
        : list === null ? <ListSkeleton count={3} lines={3} />
        : list.length === 0 ? <EmptyState icon="checkmark-done-circle-outline" title="All done" message={kind === "notes" ? "No shift notes are waiting for review." : kind === "timesheets" ? "No hours from the last two weeks are waiting." : "No travel or expense claims are waiting."} />
        : <>
          {kind === "timesheets" && sheets && sheets.length > 1 ? <Button label={`Approve all ${sheets.length}`} icon="checkmark-done" size="md" onPress={() => void confirmAllSheets()} /> : null}
          {kind === "notes" && notes?.map((note, index) => <FadeIn key={note.id} index={index}><Card>
            <View style={styles.cardTop}>
              <View style={styles.fill}><Text style={type.heading} numberOfLines={1}>{note.participantName}</Text><Text style={type.small}>{note.authorName ?? "A worker"} · {formatDayShort(note.shiftStartsAt)} · sent {formatRelative(note.createdAt)}</Text></View>
              {note.incidentOccurred ? <Badge label="Incident" tone="danger" icon="warning" /> : null}
            </View>
            <Text style={type.body} numberOfLines={open === note.id ? undefined : 4}>{note.body}</Text>
            {note.wellbeing || note.goals ? <Text style={type.small}>{[note.wellbeing && `Wellbeing: ${wellbeingWord[note.wellbeing] ?? note.wellbeing}`, note.goals && `Goals: ${note.goals}`].filter(Boolean).join(" · ")}</Text> : null}
            {open === note.id ? <Decline placeholder="What should they change? They'll see this." value={reason} onChange={setReason} busy={sending === note.id} action="Send back" onCancel={close} onSend={() => void returnNote(note)} />
              : <View style={styles.actions}>
                <Button label="Approve" icon="checkmark" size="md" style={styles.fill} onPress={() => void approveNote(note)} />
                <Button label="Send back" icon="arrow-undo" size="md" variant="secondary" style={styles.fill} onPress={() => { setOpen(note.id); setReason(""); }} />
              </View>}
          </Card></FadeIn>)}
          {kind === "timesheets" && sheets?.map((row, index) => <FadeIn key={row.shiftId} index={index}><Card style={styles.compact}>
            <View style={styles.cardTop}>
              <View style={styles.fill}><Text style={type.heading} numberOfLines={1}>{row.employeeName}</Text><Text style={type.small}>{formatDate(row.date)} · {formatTimeRange(row.startsAt, row.endsAt)} · with {row.participantName}</Text></View>
              <View style={styles.hours}><Text style={styles.hoursText}>{formatHours(row.hours)}</Text><Text style={styles.hoursSource}>{row.clocked ? "Clocked" : "Rostered"}</Text></View>
            </View>
            <Button label="Approve" icon="checkmark" size="sm" onPress={() => void approveSheets([row])} />
          </Card></FadeIn>)}
          {kind === "claims" && claims?.map((claim, index) => <FadeIn key={claim.id} index={index}><Card>
            <View style={styles.cardTop}>
              <View style={styles.fill}><Text style={type.heading} numberOfLines={1}>{claim.employeeName ?? "A worker"}</Text><Text style={type.small}>{claimText(claim)} · {formatDate(claim.date)}{claim.participantName ? ` · with ${claim.participantName}` : ""}</Text></View>
              {claim.needsReceipt && !claim.hasReceipt ? <Badge label="No receipt" tone="warning" icon="receipt-outline" /> : claim.hasReceipt ? <Badge label="Receipt" tone="success" icon="receipt-outline" /> : null}
            </View>
            {claim.note ? <Text style={type.body}>“{claim.note}”</Text> : null}
            {open === claim.id ? <Decline placeholder="Why isn't it approved? The worker is told by email." value={reason} onChange={setReason} busy={sending === claim.id} action="Decline" onCancel={close} onSend={() => void rejectClaim(claim)} />
              : <View style={styles.actions}>
                <Button label="Approve" icon="checkmark" size="md" style={styles.fill} onPress={() => void approveClaims([claim])} />
                <Button label="Decline" size="md" variant="secondary" style={styles.fill} onPress={() => { setOpen(claim.id); setReason(""); }} />
              </View>}
          </Card></FadeIn>)}
        </>}
    </ScrollView>
  </View>;
}

function Decline({ placeholder, value, onChange, busy, action, onCancel, onSend }: { placeholder: string; value: string; onChange: (value: string) => void; busy: boolean; action: string; onCancel: () => void; onSend: () => void }) {
  return <View style={styles.decline}>
    <TextInput value={value} onChangeText={onChange} placeholder={placeholder} placeholderTextColor={colors.subtle} multiline maxLength={300} autoFocus style={styles.input} accessibilityLabel={placeholder} />
    <View style={styles.actions}>
      <Button label={busy ? "Sending…" : action} size="md" loading={busy} style={styles.fill} onPress={onSend} />
      <Button label="Cancel" size="md" variant="ghost" style={styles.fill} onPress={onCancel} />
    </View>
  </View>;
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: space.xl, paddingBottom: 48, gap: space.md },
  chips: { gap: space.sm, paddingVertical: space.xs },
  fill: { flex: 1 },
  cardTop: { flexDirection: "row", alignItems: "flex-start", gap: space.md },
  actions: { flexDirection: "row", gap: space.sm },
  compact: { gap: space.sm },
  hours: { alignItems: "flex-end" },
  hoursText: { fontSize: 18, fontWeight: "800", color: colors.ink },
  hoursSource: { fontSize: 11.5, color: colors.muted },
  decline: { gap: space.sm },
  input: { minHeight: 70, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: radius.md, padding: space.md, fontSize: 15, color: colors.ink, textAlignVertical: "top" },
  link: { flexDirection: "row", alignItems: "center", gap: space.md, backgroundColor: colors.surface, borderRadius: radius.lg, padding: space.lg, borderWidth: 1, borderColor: colors.border },
  linkIcon: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center" },
  linkTitle: { fontSize: 15, fontWeight: "700", color: colors.ink },
});
