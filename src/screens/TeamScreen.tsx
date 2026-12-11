import { useCallback, useEffect, useMemo, useState } from "react";
import { FlatList, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { errorMessage, teamApi, type StaffMember } from "../api";
import { useNavigation, useSession } from "../app-context";
import { Badge, type Tone } from "../components/Badge";
import { Banner } from "../components/Banner";
import { Button } from "../components/Button";
import { Card } from "../components/Card";
import { Chip } from "../components/Chip";
import { EmptyState } from "../components/EmptyState";
import { FadeIn } from "../components/FadeIn";
import { Header, TabTitle } from "../components/Header";
import { Icon } from "../components/Icon";
import { Avatar, ContactButtons, SearchField } from "../components/Kit";
import { Pressy } from "../components/Pressy";
import { ListSkeleton } from "../components/Skeleton";
import { colors, radius, space, type } from "../theme";
import { useWork } from "../work";

const statusLabel: Record<StaffMember["status"], { label: string; tone: Tone }> = {
  active: { label: "Active", tone: "success" }, onboarding: { label: "Starting", tone: "info" }, inactive: { label: "Inactive", tone: "neutral" }, terminated: { label: "Left", tone: "neutral" },
};
type Filter = "current" | "starting" | "all";

/** Everyone on the team, searchable, with one tap to call, text or email them. */
export function TeamScreen({ pushed }: { pushed?: boolean }) {
  const { token } = useSession();
  const { pop, push } = useNavigation();
  const { can } = useWork();
  const [people, setPeople] = useState<StaffMember[] | null>(null);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("current");
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try { setPeople(await teamApi.staff(token)); setError(""); }
    catch (cause) { setError(errorMessage(cause, "Couldn't load the team.")); }
  }, [token]);
  useEffect(() => { void load(); }, [load]);

  const shown = useMemo(() => {
    const term = search.trim().toLowerCase();
    return (people ?? [])
      .filter((person) => filter === "all" || (filter === "starting" ? person.status === "onboarding" : person.status === "active" || person.status === "onboarding"))
      .filter((person) => !term || `${person.firstName} ${person.lastName} ${person.jobTitle} ${person.email}`.toLowerCase().includes(term))
      .sort((a, b) => `${a.firstName} ${a.lastName}`.localeCompare(`${b.firstName} ${b.lastName}`));
  }, [filter, people, search]);
  const starting = people?.filter((person) => person.status === "onboarding").length ?? 0;

  const header = <View style={styles.header}>
    {pushed ? null : <TabTitle eyebrow={`${people?.filter((person) => person.status === "active").length ?? "…"} people working`} title="Team" />}
    <SearchField value={search} onChangeText={setSearch} placeholder="Search by name or job" />
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
      <Chip label="Current" selected={filter === "current"} onPress={() => setFilter("current")} />
      <Chip label="Starting" count={starting} selected={filter === "starting"} onPress={() => setFilter("starting")} />
      <Chip label="Everyone" selected={filter === "all"} onPress={() => setFilter("all")} />
    </ScrollView>
    {can.seesParticipants ? <Pressy accessibilityRole="button" accessibilityLabel="Participants" onPress={() => push({ name: "participants" })} scaleTo={0.98} style={styles.link}>
      <View style={styles.linkIcon}><Icon name="heart-outline" size={18} color={colors.primaryText} /></View>
      <View style={styles.fill}><Text style={styles.linkTitle}>Participants</Text><Text style={type.small}>Contacts, alerts and next shifts</Text></View>
      <Icon name="chevron-forward" size={18} color={colors.subtle} />
    </Pressy> : null}
    {can.addsWorkers ? <Pressy accessibilityRole="button" accessibilityLabel="Add a worker by code" onPress={() => push({ name: "add-worker", onAdded: () => void load() })} scaleTo={0.98} style={styles.link}>
      <View style={styles.linkIcon}><Icon name="key-outline" size={18} color={colors.primaryText} /></View>
      <View style={styles.fill}><Text style={styles.linkTitle}>Add a worker by code</Text><Text style={type.small}>For someone already on VivaWorkbench with another business</Text></View>
      <Icon name="chevron-forward" size={18} color={colors.subtle} />
    </Pressy> : null}
    {error && people ? <Banner tone="danger" message={error} /> : null}
  </View>;

  return <View style={styles.page}>
    {pushed ? <Header title="Team" onBack={pop} /> : null}
    {people === null ? <View style={styles.content}>{header}{error ? <EmptyState icon="cloud-offline-outline" title="Couldn't load the team" message={error}><Button label="Try again" icon="refresh" size="md" variant="secondary" onPress={load} /></EmptyState> : <ListSkeleton count={5} lines={2} />}</View>
      : <FlatList data={shown} keyExtractor={(item) => item.id} contentContainerStyle={styles.content} ListHeaderComponent={header} keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} tintColor={colors.brand} colors={[colors.brand]} />}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        renderItem={({ item, index }) => <FadeIn index={index}>
          <Pressy accessibilityRole="button" accessibilityLabel={`${item.firstName} ${item.lastName}, ${item.jobTitle}`} onPress={() => push({ name: "person", person: item })} scaleTo={0.98} style={styles.row}>
            <Avatar first={item.firstName} last={item.lastName} />
            <View style={styles.fill}>
              <Text style={styles.name} numberOfLines={1}>{item.firstName} {item.lastName}</Text>
              <Text style={type.small} numberOfLines={1}>{item.jobTitle}{item.status !== "active" ? ` · ${statusLabel[item.status].label}` : ""}</Text>
            </View>
            <ContactButtons name={item.firstName} phone={item.phone} email={item.email} />
          </Pressy>
        </FadeIn>}
        ListEmptyComponent={<EmptyState icon="people-outline" title={search ? "Nobody matches" : "Nobody here yet"} message={search ? `No one on the team matches “${search.trim()}”.` : "People added on the web appear here."} />}
      />}
  </View>;
}

/** One team member: who they are and how to reach them. */
export function PersonScreen({ person }: { person: StaffMember }) {
  const { pop } = useNavigation();
  const status = statusLabel[person.status];
  return <View style={styles.page}>
    <Header title="Team member" onBack={pop} />
    <ScrollView contentContainerStyle={styles.content}>
      <FadeIn style={styles.identity}>
        <Avatar first={person.firstName} last={person.lastName} size={84} tone="brand" />
        <Text style={type.title}>{person.firstName} {person.lastName}</Text>
        <Text style={type.small}>{person.jobTitle} · {person.employmentType}</Text>
        <Badge label={status.label} tone={status.tone} />
      </FadeIn>
      <FadeIn index={1}><ContactButtons name={person.firstName} phone={person.phone} email={person.email} style={styles.bigContacts} /></FadeIn>
      <FadeIn index={2}>
        <Card>
          <View style={styles.fact}><Text style={styles.factLabel}>Phone</Text><Text style={type.body} selectable>{person.phone ?? "Not recorded"}</Text></View>
          <View style={styles.fact}><Text style={styles.factLabel}>Email</Text><Text style={type.body} selectable>{person.email}</Text></View>
        </Card>
      </FadeIn>
      {!person.phone ? <Banner tone="info" message="Add their phone number on the web (Workforce) to call or text them from here." /> : null}
    </ScrollView>
  </View>;
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: space.xl, paddingBottom: 48, gap: space.md },
  header: { gap: space.md, paddingBottom: space.sm },
  chips: { gap: space.sm },
  fill: { flex: 1, gap: 2 },
  row: { flexDirection: "row", alignItems: "center", gap: space.md, backgroundColor: colors.surface, borderRadius: radius.lg, padding: space.md, borderWidth: 1, borderColor: colors.border },
  separator: { height: space.sm },
  name: { fontSize: 15.5, fontWeight: "700", color: colors.ink },
  link: { flexDirection: "row", alignItems: "center", gap: space.md, backgroundColor: colors.surface, borderRadius: radius.lg, padding: space.lg, borderWidth: 1, borderColor: colors.border },
  linkIcon: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center" },
  linkTitle: { fontSize: 15, fontWeight: "700", color: colors.ink },
  identity: { alignItems: "center", gap: space.sm, paddingVertical: space.md },
  bigContacts: { justifyContent: "center", gap: space.lg },
  fact: { gap: 3 },
  factLabel: { fontSize: 12, fontWeight: "700", color: colors.muted },
});
