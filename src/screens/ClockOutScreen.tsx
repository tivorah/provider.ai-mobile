import { useEffect, useState } from "react";
import { Alert, KeyboardAvoidingView, LayoutAnimation, Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { errorMessage, isApiError, workerApi, type ClaimOptions } from "../api";
import { draftClaims, draftProblem, emptyTravel, TravelCard, type TravelDraft } from "../components/Claims";
import { useNavigation, useSession } from "../app-context";
import { Banner } from "../components/Banner";
import { Button } from "../components/Button";
import { Card } from "../components/Card";
import { FadeIn } from "../components/FadeIn";
import { Header } from "../components/Header";
import { Icon } from "../components/Icon";
import { Pressy } from "../components/Pressy";
import { TextField } from "../components/TextField";
import { formatTime } from "../format";
import { colors, radius, space, type } from "../theme";

const MIN = 10;
const MAX = 2500;

export function ClockOutScreen({ shiftId }: { shiftId: string }) {
  const { token, shifts, upsertShift, notesChanged } = useSession();
  const { pop } = useNavigation();
  const shift = shifts.find((item) => item.id === shiftId);
  const [note, setNote] = useState("");
  const [source, setSource] = useState<"manual" | "ai_assisted">("manual");
  const [reviewed, setReviewed] = useState(false);
  const [drafting, setDrafting] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [aiUnavailable, setAiUnavailable] = useState("");
  const [travel, setTravel] = useState<TravelDraft>(emptyTravel);
  const [claimOptions, setClaimOptions] = useState<ClaimOptions | null | undefined>(undefined);
  // What the business takes claims for. If travel and expenses aren't set up, the card simply isn't shown.
  useEffect(() => { workerApi.claimOptions(token).then(setClaimOptions).catch(() => setClaimOptions(null)); }, [token]);

  if (!shift) return <View style={styles.page}><Header title="Clock out" onBack={pop} /></View>;

  async function draft() {
    setDrafting(true); setError("");
    try {
      const result = await workerApi.draftNote(token, shiftId, note.trim());
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
      setNote(result.note.slice(0, MAX)); setSource("ai_assisted"); setReviewed(false);
    } catch (cause) {
      if (isApiError(cause, "AI_NOT_CONFIGURED")) setAiUnavailable("AI drafting isn't turned on for your organisation. Write the note yourself — it's just as good.");
      else setError(errorMessage(cause, "Couldn't draft the note."));
    } finally { setDrafting(false); }
  }

  async function submit() {
    const travelProblem = draftProblem(travel);
    if (travelProblem) { setError(travelProblem); return; }
    setSubmitting(true); setError("");
    try {
      const updated = await workerApi.clockOut(token, shiftId, note.trim(), source);
      upsertShift(updated);
      notesChanged();
      // Travel and expenses go once the shift is finished. If they don't save, the clock-out still stands
      // and they can be added from Pay, so nothing the worker typed is lost silently.
      const items = draftClaims(travel, claimOptions);
      let claimsNote = "";
      if (items.length) {
        try {
          const created = await workerApi.addClaims(token, shiftId, items.map((item) => item.input));
          let receiptsFailed = 0;
          for (const [index, item] of items.entries()) {
            const claim = created[index];
            if (item.receipt && claim) await workerApi.attachReceipt(token, claim.id, item.receipt).catch(() => { receiptsFailed += 1; });
          }
          claimsNote = receiptsFailed ? ` Your travel and expenses were sent, but ${receiptsFailed === 1 ? "a receipt" : `${receiptsFailed} receipts`} didn't upload: add ${receiptsFailed === 1 ? "it" : "them"} from Pay.` : " Your travel and expenses were sent for approval too.";
        } catch {
          claimsNote = " Your travel and expenses didn't send. Add them from Pay › the shift › Travel and expenses.";
        }
      }
      pop();
      Alert.alert("You're clocked out", `Your attendance and completion note have been sent to your supervisor for review.${claimsNote}`);
    } catch (cause) {
      setError(errorMessage(cause, "Couldn't clock out."));
    } finally { setSubmitting(false); }
  }

  const length = note.trim().length;
  const canDraft = length >= 20 && note.length <= 2000 && !drafting && !submitting && !aiUnavailable;

  return <View style={styles.page}>
    <Header title="Clock out" onBack={pop} />
    <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <FadeIn>
          <Text style={type.eyebrow}>{shift.participantName}</Text>
          <Text style={type.title}>How did the shift go?</Text>
          <Text style={[type.body, styles.lead]}>Write a short completion note. It's sent to your supervisor with your clock-out{shift.clockedInAt ? ` (clocked in at ${formatTime(shift.clockedInAt)})` : ""}.</Text>
        </FadeIn>
        <FadeIn index={1}>
          <Card>
            <TextField label="Completion note" value={note} onChangeText={(value) => { setNote(value); setReviewed(false); }} multiline maxLength={MAX} min={MIN} showCount
              placeholder="Support provided, outcomes, and anything that needs follow-up…" />
            <Button label={drafting ? "Drafting…" : "Draft with AI"} icon="sparkles" variant="secondary" size="md" loading={drafting} disabled={!canDraft} onPress={draft}
              accessibilityHint="Turns your observations into a draft for you to check" />
            {!aiUnavailable && length < 20 ? <Text style={type.small}>Jot down at least 20 characters of observations and AI can turn them into a draft.</Text> : null}
            {aiUnavailable ? <Banner tone="info" message={aiUnavailable} /> : null}
            {source === "ai_assisted" ? <Banner tone="warning" title="AI draft — check it carefully" message="Make sure every detail is accurate and edit anything that isn't before you submit." /> : null}
          </Card>
        </FadeIn>
        {claimOptions ? <FadeIn index={2}><TravelCard options={claimOptions} value={travel} onChange={setTravel} loading={submitting} /></FadeIn> : null}
        <Pressy accessibilityRole="checkbox" accessibilityState={{ checked: reviewed }} onPress={() => setReviewed(!reviewed)} style={[styles.check, reviewed && styles.checkOn]} scaleTo={0.98}>
          <View style={[styles.box, reviewed && styles.boxOn]}>{reviewed ? <Icon name="checkmark" size={16} color={colors.white} /> : null}</View>
          <Text style={styles.checkText}>I reviewed this note and confirm it is accurate.</Text>
        </Pressy>
        {error ? <Banner tone="danger" title="Couldn't clock out" message={error} /> : null}
        <Button label={submitting ? "Submitting…" : "Submit note & clock out"} icon="log-out-outline" loading={submitting} disabled={!reviewed || length < MIN || drafting} onPress={submit} />
      </ScrollView>
    </KeyboardAvoidingView>
  </View>;
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background }, fill: { flex: 1 },
  content: { padding: space.xl, paddingTop: space.sm, gap: space.lg, paddingBottom: 48 },
  lead: { marginTop: 6 },
  check: { flexDirection: "row", alignItems: "center", gap: space.md, padding: space.md, borderRadius: radius.md, borderWidth: 1.5, borderColor: colors.borderStrong, backgroundColor: colors.surface },
  checkOn: { borderColor: colors.brand, backgroundColor: colors.primarySoft },
  box: { width: 26, height: 26, borderRadius: 8, borderWidth: 2, borderColor: colors.borderStrong, alignItems: "center", justifyContent: "center" },
  boxOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  checkText: { flex: 1, fontSize: 14, color: colors.ink, lineHeight: 20, fontWeight: "600" },
});
