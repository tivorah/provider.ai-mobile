import { useCallback, useEffect, useState } from "react";
import { FlatList, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { categoryLabel, errorMessage, teamApi, type IncidentCounts, type IncidentSummary } from "../api";
import { useNavigation, useSession } from "../app-context";
import { Badge } from "../components/Badge";
import { Banner } from "../components/Banner";
import { Button } from "../components/Button";
import { Chip } from "../components/Chip";
import { EmptyState } from "../components/EmptyState";
import { FadeIn } from "../components/FadeIn";
import { Header } from "../components/Header";
import { Icon } from "../components/Icon";
import { Pressy } from "../components/Pressy";
import { ListSkeleton } from "../components/Skeleton";
import { formatDayShort, formatTime } from "../format";
import { colors, radius, space, type } from "../theme";
import { useWork } from "../work";
import { IncidentStatusText } from "./MyIncidentsScreen";

type View_ = "open" | "reportable" | "closed" | "all";
const PAGE = 30;

/** "4 h left", "2 days left" or "Overdue by 3 h": how long until the NDIS Commission must be told. */
export function commissionClock(dueAt: string, now = Date.now()) {
  const minutes = Math.round((Date.parse(dueAt) - now) / 60_000);
  const span = (value: number) => value >= 2880 ? `${Math.round(value / 1440)} days` : value >= 120 ? `${Math.round(value / 60)} h` : `${Math.max(1, value)} min`;
  return minutes < 0 ? { text: `Overdue by ${span(-minutes)}`, late: true, soon: true } : { text: `${span(minutes)} left`, late: false, soon: minutes < 24 * 60 };
}

/** Every incident report the role may see, newest first, with the Commission clock on any that may need reporting. */
export function IncidentsReviewScreen() {
  const { token } = useSession();
  const { pop, push } = useNavigation();
  const work = useWork();
  const [view, setView] = useState<View_>("open");
  const [items, setItems] = useState<IncidentSummary[] | null>(null);
  const [counts, setCounts] = useState<IncidentCounts | null>(null);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const page = await teamApi.incidents(token, { view, limit: PAGE, offset: 0 });
      setItems(page.data); setCounts(page.meta.counts); setTotal(page.meta.total); setError("");
    } catch (cause) { setError(errorMessage(cause, "Couldn't load incident reports.")); }
  }, [token, view]);
  useEffect(() => { setItems(null); void load(); }, [load]);

  async function more() {
    if (!items || items.length >= total) return;
    try { const page = await teamApi.incidents(token, { view, limit: PAGE, offset: items.length }); setItems((current) => [...(current ?? []), ...page.data]); }
    catch (cause) { setError(errorMessage(cause, "Couldn't load more.")); }
  }

  const header = <View style={styles.header}>
    {counts?.toNotify ? <Banner tone="danger" title={`${counts.toNotify} may need telling to the NDIS Commission`} message="Serious incidents must be reported within 24 hours (5 business days for some restrictive practices). Open one to see the clock." /> : null}
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
      <Chip label="Open" count={counts?.open} selected={view === "open"} onPress={() => setView("open")} />
      <Chip label="May be reportable" count={counts?.reportable} selected={view === "reportable"} onPress={() => setView("reportable")} />
      <Chip label="Closed" count={counts?.closed} selected={view === "closed"} onPress={() => setView("closed")} />
      <Chip label="All" count={counts?.all} selected={view === "all"} onPress={() => setView("all")} />
    </ScrollView>
    {error && items ? <Banner tone="danger" message={error} /> : null}
  </View>;

  return <View style={styles.page}>
    <Header title="Incident reports" onBack={pop} right={<Pressy accessibilityRole="button" accessibilityLabel="Report an incident" onPress={() => push({ name: "report-incident", onReported: () => { void load(); void work.refresh(); } })} hitSlop={8} scaleTo={0.9} style={styles.add}><Icon name="add" size={22} color={colors.primaryText} /></Pressy>} />
    {items === null ? <View style={styles.content}>{header}{error ? <EmptyState icon="cloud-offline-outline" title="Couldn't load reports" message={error}><Button label="Try again" icon="refresh" size="md" variant="secondary" onPress={load} /></EmptyState> : <ListSkeleton count={4} lines={2} />}</View>
      : <FlatList data={items} keyExtractor={(item) => item.id} contentContainerStyle={styles.content} ListHeaderComponent={header} onEndReached={more} onEndReachedThreshold={0.4}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await Promise.all([load(), work.refresh()]); setRefreshing(false); }} tintColor={colors.brand} colors={[colors.brand]} />}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        renderItem={({ item, index }) => {
          const clock = item.commissionDueAt && item.status !== "closed" ? commissionClock(item.commissionDueAt) : undefined;
          return <FadeIn index={index}>
            <Pressy accessibilityRole="button" accessibilityLabel={`${item.number}, ${item.summary}${clock ? `, Commission: ${clock.text}` : ""}`} onPress={() => push({ name: "incident", incidentId: item.id })} scaleTo={0.98} style={[styles.card, clock?.soon && styles.urgent]}>
              <View style={styles.top}>
                <Text style={styles.number}>{item.number}</Text>
                <IncidentStatusText status={item.status} />
              </View>
              <Text style={styles.summary} numberOfLines={2}>{item.summary}</Text>
              <Text style={type.small} numberOfLines={1}>{categoryLabel[item.category]} · {formatDayShort(item.occurredAt)}, {formatTime(item.occurredAt)}{item.participantName ? ` · ${item.participantName}` : ""} · by {item.reporterName}</Text>
              <View style={styles.badges}>
                {item.severity === "high" || item.severity === "critical" ? <Badge label={item.severity === "critical" ? "Critical" : "High"} tone="danger" icon="warning" /> : null}
                {clock ? <Badge label={`Commission: ${clock.text}`} tone={clock.late ? "danger" : clock.soon ? "warning" : "info"} icon="time-outline" /> : null}
              </View>
            </Pressy>
          </FadeIn>;
        }}
        ListEmptyComponent={<EmptyState icon="shield-checkmark-outline" title={view === "open" ? "No open reports" : "Nothing here"} message={view === "open" ? "Every report has been closed. New ones from the team appear here." : "Try another view above."} />}
      />}
  </View>;
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: space.xl, paddingBottom: 48 },
  header: { gap: space.md, paddingBottom: space.md },
  chips: { gap: space.sm },
  separator: { height: space.sm },
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: space.lg, borderWidth: 1, borderColor: colors.border, gap: 6 },
  urgent: { borderColor: "#f3c1c1" },
  top: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  number: { fontSize: 12, fontWeight: "800", color: colors.muted, letterSpacing: 0.4 },
  summary: { fontSize: 15.5, fontWeight: "700", color: colors.ink },
  badges: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  add: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center" },
});
