import { useCallback, useEffect, useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { errorMessage, teamApi, type BotPresence, type BotRun } from "../api";
import { useNavigation, useSession } from "../app-context";
import { Badge } from "../components/Badge";
import { Button } from "../components/Button";
import { EmptyState } from "../components/EmptyState";
import { FadeIn } from "../components/FadeIn";
import { Header } from "../components/Header";
import { Icon } from "../components/Icon";
import { Pressy } from "../components/Pressy";
import { ListSkeleton, Skeleton } from "../components/Skeleton";
import { formatDayShort, formatRelative, formatTime } from "../format";
import { colors, radius, space, type } from "../theme";

/** Each bot's colour comes from its persona ("apple:red"), so it looks the same as on the web. */
const swatch: Record<string, string> = { red: "#e5484d", orange: "#f26a1b", amber: "#f5a524", yellow: "#e8c214", lime: "#7cc242", green: "#30a46c", teal: "#12a594", cyan: "#05a2c2", blue: "#3e63dd", indigo: "#5b5bd6", violet: "#8e4ec6", purple: "#8e4ec6", pink: "#d6409f", rose: "#e54666", slate: "#64748b" };
/** Older bots carry a single name for their look; the web reads these the same way. */
const named: Record<string, string> = { sunny: "blob:orange", sky: "blob:blue", mint: "blob:green", plum: "blob:violet", rose: "blob:red", slate: "blob:charcoal" };
const colourOf = (persona: string) => swatch[(named[persona] ?? persona).split(":")[1] ?? ""] ?? (persona.includes("charcoal") || named[persona]?.includes("charcoal") ? colors.text : colors.brand);

/** The bots at work in this business: what each did last, and what it left for a person to do. Changing them is on the web. */
export function BotsScreen() {
  const { token } = useSession();
  const { pop } = useNavigation();
  const [bots, setBots] = useState<BotPresence[] | null>(null);
  const [error, setError] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [runs, setRuns] = useState<Record<string, BotRun[] | "error">>({});
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try { setBots((await teamApi.bots(token)).bots); setError(""); }
    catch (cause) { setError(errorMessage(cause, "Couldn't load the bots.")); }
  }, [token]);
  useEffect(() => { void load(); }, [load]);

  function toggle(bot: BotPresence) {
    const next = open === bot.id ? null : bot.id;
    setOpen(next);
    if (next && !runs[bot.id]) teamApi.botRuns(token, bot.id).then((value) => setRuns((current) => ({ ...current, [bot.id]: value }))).catch(() => setRuns((current) => ({ ...current, [bot.id]: "error" })));
  }

  return <View style={styles.page}>
    <Header title="Bots" onBack={pop} />
    <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); setRuns({}); await load(); setRefreshing(false); }} tintColor={colors.brand} colors={[colors.brand]} />}>
      <Text style={type.small}>Your bots do the busywork and leave anything they can't decide for you. Tap one to see its latest run.</Text>
      {bots === null ? (error ? <EmptyState icon="cloud-offline-outline" title="Couldn't load the bots" message={error}><Button label="Try again" icon="refresh" size="md" variant="secondary" onPress={load} /></EmptyState> : <ListSkeleton count={4} lines={2} />)
        : bots.length === 0 ? <EmptyState icon="sparkles-outline" title="No bots switched on" message="Turn bots on from Bots on the web. They'll show here with what they did." />
        : bots.map((bot, index) => {
          const showing = open === bot.id;
          const latest = runs[bot.id];
          const tint = colourOf(bot.persona);
          return <FadeIn key={bot.id} index={index}>
            <Pressy accessibilityRole="button" accessibilityLabel={`${bot.name}, ${bot.role}${bot.needsYou ? `, ${bot.needsYou} waiting on you` : ""}`} accessibilityState={{ expanded: showing }} onPress={() => toggle(bot)} scaleTo={0.99} style={styles.card}>
              <View style={styles.row}>
                <View style={[styles.face, { backgroundColor: `${tint}22` }]}><Text style={[styles.faceText, { color: tint }]}>{bot.name.slice(0, 1)}</Text></View>
                <View style={styles.fill}>
                  <Text style={styles.name}>{bot.name}</Text>
                  <Text style={type.small} numberOfLines={1}>{bot.role}</Text>
                </View>
                {bot.needsYou ? <Badge label={`${bot.needsYou} for you`} tone="danger" /> : <Badge label={bot.mode === "act" ? "Acts" : "Suggests"} tone={bot.mode === "act" ? "brand" : "neutral"} />}
              </View>
              {bot.lastSummary ? <Text style={type.body} numberOfLines={showing ? undefined : 2}>{bot.lastSummary}</Text> : <Text style={type.small}>Hasn't run yet.</Text>}
              <Text style={styles.when}>{bot.lastRunAt ? `Last ran ${formatRelative(bot.lastRunAt)}` : ""}{bot.nextRunAt ? `${bot.lastRunAt ? " · " : ""}Next ${formatDayShort(bot.nextRunAt)}, ${formatTime(bot.nextRunAt)}` : ""}</Text>
              {showing ? <View style={styles.findings}>
                {latest === undefined ? <><Skeleton height={14} width="80%" /><Skeleton height={14} width="60%" /></>
                  : latest === "error" ? <Text style={type.small}>Couldn't load its latest run.</Text>
                  : latest[0]?.findings.length ? latest[0].findings.slice(0, 8).map((finding, position) => <View key={position} style={styles.finding}>
                    <Icon name={finding.tone === "warning" ? "alert-circle" : finding.tone === "done" ? "checkmark-circle" : "information-circle"} size={16} color={finding.tone === "warning" ? colors.danger : finding.tone === "done" ? colors.success : colors.info} />
                    <View style={styles.fill}><Text style={styles.findingTitle}>{finding.title}</Text>{finding.detail ? <Text style={type.small}>{finding.detail}</Text> : null}</View>
                  </View>) : <Text style={type.small}>Nothing to report from its latest run.</Text>}
              </View> : null}
            </Pressy>
          </FadeIn>;
        })}
    </ScrollView>
  </View>;
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  content: { padding: space.xl, paddingTop: space.sm, gap: space.md, paddingBottom: 56 },
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: space.lg, borderWidth: 1, borderColor: colors.border, gap: space.sm },
  row: { flexDirection: "row", alignItems: "center", gap: space.md },
  face: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  faceText: { fontSize: 19, fontWeight: "900" },
  fill: { flex: 1, gap: 2 },
  name: { fontSize: 16, fontWeight: "800", color: colors.ink },
  when: { fontSize: 12, color: colors.subtle },
  findings: { gap: space.sm, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: space.md },
  finding: { flexDirection: "row", gap: space.sm, alignItems: "flex-start" },
  findingTitle: { fontSize: 14, fontWeight: "700", color: colors.ink },
});
