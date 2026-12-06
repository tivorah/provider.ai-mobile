import { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { accessCodeComplete, workerApi } from "../api";
import { useNavigation, useSession } from "../app-context";
import { Banner } from "../components/Banner";
import { Button } from "../components/Button";
import { cardStyle } from "../components/Card";
import { FadeIn } from "../components/FadeIn";
import { Header } from "../components/Header";
import { Icon } from "../components/Icon";
import { colors, space, type } from "../theme";
import { CodeField, codeProblem, type Problem } from "./AccessCodeFlow";

/** Add another business to this sign-in with the access code it gave, then switch to it. */
export function AddBusinessScreen() {
  const { token, principal, switchBusiness, announce } = useSession();
  const { pop } = useNavigation();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);

  async function add() {
    if (!accessCodeComplete(code) || busy) return;
    setBusy(true); setProblem(null);
    try {
      const added = await workerApi.redeemCode(token, code);
      if (added.organisation.id === principal.organisation.id) { announce(`You already work for ${added.organisation.name}.`); pop(); return; }
      // Switching shows the new business from the top (the screen stack starts again).
      await switchBusiness(added.organisation.id, added.organisation.name);
      announce(added.alreadyMember ? `You already had ${added.organisation.name}. Now showing it.` : `${added.organisation.name} added. Now showing its shifts.`);
    } catch (error) {
      setProblem(codeProblem(error));
      setBusy(false);
    }
  }

  return <View style={styles.page}>
    <Header title="Add a business" onBack={pop} />
    <KeyboardAvoidingView style={styles.page} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <FadeIn style={styles.intro}>
          <View style={styles.icon}><Icon name="business-outline" size={26} color={colors.primaryText} /></View>
          <Text style={type.title}>Work for another business?</Text>
          <Text style={type.body}>If another business also uses VivaWorkbench, ask them for your access code. Adding it here puts their shifts on this same sign-in, and you switch between businesses from the top of Shifts.</Text>
        </FadeIn>
        <FadeIn index={1} style={[cardStyle, styles.card]}>
          {problem ? <Banner tone={problem.tone} title={problem.title} message={problem.message} /> : null}
          <CodeField value={code} onChange={(value) => { setCode(value); setProblem(null); }} onSubmit={add} autoFocus />
          <Button label={busy ? "Adding…" : "Add business"} icon="add-circle-outline" loading={busy} disabled={!accessCodeComplete(code) || busy} onPress={add} />
        </FadeIn>
        <Text style={[type.small, styles.footnote]}>One sign-in can work shifts for up to 4 businesses. Each business only sees its own shifts, notes and pay for you.</Text>
      </ScrollView>
    </KeyboardAvoidingView>
  </View>;
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  content: { padding: space.xl, paddingTop: space.sm, gap: space.lg, paddingBottom: 48 },
  intro: { gap: space.sm },
  icon: { width: 52, height: 52, borderRadius: 16, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center", marginBottom: space.xs },
  card: { gap: space.md + 2 },
  footnote: { textAlign: "center", paddingHorizontal: space.md },
});
