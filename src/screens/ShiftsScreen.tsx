import { useMemo, useState } from "react";
import { RefreshControl, SectionList, StyleSheet, Text, View } from "react-native";
import type { Shift } from "../api";
import { useNavigation, useSession } from "../app-context";
import { Banner } from "../components/Banner";
import { BusinessChip, BusinessSheet } from "../components/Businesses";
import { Button } from "../components/Button";
import { EmptyState } from "../components/EmptyState";
import { FadeIn } from "../components/FadeIn";
import { TabTitle } from "../components/Header";
import { Icon } from "../components/Icon";
import { Pressy } from "../components/Pressy";
import { PulseDot } from "../components/PulseDot";
import { ShiftCard } from "../components/ShiftCard";
import { ListSkeleton } from "../components/Skeleton";
import { formatTime, startOfDay } from "../format";
import { colors, radius, space, type } from "../theme";

function greeting(now = new Date()) {
  const hour = now.getHours();
  return hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
}

export function groupShifts(shifts: Shift[], now = new Date()) {
  const todayStart = startOfDay(now);
  const tomorrowStart = todayStart + 86_400_000;
  const at = (shift: Shift) => new Date(shift.startsAt).getTime();
  const today = shifts.filter((shift) => shift.status === "in_progress" || (at(shift) >= todayStart && at(shift) < tomorrowStart)).sort((a, b) => at(a) - at(b));
  const upcoming = shifts.filter((shift) => shift.status !== "in_progress" && at(shift) >= tomorrowStart).sort((a, b) => at(a) - at(b));
  const recent = shifts.filter((shift) => shift.status !== "in_progress" && at(shift) < todayStart).sort((a, b) => at(b) - at(a));
  return [
    { key: "today", title: "Today", data: today },
    { key: "upcoming", title: "Upcoming", data: upcoming },
    { key: "recent", title: "Recent", data: recent },
  ].filter((section) => section.data.length > 0);
}

function ClockedInHero({ shift, onPress }: { shift: Shift; onPress: () => void }) {
  return <FadeIn>
    <Pressy accessibilityRole="button" accessibilityLabel={`You're clocked in with ${shift.participantName}. Open shift.`} onPress={onPress} style={styles.hero}>
      <View style={styles.heroTop}>
        <PulseDot color={colors.white} size={9} />
        <Text style={styles.heroEyebrow}>CLOCKED IN{shift.clockedInAt ? ` · SINCE ${formatTime(shift.clockedInAt).toUpperCase()}` : ""}</Text>
      </View>
      <Text style={styles.heroTitle} numberOfLines={1}>{shift.participantName}</Text>
      <Text style={styles.heroBody}>Ends {formatTime(shift.endsAt)} · add notes as you go, then clock out.</Text>
      <View style={styles.heroAction}><Text style={styles.heroActionText}>Open shift</Text><Icon name="arrow-forward" size={16} color={colors.primaryText} /></View>
    </Pressy>
  </FadeIn>;
}

export function ShiftsScreen() {
  const { principal, shifts, shiftsState, shiftsError, refreshShifts } = useSession();
  const { push } = useNavigation();
  const [refreshing, setRefreshing] = useState(false);
  const [businessesOpen, setBusinessesOpen] = useState(false);
  const sections = useMemo(() => groupShifts(shifts), [shifts]);
  const live = shifts.find((shift) => shift.status === "in_progress");

  async function onRefresh() {
    setRefreshing(true);
    try { await refreshShifts(); } finally { setRefreshing(false); }
  }

  const header = <View style={styles.header}>
    <View style={styles.chipRow}><BusinessChip onPress={() => setBusinessesOpen(true)} /></View>
    <TabTitle title={`${greeting()}, ${principal.firstName}`} />
    <BusinessSheet visible={businessesOpen} onClose={() => setBusinessesOpen(false)} />
    {shiftsError && shiftsState !== "loading" ? <Banner tone="danger" title="Couldn't refresh your shifts" message={shiftsError} /> : null}
    {live ? <ClockedInHero shift={live} onPress={() => push({ name: "shift", shiftId: live.id })} /> : null}
  </View>;

  if (shiftsState === "loading" && shifts.length === 0) {
    return <View style={styles.page}>{header}<View style={styles.pad}><ListSkeleton count={4} /></View></View>;
  }

  return <SectionList
    style={styles.page}
    contentContainerStyle={styles.list}
    sections={sections}
    keyExtractor={(item) => item.id}
    stickySectionHeadersEnabled={false}
    ListHeaderComponent={header}
    refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.brand} colors={[colors.brand]} />}
    renderSectionHeader={({ section }) => <View style={styles.sectionHeader}>
      <Text style={type.heading}>{section.title}</Text>
      <View style={styles.count}><Text style={styles.countText}>{section.data.length}</Text></View>
    </View>}
    renderItem={({ item, index }) => <FadeIn index={index} style={styles.item}><ShiftCard shift={item} onPress={() => push({ name: "shift", shiftId: item.id })} /></FadeIn>}
    ListEmptyComponent={shiftsState === "error" ? <EmptyState icon="cloud-offline-outline" title="Can't load your shifts" message="Check your connection, then try again.">
      <Button label="Try again" icon="refresh" size="md" variant="secondary" onPress={onRefresh} />
    </EmptyState> : <EmptyState icon="calendar-clear-outline" title="No shifts yet" message="Shifts your coordinator assigns to you will appear here. Pull down to refresh." />}
  />;
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  pad: { paddingHorizontal: space.xl },
  list: { paddingHorizontal: space.xl, paddingBottom: 40 },
  header: { gap: space.lg, paddingBottom: space.sm },
  chipRow: { paddingTop: space.md, marginBottom: -space.md },
  sectionHeader: { flexDirection: "row", alignItems: "center", gap: space.sm, marginTop: space.lg, marginBottom: space.md },
  count: { minWidth: 24, height: 22, borderRadius: radius.pill, backgroundColor: colors.primaryTint, paddingHorizontal: 7, alignItems: "center", justifyContent: "center" },
  countText: { fontSize: 12, fontWeight: "800", color: colors.primaryText },
  item: { marginBottom: space.md },
  hero: { backgroundColor: colors.brand, borderRadius: radius.xl, padding: space.xl, gap: 6, shadowColor: colors.primary, shadowOpacity: 0.3, shadowRadius: 16, shadowOffset: { width: 0, height: 8 }, elevation: 4 },
  heroTop: { flexDirection: "row", alignItems: "center", gap: 10 },
  heroEyebrow: { color: colors.white, fontSize: 11, fontWeight: "800", letterSpacing: 1.1 },
  heroTitle: { color: colors.white, fontSize: 24, fontWeight: "800", letterSpacing: -0.5 },
  heroBody: { color: "#fff3ea", fontSize: 14, lineHeight: 20 },
  heroAction: { flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start", backgroundColor: colors.white, borderRadius: radius.pill, paddingHorizontal: 14, paddingVertical: 8, marginTop: space.sm },
  heroActionText: { color: colors.primaryText, fontWeight: "800", fontSize: 14 },
});
