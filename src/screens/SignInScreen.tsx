import { useEffect, useRef, useState } from "react";
import { Image, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View, type TextInputInstance } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ApiError, workerApi, type Principal, type TwoStepChallenge } from "../api";
import { Banner } from "../components/Banner";
import { Button } from "../components/Button";
import { cardStyle } from "../components/Card";
import { FadeIn } from "../components/FadeIn";
import { Icon } from "../components/Icon";
import { Pressy } from "../components/Pressy";
import { TextField } from "../components/TextField";
import { openPrivacyPolicy, openTerms } from "../legal";
import { colors, radius, space, type } from "../theme";
import { AccessCodeFlow } from "./AccessCodeFlow";

/** Plain-words titles for the sign-in failures the API can return. */
function describe(error: unknown): { title: string; message: string; tone: "danger" | "warning" } {
  if (error instanceof ApiError) {
    switch (error.code) {
      case "ACCESS_SUSPENDED": return { tone: "warning", title: "Access suspended", message: error.message };
      case "WORKER_ACCESS_REQUIRED": return { tone: "warning", title: "This account can't use the app here", message: `${error.message}. Try VivaWorkbench on the web, or ask your administrator.` };
      case "NO_WORKSPACE": return { tone: "warning", title: "No active workspace", message: error.message };
      case "INVALID_CREDENTIALS": return { tone: "danger", title: "Check your details", message: error.message };
      case "CODE_INCORRECT": return { tone: "danger", title: "Wrong code", message: error.message };
      case "CODE_EXPIRED": case "CODE_LOCKED": case "RESEND_LIMIT": return { tone: "warning", title: "Sign in again", message: error.message };
      case "CODE_NOT_SENT": return { tone: "danger", title: "Code not sent", message: error.message };
      case "NETWORK": case "TIMEOUT": return { tone: "danger", title: "You're offline", message: error.message };
      case "RATE_LIMITED": case "HTTP_429": return { tone: "danger", title: "Too many attempts", message: "Wait a minute, then try again." };
      default: return { tone: "danger", title: "Couldn't sign in", message: error.message };
    }
  }
  return { tone: "danger", title: "Couldn't sign in", message: error instanceof Error ? error.message : "Please try again." };
}

export function SignInScreen({ onSignedIn, notice }: { onSignedIn: (token: string, principal: Principal) => Promise<void>; notice?: string }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<ReturnType<typeof describe> | null>(null);
  const [withCode, setWithCode] = useState(false);
  /** Forgot password: the email box, then "check your email". */
  const [forgot, setForgot] = useState<null | "asking" | "sent">(null);
  const passwordRef = useRef<TextInputInstance>(null);
  const [challenge, setChallenge] = useState<TwoStepChallenge | null>(null);
  const [code, setCode] = useState("");
  const [wait, setWait] = useState(0);
  const [codeDone, setCodeDone] = useState(false);
  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait((value) => value - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);
  async function askReset() {
    if (busy || !/^\S+@\S+\.\S+$/.test(email.trim())) { setProblem({ tone: "danger", title: "Check your email", message: "Enter the email you sign in with." }); return; }
    setBusy(true); setProblem(null);
    try { await workerApi.forgotPassword(email.trim()); setForgot("sent"); }
    catch (error) { setProblem(describe(error)); }
    finally { setBusy(false); }
  }
  const restart = () => { setChallenge(null); setCode(""); setCodeDone(false); setProblem(null); setPassword(""); };

  async function verify(value = code) {
    if (!challenge || value.length !== 6 || busy) return;
    setBusy(true); setProblem(null);
    try {
      const session = await workerApi.verifyLoginCode(challenge.challengeId, value);
      setChallenge(null); setCode("");
      await onSignedIn(session.token, session.user);
    } catch (error) {
      setCode("");
      if (error instanceof ApiError && ["CODE_EXPIRED", "CODE_LOCKED"].includes(error.code)) setCodeDone(true);
      setProblem(describe(error));
    } finally { setBusy(false); }
  }
  async function resend() {
    if (!challenge || wait > 0) return;
    setProblem(null);
    try { const result = await workerApi.resendLoginCode(challenge.challengeId); setWait(result.resendAfter); }
    catch (error) { if (error instanceof ApiError && ["CODE_EXPIRED", "RESEND_LIMIT"].includes(error.code)) setCodeDone(true); setProblem(describe(error)); }
  }
  const ready = email.trim().length > 3 && password.length > 0 && !busy;

  async function submit() {
    if (!ready) return;
    setBusy(true); setProblem(null);
    try {
      const session = await workerApi.login(email.trim(), password);
      setPassword("");
      if ("twoStep" in session) { setChallenge(session.twoStep); setWait(session.twoStep.resendAfter); return; }
      await onSignedIn(session.token, session.user);
    } catch (error) {
      setProblem(describe(error));
    } finally {
      setBusy(false);
    }
  }

  return <View style={styles.root}>
    <View style={styles.hero}>
      <View style={styles.blobOne} /><View style={styles.blobTwo} />
      <SafeAreaView edges={["top"]}>
        <FadeIn style={styles.heroInner}>
          <View style={styles.brandRow}>
            <View style={styles.mark}><Image source={require("../../assets/vivaworkbench-mark.png")} style={styles.markImage} accessibilityIgnoresInvertColors /></View>
            <Text style={styles.brandText}>VivaWorkbench</Text>
          </View>
          <Text style={styles.heroTitle}>Your work, one tap away.</Text>
          <Text style={styles.heroBody}>Clock in and write notes, fill open shifts, approve timesheets and reach your team, whatever your role.</Text>
        </FadeIn>
      </SafeAreaView>
    </View>
    <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {challenge ? <FadeIn key="two-step" style={[cardStyle, styles.card]}>
          <Text style={type.eyebrow}>Two-step sign in</Text>
          <Text style={type.title}>Check your email</Text>
          <Text style={type.body}>We sent a 6-digit code to {challenge.email}. It works for 10 minutes.</Text>
          {problem ? <Banner tone={problem.tone} title={problem.title} message={problem.message} /> : null}
          {codeDone ? <Button label="Sign in again" icon="refresh-outline" onPress={restart} /> : <>
            <TextField label="Sign-in code" value={code} autoFocus keyboardType="number-pad" textContentType="oneTimeCode" autoComplete="one-time-code" maxLength={6}
              onChangeText={(value) => { const digits = value.replace(/\D/g, "").slice(0, 6); setCode(digits); if (digits.length === 6) void verify(digits); }}
              placeholder="123456" returnKeyType="go" onSubmitEditing={() => verify()} />
            <Button label={busy ? "Checking…" : "Verify and sign in"} icon="shield-checkmark-outline" loading={busy} disabled={code.length !== 6 || busy} onPress={() => verify()} style={styles.submit} />
            <Button label={wait > 0 ? `Send a new code in ${wait}s` : "Send a new code"} icon="mail-outline" variant="secondary" disabled={wait > 0} onPress={resend} />
          </>}
          <Pressy accessibilityRole="button" onPress={restart} style={styles.back}><Text style={type.small}>Use a different account</Text></Pressy>
        </FadeIn> : forgot ? <FadeIn key="forgot" style={[cardStyle, styles.card]}>
          <Text style={type.eyebrow}>Password</Text>
          <Text style={type.title}>{forgot === "sent" ? "Check your email" : "Reset your password"}</Text>
          {forgot === "sent" ? <>
            <Text style={type.body}>If {email.trim()} has a VivaWorkbench sign-in, a reset link is on its way. Open it on this phone or a computer, choose a new password, then sign in here with it.</Text>
            <Text style={type.small}>The link works once, for an hour. Not there after a few minutes? Check your junk folder.</Text>
            <Button label="Back to sign in" icon="log-in-outline" onPress={() => { setForgot(null); setProblem(null); setPassword(""); }} style={styles.submit} />
            <Button label="Send it again" icon="mail-outline" variant="secondary" onPress={() => setForgot("asking")} />
          </> : <>
            <Text style={type.body}>Enter the email you sign in with. We'll send a link to choose a new password.</Text>
            {problem ? <Banner tone={problem.tone} title={problem.title} message={problem.message} /> : null}
            <TextField label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" autoComplete="email" textContentType="username" autoFocus
              returnKeyType="send" onSubmitEditing={askReset} placeholder="you@organisation.com.au" />
            <Button label={busy ? "Sending…" : "Send reset link"} icon="mail-outline" loading={busy} disabled={busy} onPress={askReset} style={styles.submit} />
            <Pressy accessibilityRole="button" onPress={() => { setForgot(null); setProblem(null); }} style={styles.back}><Text style={type.small}>Back to sign in</Text></Pressy>
          </>}
        </FadeIn> : withCode ? <FadeIn key="code" style={[cardStyle, styles.card]}><AccessCodeFlow onSignedIn={onSignedIn} onCancel={() => setWithCode(false)} /></FadeIn> : <FadeIn key="password" index={1} style={[cardStyle, styles.card]}>
          <Text style={type.eyebrow}>Sign in to your team</Text>
          <Text style={type.title}>Welcome back</Text>
          {notice && !problem ? <Banner tone="info" message={notice} /> : null}
          {problem ? <Banner tone={problem.tone} title={problem.title} message={problem.message} /> : null}
          <TextField label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" autoComplete="email" textContentType="username"
            returnKeyType="next" onSubmitEditing={() => passwordRef.current?.focus()} placeholder="you@organisation.com.au" />
          <TextField ref={passwordRef} label="Password" value={password} onChangeText={setPassword} secureTextEntry={!showPassword} autoComplete="password" textContentType="password"
            returnKeyType="go" onSubmitEditing={submit} placeholder="Your password"
            trailing={<Pressy accessibilityRole="button" accessibilityLabel={showPassword ? "Hide password" : "Show password"} onPress={() => setShowPassword(!showPassword)} style={styles.eye} hitSlop={8}>
              <Icon name={showPassword ? "eye-off-outline" : "eye-outline"} size={20} color={colors.muted} />
            </Pressy>} />
          <Pressy accessibilityRole="button" accessibilityLabel="Forgot your password?" onPress={() => { setProblem(null); setForgot("asking"); }} hitSlop={8} style={styles.forgot}><Text style={styles.forgotText}>Forgot your password?</Text></Pressy>
          <Button label={busy ? "Signing in…" : "Sign in"} icon="log-in-outline" loading={busy} disabled={!ready} onPress={submit} style={styles.submit} />
          <View style={styles.divider}><View style={styles.line} /><Text style={type.small}>New here?</Text><View style={styles.line} /></View>
          <Button label="I have an access code" icon="key-outline" variant="secondary" onPress={() => { setProblem(null); setWithCode(true); }} accessibilityHint="Set up your sign-in, or add a business, with the code the business gave you" />
        </FadeIn>}
        <Text style={[type.small, styles.footer]}>{withCode ? "Your business gives you the code when they set you up. One sign-in works for every business you work for." : "Use the sign-in your business set you up with."}</Text>
        <Text style={[type.small, styles.footer]}>By signing in you agree to our <Text accessibilityRole="link" onPress={openTerms} style={styles.legalLink}>Terms of service</Text> and <Text accessibilityRole="link" onPress={openPrivacyPolicy} style={styles.legalLink}>Privacy policy</Text>.</Text>
      </ScrollView>
    </KeyboardAvoidingView>
  </View>;
}

const styles = StyleSheet.create({
  forgot: { alignSelf: "flex-end", marginTop: -4 },
  legalLink: { fontWeight: "700", color: colors.primaryText },
  forgotText: { fontSize: 13.5, fontWeight: "700", color: colors.primaryText },
  root: { flex: 1, backgroundColor: colors.background }, fill: { flex: 1 },
  hero: { backgroundColor: colors.brand, paddingBottom: 56, overflow: "hidden", borderBottomLeftRadius: 32, borderBottomRightRadius: 32 },
  blobOne: { position: "absolute", width: 260, height: 260, borderRadius: 130, backgroundColor: "#ff8a47", top: -90, right: -80, opacity: 0.7 },
  blobTwo: { position: "absolute", width: 180, height: 180, borderRadius: 90, backgroundColor: colors.primary, bottom: -70, left: -40, opacity: 0.6 },
  heroInner: { paddingHorizontal: space.xl, paddingTop: space.lg, gap: space.md },
  brandRow: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: space.sm },
  mark: { width: 38, height: 38, borderRadius: 12, backgroundColor: colors.white, alignItems: "center", justifyContent: "center" },
  markImage: { width: 28, height: 28 },
  brandText: { color: colors.white, fontSize: 19, fontWeight: "800" },
  heroTitle: { color: colors.white, fontSize: 30, fontWeight: "800", letterSpacing: -0.8, lineHeight: 36 },
  heroBody: { color: "#fff3ea", fontSize: 15, lineHeight: 22 },
  content: { padding: space.xl, paddingTop: 0, gap: space.lg, flexGrow: 1 },
  card: { marginTop: -36, gap: space.md + 2, padding: space.xl, borderRadius: radius.xl },
  eye: { paddingHorizontal: 14, height: 48, justifyContent: "center" },
  submit: { marginTop: space.sm },
  divider: { flexDirection: "row", alignItems: "center", gap: space.md, marginVertical: 2 },
  line: { flex: 1, height: 1, backgroundColor: colors.border },
  footer: { textAlign: "center", paddingHorizontal: space.lg },
  back: { alignSelf: "center", paddingVertical: space.sm },
});
