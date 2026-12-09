import { useRef, useState } from "react";
import { StyleSheet, Text, TextInput, View, type TextInputInstance } from "react-native";
import { accessCodeComplete, ApiError, formatAccessCode, workerApi, type AccessCodeCheck, type Principal } from "../api";
import { Banner } from "../components/Banner";
import { Button } from "../components/Button";
import { FadeIn } from "../components/FadeIn";
import { Icon } from "../components/Icon";
import { Pressy } from "../components/Pressy";
import { TextField } from "../components/TextField";
import { colors, radius, space, type } from "../theme";

export interface Problem { title: string; message: string; tone: "danger" | "warning" }

/** Plain words for everything that can go wrong with an access code. */
export function codeProblem(error: unknown): Problem {
  if (error instanceof ApiError) {
    switch (error.code) {
      case "CODE_UNAVAILABLE": return { tone: "warning", title: "That code didn't work", message: "Check each character, or ask the business for a new code. Codes work once, for 7 days." };
      case "BUSINESS_LIMIT": return { tone: "warning", title: "That's the most businesses for one sign-in", message: error.message };
      case "EMAIL_IN_USE": return { tone: "warning", title: "That email is taken in this business", message: error.message };
      case "WORKER_LINK_CODE": return { tone: "warning", title: "That's your own link code", message: "Your link code is for another business to enter, not for you. Give it to them, and they add you from their Workforce page." };
      case "SIGN_IN_IN_USE": return { tone: "warning", title: "Already linked to another record", message: error.message };
      case "EMAIL_EXISTS": return { tone: "warning", title: "You already have a sign-in", message: error.message };
      case "INVALID_CREDENTIALS": return { tone: "danger", title: "Check your details", message: "That email and password don't match. Use the sign-in you already have with VivaWorkbench." };
      case "AUTH_REGISTRATION_FAILED": return { tone: "danger", title: "Couldn't set up your sign-in", message: error.message };
      case "VALIDATION_FAILED": return { tone: "danger", title: "Check the form", message: Object.values(error.fields ?? {}).flat()[0] ?? error.message };
      case "ACCESS_SUSPENDED": return { tone: "warning", title: "Access switched off", message: error.message };
      case "FEATURE_UNAVAILABLE": case "DATABASE_UPDATE_NEEDED": return { tone: "warning", title: "Not available yet", message: error.message };
      case "NETWORK": case "TIMEOUT": return { tone: "danger", title: "You're offline", message: error.message };
      case "RATE_LIMITED": case "HTTP_429": return { tone: "danger", title: "Too many attempts", message: "Wait a minute, then try again." };
      default: return { tone: "danger", title: "Something went wrong", message: error.message };
    }
  }
  return { tone: "danger", title: "Something went wrong", message: error instanceof Error ? error.message : "Please try again." };
}

/** The code box: big, spaced, formats as it is typed (any case, with or without dashes). */
export function CodeField({ value, onChange, onSubmit, autoFocus }: { value: string; onChange: (value: string) => void; onSubmit?: () => void; autoFocus?: boolean }) {
  return <View style={styles.codeWrap}>
    <Text style={type.label}>Access code</Text>
    <TextInput value={value} onChangeText={(text) => onChange(formatAccessCode(text))} autoCapitalize="characters" autoCorrect={false} autoComplete="off" spellCheck={false} autoFocus={autoFocus}
      maxLength={12} placeholder="XXXX-XXXX-XX" placeholderTextColor={colors.subtle} returnKeyType="go" onSubmitEditing={onSubmit}
      accessibilityLabel="Access code" accessibilityHint="Ten letters and numbers from the business" style={styles.code} />
    <Text style={type.small}>The business sends it by email, or reads it to you. It has 10 letters and numbers.</Text>
  </View>;
}

/**
 * Sign in with an access code from a business: enter the code, see which business it is for, then either choose a
 * password (first time) or sign in with the sign-in already used for another business.
 */
export function AccessCodeFlow({ onSignedIn, onCancel }: { onSignedIn: (token: string, principal: Principal) => Promise<void>; onCancel: () => void }) {
  const [code, setCode] = useState("");
  const [checked, setChecked] = useState<AccessCodeCheck | null>(null);
  const [existing, setExisting] = useState(false);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  const passwordRef = useRef<TextInputInstance>(null);
  const confirmRef = useRef<TextInputInstance>(null);

  async function check() {
    if (!accessCodeComplete(code) || busy) return;
    setBusy(true); setProblem(null);
    try {
      const found = await workerApi.checkCode(code);
      setChecked(found); setExisting(found.accountExists); setFirstName(found.firstName); setLastName(found.lastName);
    } catch (error) { setProblem(codeProblem(error)); }
    finally { setBusy(false); }
  }

  const passwordShort = password.length > 0 && password.length < 12;
  const mismatch = confirm.length > 0 && confirm !== password;
  const readyNew = firstName.trim() && lastName.trim() && password.length >= 12 && confirm === password && !busy;
  const readyExisting = email.trim().length > 3 && password.length > 0 && !busy;

  async function finish() {
    if (!checked || (existing ? !readyExisting : !readyNew)) return;
    setBusy(true); setProblem(null);
    try {
      const session = existing
        ? await workerApi.signInWithCode({ code, email: email.trim(), password })
        : await workerApi.activateWithCode({ code, firstName: firstName.trim(), lastName: lastName.trim(), password });
      setPassword(""); setConfirm("");
      await onSignedIn(session.token, session.user);
    } catch (error) {
      if (error instanceof ApiError && error.code === "EMAIL_EXISTS") { setExisting(true); setPassword(""); setConfirm(""); }
      if (error instanceof ApiError && error.code === "CODE_UNAVAILABLE") setChecked(null);
      setProblem(codeProblem(error));
    } finally { setBusy(false); }
  }

  const eye = <Pressy accessibilityRole="button" accessibilityLabel={showPassword ? "Hide password" : "Show password"} onPress={() => setShowPassword(!showPassword)} style={styles.eye} hitSlop={8}>
    <Icon name={showPassword ? "eye-off-outline" : "eye-outline"} size={20} color={colors.muted} />
  </Pressy>;

  return <View style={styles.flow}>
    <Pressy accessibilityRole="button" accessibilityLabel="Back to email sign in" onPress={onCancel} style={styles.back} hitSlop={8}>
      <Icon name="chevron-back" size={18} color={colors.primaryText} /><Text style={styles.backText}>Sign in with email instead</Text>
    </Pressy>
    <Text style={type.eyebrow}>Set up with an access code</Text>
    {problem ? <Banner tone={problem.tone} title={problem.title} message={problem.message} /> : null}

    {!checked ? <FadeIn style={styles.step}>
      <Text style={type.title}>Enter your code</Text>
      <CodeField value={code} onChange={(value) => { setCode(value); setProblem(null); }} onSubmit={check} autoFocus />
      <Button label={busy ? "Checking…" : "Continue"} icon="arrow-forward" loading={busy} disabled={!accessCodeComplete(code) || busy} onPress={check} />
    </FadeIn> : <FadeIn style={styles.step}>
      <View style={styles.joinCard}>
        <View style={styles.joinIcon}><Icon name="business" size={22} color={colors.white} /></View>
        <View style={styles.fill}>
          <Text style={styles.joinEyebrow}>JOIN</Text>
          <Text style={styles.joinTitle} numberOfLines={2}>{checked.organisationName}</Text>
          <Text style={type.small}>as {checked.firstName} {checked.lastName} · code {code}</Text>
        </View>
      </View>

      {existing ? <>
        <Text style={type.heading}>Sign in to add this business</Text>
        <Text style={type.small}>You already use VivaWorkbench{checked.accountExists ? ` with ${checked.email}` : ""}. Sign in as usual and {checked.organisationName} is added to your account, so you can switch between businesses.</Text>
        <TextField label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" autoComplete="email" textContentType="username"
          returnKeyType="next" onSubmitEditing={() => passwordRef.current?.focus()} placeholder="The email you sign in with" />
        <TextField ref={passwordRef} label="Password" value={password} onChangeText={setPassword} secureTextEntry={!showPassword} autoComplete="password" textContentType="password"
          returnKeyType="go" onSubmitEditing={finish} placeholder="Your password" trailing={eye} />
        <Button label={busy ? "Signing in…" : `Sign in and add ${checked.organisationName}`} icon="log-in-outline" loading={busy} disabled={!readyExisting} onPress={finish} />
        {!checked.accountExists ? <Pressy accessibilityRole="button" onPress={() => { setExisting(false); setProblem(null); }} style={styles.switchLink}><Text style={styles.switchText}>I'm new to VivaWorkbench: choose a password instead</Text></Pressy> : null}
      </> : <>
        <Text style={type.heading}>Choose your password</Text>
        <Text style={type.small}>You'll sign in with {checked.email} (the email {checked.organisationName} has for you) and this password.</Text>
        <View style={styles.names}>
          <View style={styles.fill}><TextField label="First name" value={firstName} onChangeText={setFirstName} autoComplete="given-name" textContentType="givenName" /></View>
          <View style={styles.fill}><TextField label="Last name" value={lastName} onChangeText={setLastName} autoComplete="family-name" textContentType="familyName" /></View>
        </View>
        <TextField ref={passwordRef} label="Password" value={password} onChangeText={setPassword} secureTextEntry={!showPassword} autoComplete="new-password" textContentType="newPassword"
          returnKeyType="next" onSubmitEditing={() => confirmRef.current?.focus()} placeholder="At least 12 characters" trailing={eye}
          hint={passwordShort ? `${12 - password.length} more character${12 - password.length === 1 ? "" : "s"} needed` : "A short sentence is easy to remember and hard to guess."} />
        <TextField ref={confirmRef} label="Type it again" value={confirm} onChangeText={setConfirm} secureTextEntry={!showPassword} autoComplete="new-password" textContentType="newPassword"
          returnKeyType="go" onSubmitEditing={finish} hint={mismatch ? "The two passwords don't match yet." : undefined} />
        <Button label={busy ? "Setting up…" : "Set up and see my shifts"} icon="checkmark-circle-outline" loading={busy} disabled={!readyNew} onPress={finish} />
        <Pressy accessibilityRole="button" onPress={() => { setExisting(true); setProblem(null); setPassword(""); setConfirm(""); }} style={styles.switchLink}><Text style={styles.switchText}>Already use VivaWorkbench for another business? Sign in instead</Text></Pressy>
      </>}
      <Pressy accessibilityRole="button" onPress={() => { setChecked(null); setProblem(null); setPassword(""); setConfirm(""); }} style={styles.switchLink}><Text style={styles.mutedLink}>Use a different code</Text></Pressy>
    </FadeIn>}
  </View>;
}

const styles = StyleSheet.create({
  flow: { gap: space.md + 2 }, step: { gap: space.md + 2 }, fill: { flex: 1 },
  back: { flexDirection: "row", alignItems: "center", gap: 4, alignSelf: "flex-start" },
  backText: { color: colors.primaryText, fontWeight: "700", fontSize: 14 },
  codeWrap: { gap: 7 },
  code: { minHeight: 62, borderWidth: 1.5, borderColor: colors.brand, borderRadius: radius.md, backgroundColor: colors.white, textAlign: "center", fontSize: 26, fontWeight: "800", letterSpacing: 3, color: colors.ink, fontVariant: ["tabular-nums"] },
  joinCard: { flexDirection: "row", alignItems: "center", gap: space.md, backgroundColor: colors.primarySoft, borderRadius: radius.lg, padding: space.lg, borderWidth: 1, borderColor: colors.primaryTint },
  joinIcon: { width: 44, height: 44, borderRadius: 14, backgroundColor: colors.brand, alignItems: "center", justifyContent: "center" },
  joinEyebrow: { fontSize: 11, fontWeight: "800", letterSpacing: 1.1, color: colors.primaryText },
  joinTitle: { fontSize: 19, fontWeight: "800", color: colors.ink, letterSpacing: -0.3 },
  names: { flexDirection: "row", gap: space.md },
  eye: { paddingHorizontal: 14, height: 48, justifyContent: "center" },
  switchLink: { alignSelf: "center", paddingVertical: 6 },
  switchText: { color: colors.primaryText, fontWeight: "700", fontSize: 14, textAlign: "center" },
  mutedLink: { color: colors.muted, fontWeight: "600", fontSize: 13.5 },
});
