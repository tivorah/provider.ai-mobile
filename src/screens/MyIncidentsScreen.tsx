import { useCallback, useEffect, useState } from "react";
import { FlatList, RefreshControl, StyleSheet, Text, View } from "react-native";
import { categoryLabel, errorMessage, incidentStatusLabel, workerApi, type IncidentStatus, type IncidentSummary } from "../api";
import { useNavigation, useSession } from "../app-context";
import { Banner } from "../components/Banner";
import { Button } from "../components/Button";
import { cardStyle } from "../components/Card";
import { EmptyState } from "../components/EmptyState";
import { FadeIn } from "../components/FadeIn";
import { Header } from "../components/Header";
import { Icon } from "../components/Icon";
import { Pressy } from "../components/Pressy";
import { ListSkeleton } from "../components/Skeleton";
import { formatDayShort, formatRelative, formatTime } from "../format";
import { colors, space, type } from "../theme";

const PAGE = 20;
/** Status as coloured words, the same everywhere in the app. */
export const incidentStatusColour: Record<IncidentStatus, string> = { submitted: colors.info, reviewing: colors.warning, actions: colors.primaryText, closed: colors.success };
export function IncidentStatusText({ status }: { status: IncidentStatus }) {
  return <Text style={[styles.status, { color: incidentStatusColour[status] }]}>{incidentStatusLabel[status]}</Text>;
}

/** The incidents this worker has reported, newest first, each opening its detail and timeline. */
export function MyIncidentsScreen() {
  const { token } = useSession();
  const { pop, push } = useNavigation();
  const [items, setItems] = useState<IncidentSummary[] | null>(null);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [version, setVersion] = useState(0);

  const load = useCallback(async () => {
    try {
      const page = await workerApi.myIncidents(token, { limit: PAGE, offset: 0 });
      setItems(page.data); setTotal(page.meta.total); setError("");
    } catch (cause) { setError(errorMessage(cause, "Couldn't load your incident reports.")); }
  }, [token]);
  useEffect(() => { void load(); }, [load, version]);

  async function more() {
    if (!items || loadingMore || items.length >= total) return;
    setLoadingMore(true);
    try {
      const page = await workerApi.myIncidents(token, { limit: PAGE, offset: items.length });
      setItems((current) => [...(current ?? []), ...page.data.filter((item) => !(current ?? []).some((existing) => existing.id === item.id))]); setTotal(page.meta.total);
    } catch (cause) { setError(errorMessage(cause, "Couldn't load more.")); }
    finally { setLoadingMore(false); }
  }

  const report = () => push({ name: "report-incident", onReported: () => setVersion((value) => value + 1) });

  return <View style={styles.page}>
    <Header title="My incident reports" onBack={pop} />
    {items === null ? <View style={styles.content}>
      {error ? <EmptyState icon="alert-circle-outline" title="Couldn't load your reports" message={error}><Button label="Try again" size="md" variant="secondary" icon="refresh" onPress={load} /></EmptyState> : <ListSkeleton count={4} lines={2} />}
    </View> : <FlatList
      data={items}
      keyExtractor={(item) => item.id}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} tintColor={colors.brand} colors={[colors.brand]} />}
      onEndReached={() => { void more(); }}
      onEndReachedThreshold={0.4}
      ListHeaderComponent={<View style={styles.headerBlock}>
        {error ? <Banner tone="danger" message={error} /> : null}
        <Button label="Report an incident" icon="shield-checkmark" variant="secondary" size="md" onPress={report} />
        {items.length ? <Text style={type.small}>{total} {total === 1 ? "report" : "reports"}. Tap one to see where it is up to, or to add something you remember.</Text> : null}
      </View>}
      ListEmptyComponent={<EmptyState icon="shield-checkmark-outline" title="No incident reports" message="Reports you make will show here, with where each one is up to." />}
      ListFooterComponent={loadingMore ? <ListSkeleton count={1} lines={2} /> : undefined}
      renderItem={({ item, index }) => <FadeIn index={Math.min(index, 8)}>
        <Pressy accessibilityRole="button" accessibilityLabel={`${item.number}, ${item.summary}, ${incidentStatusLabel[item.status]}`} onPress={() => push({ name: "incident", incidentId: item.id })} style={[cardStyle, styles.card]}>
          <View style={styles.top}>
            <Text style={styles.number}>{item.number}</Text>
            <IncidentStatusText status={item.status} />
          </View>
          <Text style={type.heading} numberOfLines={2}>{item.summary}</Text>
          <View style={styles.meta}>
            <Icon name="time-outline" size={14} color={colors.muted} />
            <Text style={[type.small, styles.fill]} numberOfLines={1}>{formatDayShort(item.occurredAt)}, {formatTime(item.occurredAt)} · {categoryLabel[item.category]}</Text>
          </View>
          <Text style={styles.reported}>Reported {formatRelative(item.createdAt)}</Text>
        </Pressy>
      </FadeIn>}
    />}
  </View>;
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background }, fill: { flex: 1 },
  content: { padding: space.xl, paddingTop: space.sm, gap: space.md, paddingBottom: 48 },
  headerBlock: { gap: space.md, marginBottom: space.xs },
  card: { gap: 6 },
  top: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  number: { fontSize: 13, fontWeight: "800", letterSpacing: 0.3, color: colors.primaryText, fontVariant: ["tabular-nums"] },
  status: { fontSize: 13, fontWeight: "800" },
  meta: { flexDirection: "row", alignItems: "center", gap: 6 },
  reported: { fontSize: 12, color: colors.subtle },
});
