import { useEffect, useState } from "react";
import { Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { ApiError, errorMessage, workerApi, type MergePreview } from "../api";
import { useNavigation, useSession } from "../app-context";
import { Banner } from "../components/Banner";
import { Button } from "../components/Button";
import { cardStyle } from "../components/Card";
import { FadeIn } from "../components/FadeIn";
import { Header } from "../components/Header";
import { Icon } from "../components/Icon";
import { TextField } from "../components/TextField";
import { colors, radius, space, type } from "../theme";

type Step = { at: "who" } | { at: "code"; id: string; email: string; resendAt: number } | { at: "check"; id: string; preview: MergePreview } | { at: "done"; preview: MergePreview };
const time = (iso: string) => new Date(iso).toLocaleTimeString("en-AU", { hour: "numeric", minute: "2-digit" });
const problemFor = (cause: unknown, fallback: string) => (cause instanceof ApiError && (cause.code === "RATE_LIMITED" || cause.code === "HTTP_429") && !cause.message ? "Too many tries. Wait a while and try again." : errorMessage(cause, fallback));

/**
 * Combine sign-ins: fold a second sign-in (another email) into this one. Its password, then a code emailed to it,
 * prove it is theirs; they see every business that moves and confirm. The other sign-in then stops working.
 */
export function CombineSignInsScreen() {
  const { token, principal, announce } = useSession();
  const { pop } = useNavigation();
  const [step, setStep] = useState<Step>({ at: "who" });
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const [now, setNow] = useState(Date.now());
  useEffect(() => { if (step.at !== "code") return; const timer = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(timer); }, [step.at]);

  /** Run one step; a timed-out attempt starts again from the email and password. */
  async function run(action: () => Promise<void>, fallback: string) {
    setBusy(true); setProblem("");
    try { await action(); }
    catch (cause) {
      if (cause instanceof ApiError && cause.code === "MERGE_EXPIRED") { setStep({ at: "who" }); setCode(""); setPassword(""); }
      setProblem(problemFor(cause, fallback));
    } finally { setBusy(false); }
  }
  const start = () => {
    if (!/^\S+@\S+\.\S+$/.test(email.trim()) || !password) { setProblem("Enter the other sign-in's email and password."); return; }
    if (email.trim().toLowerCase() === principal.email.toLowerCase()) { setProblem("That is the sign-in you are using now. Enter the other one."); return; }
    void run(async () => { const started = await workerApi.startMerge(token, email.trim(), password); setPassword(""); setStep({ at: "code", id: started.id, email: started.email, resendAt: Date.now() + started.resendAfter * 1000 }); }, "That did not work. Try again.");
  };
  const verify = () => { if (step.at !== "code") return; const id = step.id; void run(async () => { const preview = await workerApi.verifyMerge(token, id, code); setStep({ at: "check", id, preview }); }, "That did not work. Try again."); };
  const resend = () => { if (step.at !== "code") return; const current = step; void run(async () => { const next = await workerApi.resendMerge(token, current.id); setStep({ ...current, resendAt: Date.now() + next.resendAfter * 1000 }); announce("A new code is on its way."); }, "A new code could not be sent."); };
  const confirm = () => {
    if (step.at !== "check") return;
    const { id, preview } = step;
    Alert.alert("Combine sign-ins?", `${preview.other.email} and its password stop working. This can't be undone.`, [
      { text: "Cancel", style: "cancel" },
      { text: "Combine", style: "destructive", onPress: () => void run(async () => { await workerApi.confirmMerge(token, id); setStep({ at: "done", preview }); }, "The sign-ins could not be combined. Nothing was changed.") },
    ]);
  };

  const wait = step.at === "code" ? Math.max(0, Math.ceil((step.resendAt - now) / 1000)) : 0;
  return <View style={styles.page}>
    <Header title="Combine sign-ins" onBack={pop} />
    <KeyboardAvoidingView style={styles.page} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {step.at === "who" ? <>
          <FadeIn style={styles.intro}>
            <View style={styles.icon}><Icon name="git-merge-outline" size={26} color={colors.primaryText} /></View>
            <Text style={type.title}>Got two sign-ins?</Text>
            <Text style={type.body}>If you use a different email for another business, you can move it into this one. You keep signing in with {principal.email}.</Text>
          </FadeIn>
          <FadeIn index={1} style={[cardStyle, styles.card]}>
            {problem ? <Banner tone="danger" message={problem} /> : null}
            <TextField label="The other sign-in's email" value={email} onChangeText={(value) => { setEmail(value); setProblem(""); }} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="off" textContentType="none" />
            <TextField label="Its password" value={password} onChangeText={(value) => { setPassword(value); setProblem(""); }} secureTextEntry autoCapitalize="none" autoComplete="off" textContentType="none" onSubmitEditing={start} returnKeyType="go" />
            <Button label={busy ? "Checking…" : "Continue"} icon="arrow-forward" loading={busy} disabled={busy} onPress={start} />
          </FadeIn>
          <Text style={[type.small, styles.center]}>We'll email a code to that address to check it's yours. You'll see what moves before anything changes.</Text>
        </> : step.at === "code" ? <FadeIn style={[cardStyle, styles.card]}>
          <Text style={type.title}>Enter the code</Text>
          <Text style={type.body}>We emailed a 6-digit code to {step.email}. It works for 10 minutes.</Text>
          {problem ? <Banner tone="danger" message={problem} /> : null}
          <TextField label="Code from the email" value={code} onChangeText={(value) => { setCode(value.replace(/\D/g, "").slice(0, 6)); setProblem(""); }} autoFocus keyboardType="number-pad" textContentType="oneTimeCode" autoComplete="one-time-code" maxLength={6} onSubmitEditing={verify} />
          <Button label={busy ? "Checking…" : "Continue"} icon="shield-checkmark-outline" loading={busy} disabled={code.length !== 6 || busy} onPress={verify} />
          <Button label={wait > 0 ? `Send a new code in ${wait}s` : "Send a new code"} icon="mail-outline" variant="secondary" disabled={wait > 0 || busy} onPress={resend} />
        </FadeIn> : step.at === "check" ? <>
          <FadeIn style={styles.intro}>
            <Text style={type.title}>{step.preview.blocks.length ? "Can't combine these yet" : "Check what moves"}</Text>
            {step.preview.blocks.length ? null : <Text style={type.body}>Everything on {step.preview.other.email} moves to {principal.email}. Confirm by {time(step.preview.confirmBy)}.</Text>}
          </FadeIn>
          {step.preview.blocks.map((block) => <Banner key={block.code} tone="warning" message={block.message} />)}
          {step.preview.blocks.length ? <Button label="Done" variant="secondary" onPress={pop} /> : <>
            <FadeIn index={1} style={styles.list}>
              {step.preview.businesses.map((business) => <View key={business.id} style={styles.row}>
                <View style={styles.fill}>
                  <Text style={styles.name} numberOfLines={1}>{business.name}</Text>
                  <Text style={type.small}>{business.outcome === "moves" ? `Added as ${business.role}` : `Already on both: you keep ${business.role}`}{business.switchedOff ? ". Your access there stays switched off" : ""}</Text>
                </View>
                <View style={styles.pill}><Icon name={business.outcome === "moves" ? "arrow-forward" : "checkmark"} size={13} color={colors.primaryText} /><Text style={styles.pillText}>{business.outcome === "moves" ? "Moves" : "Kept"}</Text></View>
              </View>)}
            </FadeIn>
            <Banner tone="info" message={`Shifts, notes, timesheets, pay and tasks go with them${step.preview.records ? `, and ${step.preview.records === 1 ? "your Workforce record is" : `your ${step.preview.records} Workforce records are`} tied to this sign-in` : ""}. Nothing is deleted.`} />
            {problem ? <Banner tone="danger" message={problem} /> : null}
            <Button label={busy ? "Combining…" : "Combine sign-ins"} icon="git-merge-outline" loading={busy} disabled={busy} onPress={confirm} />
            <Text style={[type.small, styles.center]}>After this, {step.preview.other.email} and its password stop working.</Text>
          </>}
        </> : <FadeIn style={[cardStyle, styles.card]}>
          <View style={styles.done}><Icon name="checkmark-circle" size={44} color={colors.success} /></View>
          <Text style={[type.title, styles.center]}>Sign-ins combined</Text>
          <Text style={type.body}>{step.preview.other.email} is now part of this sign-in. From now on, sign in with {principal.email}. We emailed both addresses to say so.</Text>
          <Button label="Done" onPress={pop} />
        </FadeIn>}
      </ScrollView>
    </KeyboardAvoidingView>
  </View>;
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  content: { padding: space.xl, paddingTop: space.sm, gap: space.lg, paddingBottom: 48 },
  intro: { gap: space.sm },
  icon: { width: 52, height: 52, borderRadius: 16, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center", marginBottom: space.xs },
  card: { gap: space.md },
  list: { gap: space.sm },
  row: { flexDirection: "row", alignItems: "center", gap: space.md, backgroundColor: colors.surface, borderRadius: radius.lg, padding: space.md + 2, borderWidth: 1, borderColor: colors.border },
  name: { fontSize: 15.5, fontWeight: "700", color: colors.ink },
  pill: { flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: colors.primarySoft, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4 },
  pillText: { fontSize: 12, fontWeight: "800", color: colors.primaryText },
  done: { alignItems: "center" },
  fill: { flex: 1 },
  center: { textAlign: "center" },
});
