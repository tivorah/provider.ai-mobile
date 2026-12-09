import { useEffect, useState } from "react";
import { Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { errorMessage, workerApi } from "../api";
import { useNavigation, useSession } from "../app-context";
import { Banner } from "../components/Banner";
import { Button } from "../components/Button";
import { cardStyle } from "../components/Card";
import { FadeIn } from "../components/FadeIn";
import { Header } from "../components/Header";
import { Icon, type IconName } from "../components/Icon";
import { Skeleton } from "../components/Skeleton";
import { TextField } from "../components/TextField";
import { colors, space, type } from "../theme";

function Point({ icon, text, tone }: { icon: IconName; text: string; tone: "gone" | "kept" }) {
  return <View style={styles.point}><Icon name={icon} size={18} color={tone === "gone" ? colors.danger : colors.success} /><Text style={[type.body, styles.fill]}>{text}</Text></View>;
}

/**
 * Delete my account. Closes the sign-in: password, sessions, name and email go, and every business loses access.
 * Businesses keep the shift, note and pay records the law makes them hold. Refused while the person is a business's
 * only owner.
 */
export function DeleteAccountScreen() {
  const { token, principal, signOut } = useSession();
  const { pop } = useNavigation();
  const [check, setCheck] = useState<{ canClose: boolean; soleOwnerOf: string[] } | null>(null);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");

  useEffect(() => { void workerApi.closeAccountCheck(token).then(setCheck).catch((cause) => setProblem(errorMessage(cause, "Couldn't check your account."))); }, [token]);

  const confirm = () => {
    if (!password) { setProblem("Enter your password to confirm."); return; }
    Alert.alert("Delete your account?", "You'll be signed out and won't be able to sign in with this email and password again. This can't be undone.", [
      { text: "Cancel", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: async () => {
        setBusy(true); setProblem("");
        try { await workerApi.closeAccount(token, password); await signOut(); }
        catch (cause) { setProblem(errorMessage(cause, "Your account couldn't be deleted. Try again.")); setBusy(false); }
      } },
    ]);
  };

  return <View style={styles.page}>
    <Header title="Delete my account" onBack={pop} />
    <KeyboardAvoidingView style={styles.page} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <FadeIn style={styles.intro}>
          <Text style={type.title}>Delete your account?</Text>
          <Text style={type.body}>This closes the sign-in for {principal.email}.</Text>
        </FadeIn>
        <FadeIn index={1} style={[cardStyle, styles.card]}>
          <Text style={type.heading}>What's removed</Text>
          <Point tone="gone" icon="close-circle" text="Your password, and you're signed out on every device." />
          <Point tone="gone" icon="close-circle" text="Your name and email on this sign-in." />
          <Point tone="gone" icon="close-circle" text="Access to every business, and any shift offers waiting on you." />
          <Text style={[type.heading, styles.gap]}>What businesses keep</Text>
          <Point tone="kept" icon="checkmark-circle" text="Each business keeps your work record, shifts, notes and pay, because NDIS rules require it. Ask the business if you want those removed." />
        </FadeIn>
        {check === null && !problem ? <Skeleton width="100%" height={120} rounded={16} /> : check && !check.canClose ? (
          <Banner tone="warning" title="Make someone else an owner first" message={`You're the only owner of ${check.soleOwnerOf.join(" and ")}. Give another person the owner role in Team & access on the web, or contact us to close the business. Then come back here.`} />
        ) : check ? <FadeIn index={2} style={[cardStyle, styles.card]}>
          {problem ? <Banner tone="danger" message={problem} /> : null}
          <TextField label="Your password" value={password} onChangeText={(value) => { setPassword(value); setProblem(""); }} secureTextEntry autoCapitalize="none" autoComplete="password" textContentType="password" returnKeyType="done" onSubmitEditing={confirm} />
          <Button label={busy ? "Deleting…" : "Delete my account"} icon="trash-outline" variant="danger" loading={busy} disabled={busy || !password} onPress={confirm} />
        </FadeIn> : <Banner tone="danger" message={problem} />}
        <Text style={[type.small, styles.center]}>You can sign up again with the same email later. Your old history won't come back.</Text>
      </ScrollView>
    </KeyboardAvoidingView>
  </View>;
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  content: { padding: space.xl, paddingTop: space.sm, gap: space.lg, paddingBottom: 48 },
  intro: { gap: space.sm },
  card: { gap: space.md },
  point: { flexDirection: "row", gap: space.sm, alignItems: "flex-start" },
  gap: { marginTop: space.sm },
  fill: { flex: 1 },
  center: { textAlign: "center", paddingHorizontal: space.md },
});
