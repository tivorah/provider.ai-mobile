import { useCallback, useEffect, useState } from "react";
import { ScrollView, Share, StyleSheet, Text, View } from "react-native";
import { errorMessage, workerApi } from "../api";
import { useNavigation, useSession } from "../app-context";
import { Banner } from "../components/Banner";
import { Button } from "../components/Button";
import { cardStyle } from "../components/Card";
import { FadeIn } from "../components/FadeIn";
import { Header } from "../components/Header";
import { Icon, type IconName } from "../components/Icon";
import { Skeleton } from "../components/Skeleton";
import { colors, radius, space, type } from "../theme";

const day = (iso: string) => new Date(iso).toLocaleDateString("en-AU", { weekday: "long", day: "numeric", month: "long" });

function Step({ icon, text }: { icon: IconName; text: string }) {
  return <View style={styles.step}><View style={styles.stepIcon}><Icon name={icon} size={16} color={colors.primaryText} /></View><Text style={[type.body, styles.fill]}>{text}</Text></View>;
}

/**
 * Your link code: for a worker who also works for another business that uses VivaWorkbench. They give that business
 * this code; the business enters it in Workforce, confirms who they are, and then it shows up here under one sign-in.
 * The code is shown once (only a hash is kept); a new one replaces it.
 */
export function LinkCodeScreen() {
  const { token, announce } = useSession();
  const { pop } = useNavigation();
  const [waiting, setWaiting] = useState<{ expiresAt: string } | null | undefined>(undefined);
  const [days, setDays] = useState(7);
  const [shown, setShown] = useState<{ code: string; expiresAt: string } | null>(null);
  const [busy, setBusy] = useState<"make" | "cancel" | null>(null);
  const [problem, setProblem] = useState("");

  const load = useCallback(async () => {
    try { const mine = await workerApi.myLinkCode(token); setWaiting(mine.waiting ?? null); setDays(mine.days); setProblem(""); }
    catch (cause) { setWaiting(null); setProblem(errorMessage(cause, "Couldn't load your link code.")); }
  }, [token]);
  useEffect(() => { void load(); }, [load]);

  async function make() {
    setBusy("make"); setProblem("");
    try { const next = await workerApi.makeLinkCode(token); setShown(next); setWaiting(next); }
    catch (cause) { setProblem(errorMessage(cause, "Couldn't make a code. Try again.")); }
    finally { setBusy(null); }
  }
  async function cancel() {
    setBusy("cancel"); setProblem("");
    try { await workerApi.cancelLinkCode(token); setShown(null); setWaiting(null); announce("Code cancelled. It no longer works."); }
    catch (cause) { setProblem(errorMessage(cause, "Couldn't cancel the code.")); }
    finally { setBusy(null); }
  }
  const share = (code: string, expiresAt: string) => void Share.share({ message: `My VivaWorkbench link code is ${code}. Enter it in Workforce → Add a worker by code. It works once, until ${day(expiresAt)}.` }).catch(() => undefined);

  return <View style={styles.page}>
    <Header title="Your link code" onBack={pop} />
    <ScrollView contentContainerStyle={styles.content}>
      <FadeIn style={styles.intro}>
        <View style={styles.icon}><Icon name="link-outline" size={26} color={colors.primaryText} /></View>
        <Text style={type.title}>Work for another business too?</Text>
        <Text style={type.body}>If they use VivaWorkbench, give them your link code. They add you, and their shifts show up here with this same sign-in.</Text>
      </FadeIn>

      {problem ? <Banner tone="danger" message={problem} /> : null}

      <FadeIn index={1} style={[cardStyle, styles.card]}>
        {waiting === undefined ? <Skeleton width="100%" height={110} rounded={16} /> : shown ? <>
          <View style={styles.codeBox} accessible accessibilityLabel={`Your link code is ${shown.code.split("").join(" ")}`}>
            <Text style={styles.codeLabel}>Your link code</Text>
            <Text selectable style={styles.code}>{shown.code}</Text>
            <Text style={type.small}>Works once, until {day(shown.expiresAt)}</Text>
          </View>
          <Button label="Share code" icon="share-outline" onPress={() => share(shown.code, shown.expiresAt)} />
          <Text style={[type.small, styles.center]}>You'll only see this code now. If you lose it, make a new one.</Text>
        </> : waiting ? <>
          <Banner tone="info" title="You have a code waiting" message={`It works until ${day(waiting.expiresAt)}. For safety we don't keep the code itself, so if you've lost it, make a new one. The old one then stops working.`} />
          <Button label={busy === "make" ? "Making…" : "Make a new code"} icon="refresh-outline" loading={busy === "make"} disabled={Boolean(busy)} onPress={make} />
        </> : <Button label={busy === "make" ? "Making…" : "Get my link code"} icon="key-outline" loading={busy === "make"} disabled={Boolean(busy)} onPress={make} />}
        {waiting ? <Button label={busy === "cancel" ? "Cancelling…" : "Cancel code"} icon="close-circle-outline" variant="ghost" loading={busy === "cancel"} disabled={Boolean(busy)} onPress={cancel} /> : null}
      </FadeIn>

      <FadeIn index={2} style={styles.steps}>
        <Text style={type.heading}>How it works</Text>
        <Step icon="chatbubble-outline" text="Give the code to the other business, by message or in person." />
        <Step icon="people-outline" text="They enter it in Workforce → Add a worker by code, see your name and a hidden version of your email, and confirm who you are." />
        <Step icon="swap-horizontal" text="Their business then shows up in your business list. Each business only sees its own shifts, notes and pay for you." />
      </FadeIn>
      <Text style={[type.small, styles.center]}>Each code works once, for {days} days. One sign-in can work shifts for up to 4 businesses.</Text>
    </ScrollView>
  </View>;
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  content: { padding: space.xl, paddingTop: space.sm, gap: space.lg, paddingBottom: 48 },
  intro: { gap: space.sm },
  icon: { width: 52, height: 52, borderRadius: 16, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center", marginBottom: space.xs },
  card: { gap: space.md },
  codeBox: { alignItems: "center", gap: 6, backgroundColor: colors.surfaceMuted, borderRadius: radius.lg, paddingVertical: space.xl, paddingHorizontal: space.md },
  codeLabel: { fontSize: 12, fontWeight: "800", letterSpacing: 0.8, textTransform: "uppercase", color: colors.muted },
  code: { fontSize: 30, fontWeight: "800", letterSpacing: 3, color: colors.ink, fontVariant: ["tabular-nums"] },
  steps: { gap: space.md },
  step: { flexDirection: "row", gap: space.md, alignItems: "flex-start" },
  stepIcon: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center" },
  fill: { flex: 1 },
  center: { textAlign: "center", paddingHorizontal: space.md },
});
