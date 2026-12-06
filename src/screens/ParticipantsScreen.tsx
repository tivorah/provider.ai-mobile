import { useCallback, useEffect, useMemo, useState } from "react";
import { FlatList, RefreshControl, StyleSheet, Text, View } from "react-native";
import { errorMessage, teamApi, type ParticipantSummary } from "../api";
import { useNavigation, useSession } from "../app-context";
import { Badge, type Tone } from "../components/Badge";
import { Button } from "../components/Button";
import { EmptyState } from "../components/EmptyState";
import { FadeIn } from "../components/FadeIn";
import { Header } from "../components/Header";
import { Icon } from "../components/Icon";
import { Avatar, ContactButtons, SearchField } from "../components/Kit";
import { Pressy } from "../components/Pressy";
import { ListSkeleton } from "../components/Skeleton";
import { formatDate, formatDayShort, formatTime } from "../format";
import { colors, radius, space, type } from "../theme";

const statusLabel: Record<ParticipantSummary["status"], { label: string; tone: Tone }> = {
  active: { label: "Active", tone: "success" }, intake: { label: "Intake", tone: "info" }, inactive: { label: "Inactive", tone: "neutral" }, exited: { label: "Exited", tone: "neutral" },
};

/**
 * The participant directory, as the web shows it to roles that may read participants: name, status, alerts, plan dates,
 * next shift and contact details. Search by name; tap a row to see the rest.
 */
export function ParticipantsScreen({ search: initial }: { search?: string }) {
  const { token } = useSession();
  const { pop } = useNavigation();
  const [items, setItems] = useState<ParticipantSummary[] | null>(null);
  const [error, setError] = useState("");
  const [search, setSearch] = useState(initial ?? "");
  const [open, setOpen] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try { setItems(await teamApi.participants(token)); setError(""); }
    catch (cause) { setError(errorMessage(cause, "Couldn't load participants.")); }
  }, [token]);
  useEffect(() => { void load(); }, [load]);

  const shown = useMemo(() => {
    const term = search.trim().toLowerCase();
    const rank = (item: ParticipantSummary) => (item.status === "active" ? 0 : item.status === "intake" ? 1 : 2);
    return (items ?? []).filter((item) => !term || `${item.firstName} ${item.lastName} ${item.preferredName ?? ""} ${item.ndisNumber ?? ""}`.toLowerCase().includes(term))
      .sort((a, b) => rank(a) - rank(b) || `${a.firstName} ${a.lastName}`.localeCompare(`${b.firstName} ${b.lastName}`));
  }, [items, search]);
  useEffect(() => { if (initial && shown.length === 1) setOpen(shown[0]!.id); }, [initial, shown]);

  return <View style={styles.page}>
    <Header title="Participants" onBack={pop} />
    {items === null ? <View style={styles.content}>{error ? <EmptyState icon="cloud-offline-outline" title="Couldn't load participants" message={error}><Button label="Try again" icon="refresh" size="md" variant="secondary" onPress={load} /></EmptyState> : <ListSkeleton count={5} lines={2} />}</View>
      : <FlatList data={shown} keyExtractor={(item) => item.id} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled"
        ListHeaderComponent={<View style={styles.header}><SearchField value={search} onChangeText={setSearch} placeholder="Search by name or NDIS number" /></View>}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} tintColor={colors.brand} colors={[colors.brand]} />}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        renderItem={({ item, index }) => {
          const status = statusLabel[item.status];
          const showing = open === item.id;
          const name = `${item.preferredName ?? item.firstName} ${item.lastName}`;
          return <FadeIn index={index}>
            <Pressy accessibilityRole="button" accessibilityLabel={`${name}, ${status.label}${item.criticalAlerts.length ? `, ${item.criticalAlerts.length} alerts` : ""}`} accessibilityState={{ expanded: showing }}
              onPress={() => setOpen(showing ? null : item.id)} scaleTo={0.99} style={styles.card}>
              <View style={styles.row}>
                <Avatar first={item.preferredName ?? item.firstName} last={item.lastName} />
                <View style={styles.fill}>
                  <Text style={styles.name} numberOfLines={1}>{name}</Text>
                  <Text style={type.small} numberOfLines={1}>{item.nextShiftAt ? `Next shift ${formatDayShort(item.nextShiftAt)}, ${formatTime(item.nextShiftAt)}` : "No shift booked"}</Text>
                </View>
                {item.criticalAlerts.length ? <Icon name="warning" size={18} color={colors.danger} /> : null}
                <Badge label={status.label} tone={status.tone} />
              </View>
              {showing ? <View style={styles.more}>
                {item.criticalAlerts.length ? <View style={styles.alerts}>{item.criticalAlerts.map((alert) => <View key={alert} style={styles.alert}><Icon name="warning" size={14} color={colors.danger} /><Text style={styles.alertText}>{alert}</Text></View>)}</View> : null}
                {item.preferredName && item.preferredName !== item.firstName ? <Text style={type.small}>Legal name: {item.firstName} {item.lastName}</Text> : null}
                {item.ndisNumber ? <Text style={type.small} selectable>NDIS number: {item.ndisNumber}</Text> : null}
                {item.currentPlan ? <Text style={type.small}>Plan: {formatDate(item.currentPlan.startsOn)} to {formatDate(item.currentPlan.endsOn)} · {item.currentPlan.management.replace(/_/g, " ")}-managed</Text> : null}
                {item.phone ? <Text style={type.small} selectable>Phone: {item.phone}</Text> : null}
                {item.email ? <Text style={type.small} selectable>Email: {item.email}</Text> : null}
                <ContactButtons name={item.preferredName ?? item.firstName} phone={item.phone} email={item.email} />
                <Text style={styles.web}>Their full record, plan and documents are on the web.</Text>
              </View> : null}
            </Pressy>
          </FadeIn>;
        }}
        ListEmptyComponent={<EmptyState icon="heart-outline" title={search ? "Nobody matches" : "No participants yet"} message={search ? `No participant matches “${search.trim()}”.` : "Participants added on the web appear here."} />}
      />}
  </View>;
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: space.xl, paddingBottom: 48 },
  header: { paddingBottom: space.md },
  separator: { height: space.sm },
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: space.md, borderWidth: 1, borderColor: colors.border, gap: space.md },
  row: { flexDirection: "row", alignItems: "center", gap: space.md },
  fill: { flex: 1, gap: 2 },
  name: { fontSize: 15.5, fontWeight: "700", color: colors.ink },
  more: { gap: 6 },
  alerts: { gap: 4 },
  alert: { flexDirection: "row", alignItems: "flex-start", gap: 6, backgroundColor: colors.dangerSoft, borderRadius: radius.sm, padding: space.sm },
  alertText: { flex: 1, fontSize: 13, fontWeight: "700", color: colors.danger },
  web: { fontSize: 12, color: colors.subtle },
});
