import { useCallback, useEffect, useMemo, useState } from "react";
import { FlatList, RefreshControl, StyleSheet, Text, View } from "react-native";
import { errorMessage, teamApi, type RosterShift } from "../api";
import { useNavigation, useSession } from "../app-context";
import { ShiftStatusBadge } from "../components/Badge";
import { Banner } from "../components/Banner";
import { Button } from "../components/Button";
import { EmptyState } from "../components/EmptyState";
import { FadeIn } from "../components/FadeIn";
import { Header, TabTitle } from "../components/Header";
import { Icon } from "../components/Icon";
import { Avatar, Stat } from "../components/Kit";
import { Pressy } from "../components/Pressy";
import { ListSkeleton } from "../components/Skeleton";
import { calendarDate, formatDay, formatTimeRange, isoDay } from "../format";
import { colors, radius, space, type } from "../theme";
import { useWork } from "../work";

type Filter = "all" | "open" | "now";

/** Everyone's shifts on one day: who is working, who is on now, and which shifts still need someone. */
export function RosterDayScreen({ day: initial, pushed }: { day?: string; pushed?: boolean }) {
  const { token } = useSession();
  const { pop, push } = useNavigation();
  const { can } = useWork();
  const [day, setDay] = useState(initial ?? isoDay(new Date()));
  const [shifts, setShifts] = useState<RosterShift[] | null>(null);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [refreshing, setRefreshing] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);

  const load = useCallback(async () => {
    const start = calendarDate(day);
    const end = new Date(start); end.setDate(end.getDate() + 1);
    try {
      const rows = await teamApi.roster(token, start, end);
      setShifts(rows.filter((shift) => shift.status !== "cancelled").sort((a, b) => a.startsAt.localeCompare(b.startsAt))); setError("");
    } catch (cause) { setError(errorMessage(cause, "Couldn't load the roster.")); }
  }, [day, token]);
  useEffect(() => { setShifts(null); void load(); }, [load]);

  const move = (days: number) => { const next = calendarDate(day); next.setDate(next.getDate() + days); setDay(isoDay(next)); setExpanded(null); };
  const isOpen = (shift: RosterShift) => !shift.employeeId && (shift.status === "published" || shift.status === "draft");
  const counts = useMemo(() => ({ all: shifts?.length ?? 0, open: shifts?.filter(isOpen).length ?? 0, now: shifts?.filter((shift) => shift.status === "in_progress").length ?? 0 }), [shifts]);
  const shown = (shifts ?? []).filter((shift) => filter === "all" || (filter === "open" ? isOpen(shift) : shift.status === "in_progress"));
  const today = day === isoDay(new Date());

  const header = <View style={styles.header}>
    {pushed ? null : <TabTitle eyebrow="Everyone's shifts" title="Roster" />}
    <View style={styles.dayRow}>
      <Pressy accessibilityRole="button" accessibilityLabel="Previous day" onPress={() => move(-1)} hitSlop={8} scaleTo={0.9} style={styles.arrow}><Icon name="chevron-back" size={20} color={colors.ink} /></Pressy>
      <View style={styles.dayText}><Text style={type.heading}>{today ? "Today" : formatDay(`${day}T12:00:00`)}</Text>{today ? <Text style={type.small}>{formatDay(`${day}T12:00:00`)}</Text> : null}</View>
      <Pressy accessibilityRole="button" accessibilityLabel="Next day" onPress={() => move(1)} hitSlop={8} scaleTo={0.9} style={styles.arrow}><Icon name="chevron-forward" size={20} color={colors.ink} /></Pressy>
    </View>
    {!today ? <Button label="Back to today" size="sm" variant="ghost" onPress={() => setDay(isoDay(new Date()))} /> : null}
    <View style={styles.stats}>
      <Stat value={counts.all} label="Shifts" onPress={() => setFilter("all")} />
      <Stat value={counts.now} label="Working now" tone="brand" onPress={() => setFilter("now")} />
      <Stat value={counts.open} label="Need someone" tone={counts.open ? "danger" : undefined} onPress={() => setFilter("open")} />
    </View>
    {filter !== "all" ? <Button label={`Showing ${filter === "open" ? "shifts that need someone" : "who's working now"} · show all`} size="sm" variant="secondary" onPress={() => setFilter("all")} /> : null}
    {error && shifts ? <Banner tone="danger" message={error} /> : null}
  </View>;

  return <View style={styles.page}>
    {pushed ? <Header title="Roster" onBack={pop} /> : null}
    {shifts === null ? <View style={styles.content}>{header}{error ? <EmptyState icon="cloud-offline-outline" title="Couldn't load the roster" message={error}><Button label="Try again" icon="refresh" size="md" variant="secondary" onPress={load} /></EmptyState> : <ListSkeleton count={4} />}</View>
      : <FlatList data={shown} keyExtractor={(item) => item.id} contentContainerStyle={styles.content} ListHeaderComponent={header}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} tintColor={colors.brand} colors={[colors.brand]} />}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        renderItem={({ item, index }) => {
          const open = isOpen(item);
          const showing = expanded === item.id;
          return <FadeIn index={index}>
            <Pressy accessibilityRole="button" accessibilityLabel={`${formatTimeRange(item.startsAt, item.endsAt)}, ${item.participantName}, ${open ? "needs a worker" : item.workerName ?? "assigned"}`}
              accessibilityHint={open && can.fillsShifts ? "Find someone for this shift" : "Shows more"}
              onPress={() => open && can.fillsShifts ? push({ name: "fill-shift", shiftId: item.id, shift: item, onFilled: () => void load() }) : setExpanded(showing ? null : item.id)}
              scaleTo={0.98} style={[styles.card, open && styles.openCard]}>
              <View style={styles.time}><Text style={styles.timeText}>{formatTimeRange(item.startsAt, item.endsAt).replace(" – ", "\n")}</Text></View>
              <View style={styles.fill}>
                <Text style={styles.title} numberOfLines={1}>{item.participantName}</Text>
                <View style={styles.worker}>
                  {open ? <><Icon name="person-add-outline" size={14} color={colors.danger} /><Text style={styles.openText}>{can.fillsShifts ? "Needs someone · tap to fill" : "Needs someone"}</Text></>
                    : <><Avatar first={item.workerName?.split(" ")[0]} last={item.workerName?.split(" ")[1]} size={20} /><Text style={type.small} numberOfLines={1}>{item.workerName}</Text></>}
                </View>
                {showing ? <View style={styles.more}>
                  {item.location ? <Text style={type.small}>Where: {item.location}</Text> : null}
                  {item.notes ? <Text style={type.small}>Notes: {item.notes}</Text> : null}
                  {item.scheduleId ? <Text style={type.small}>Made from a repeating schedule</Text> : null}
                </View> : null}
              </View>
              <ShiftStatusBadge status={item.status} />
            </Pressy>
          </FadeIn>;
        }}
        ListEmptyComponent={<EmptyState icon="calendar-clear-outline" title={filter === "all" ? "No shifts this day" : "None right now"} message={filter === "all" ? "Shifts built on the web, or by the roster bot, appear here." : "Pick another view above."} />}
      />}
  </View>;
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: space.xl, paddingBottom: 48 },
  header: { gap: space.md, paddingBottom: space.md },
  dayRow: { flexDirection: "row", alignItems: "center", gap: space.md },
  dayText: { flex: 1, alignItems: "center" },
  arrow: { width: 42, height: 42, borderRadius: 21, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, alignItems: "center", justifyContent: "center" },
  stats: { flexDirection: "row", gap: space.md },
  separator: { height: space.sm },
  card: { flexDirection: "row", alignItems: "center", gap: space.md, backgroundColor: colors.surface, borderRadius: radius.lg, padding: space.md, borderWidth: 1, borderColor: colors.border },
  openCard: { borderColor: "#f3c1c1", backgroundColor: "#fffafa" },
  time: { width: 70 },
  timeText: { fontSize: 13, fontWeight: "800", color: colors.ink, lineHeight: 18 },
  fill: { flex: 1, gap: 4 },
  title: { fontSize: 15.5, fontWeight: "700", color: colors.ink },
  worker: { flexDirection: "row", alignItems: "center", gap: 6 },
  openText: { fontSize: 13, fontWeight: "700", color: colors.danger },
  more: { gap: 2, marginTop: 4 },
});
