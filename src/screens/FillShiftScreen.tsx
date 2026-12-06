import { useCallback, useEffect, useState } from "react";
import { Alert, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { errorMessage, teamApi, type MatchResult, type RosterShift, type ShiftOffer, type WorkerMatch } from "../api";
import { useNavigation, useSession } from "../app-context";
import { Badge } from "../components/Badge";
import { Banner } from "../components/Banner";
import { Button } from "../components/Button";
import { Card } from "../components/Card";
import { EmptyState } from "../components/EmptyState";
import { FadeIn } from "../components/FadeIn";
import { Header } from "../components/Header";
import { Avatar } from "../components/Kit";
import { Pressy } from "../components/Pressy";
import { ListSkeleton } from "../components/Skeleton";
import { formatDayShort, formatDuration, formatTimeRange } from "../format";
import { colors, space, type } from "../theme";

/**
 * Find someone for a shift without a worker. Suggestions come from the same matching the roster bot and the web use
 * (free, available, under their weekly hours, and people who know the participant first). Offer it to one or more
 * people to accept in their app, or assign it straight away.
 */
export function FillShiftScreen({ shiftId, initial, onFilled }: { shiftId: string; initial?: RosterShift; onFilled?: () => void }) {
  const { token, announce } = useSession();
  const { pop } = useNavigation();
  const [result, setResult] = useState<MatchResult | null>(null);
  const [offers, setOffers] = useState<ShiftOffer[]>([]);
  const [error, setError] = useState("");
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState("");
  const [showSkipped, setShowSkipped] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const [matches, made] = await Promise.all([teamApi.matches(token, shiftId), teamApi.offersFor(token, shiftId).catch(() => [] as ShiftOffer[])]);
      setResult(matches); setOffers(made); setError("");
    } catch (cause) { setError(errorMessage(cause, "Couldn't find suggestions for this shift.")); }
  }, [shiftId, token]);
  useEffect(() => { void load(); }, [load]);

  const offeredTo = (match: WorkerMatch) => offers.find((offer) => offer.employeeId === match.id && offer.status === "pending");

  async function offer(match: WorkerMatch) {
    setBusy(`offer-${match.id}`); setProblem("");
    try {
      const made = await teamApi.offer(token, shiftId, match.id);
      setOffers((current) => [made, ...current]);
      announce(`Offered to ${match.firstName}. They'll get it in their app and by email.`);
    } catch (cause) { setProblem(errorMessage(cause, `Couldn't offer it to ${match.firstName}.`)); }
    finally { setBusy(""); }
  }

  async function assign(match: WorkerMatch) {
    setBusy(`assign-${match.id}`); setProblem("");
    try {
      await teamApi.assign(token, shiftId, match.id);
      announce(`${match.firstName} is on the shift${initial ? ` with ${initial.participantName}` : ""}.`);
      onFilled?.();
      pop();
    } catch (cause) { setProblem(errorMessage(cause, `Couldn't put ${match.firstName} on this shift.`)); setBusy(""); }
  }
  const confirmAssign = (match: WorkerMatch) => Alert.alert(`Put ${match.firstName} on this shift?`, "They're assigned straight away and see it in their app. Offer it instead if you'd like them to say yes first.", [
    { text: "Cancel", style: "cancel" }, { text: "Assign", onPress: () => void assign(match) },
  ]);

  return <View style={styles.page}>
    <Header title="Fill a shift" onBack={pop} />
    <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} tintColor={colors.brand} colors={[colors.brand]} />}>
      {initial ? <FadeIn><Card>
        <Text style={type.eyebrow}>Needs someone</Text>
        <Text style={type.title}>{initial.participantName}</Text>
        <Text style={type.body}>{formatDayShort(initial.startsAt)} · {formatTimeRange(initial.startsAt, initial.endsAt)} ({formatDuration(initial.startsAt, initial.endsAt)})</Text>
        {initial.location ? <Text style={type.small}>{initial.location}</Text> : null}
        {initial.status === "draft" ? <Banner tone="info" message="This shift is still a draft. Publish it on the web so the worker sees it once assigned." /> : null}
      </Card></FadeIn> : null}

      {problem ? <Banner tone="danger" message={problem} /> : null}

      {offers.length ? <Card>
        <Text style={type.label}>Offered so far</Text>
        {offers.map((item) => <View key={item.id} style={styles.offerRow}>
          <Text style={[type.body, styles.fill]} numberOfLines={1}>{item.workerName}</Text>
          <Badge label={item.status === "pending" ? "Waiting" : item.status === "accepted" ? "Took it" : item.status === "declined" ? "Said no" : item.status} tone={item.status === "pending" ? "info" : item.status === "accepted" ? "success" : "neutral"} />
        </View>)}
      </Card> : null}

      <Text style={type.heading}>Suggested</Text>
      {result === null ? (error ? <EmptyState icon="alert-circle-outline" title="Couldn't load suggestions" message={error}><Button label="Try again" icon="refresh" size="md" variant="secondary" onPress={load} /></EmptyState> : <ListSkeleton count={3} lines={2} />)
        : result.matches.length === 0 ? <EmptyState icon="people-outline" title="Nobody is free" message="Everyone is busy, away, outside their hours or at their weekly limit. See why below, or change the shift on the web." />
        : result.matches.map((match, index) => {
          const offered = offeredTo(match);
          return <FadeIn key={match.id} index={index}><Card>
            <View style={styles.matchTop}>
              <Avatar first={match.firstName} last={match.name.split(" ").slice(-1)[0]} />
              <View style={styles.fill}>
                <Text style={type.heading} numberOfLines={1}>{match.name}</Text>
                <Text style={type.small}>{match.why}</Text>
              </View>
            </View>
            <View style={styles.badges}>
              {match.supportedBefore ? <Badge label={`Knows them · ${match.supportedBefore} ${match.supportedBefore === 1 ? "shift" : "shifts"}`} tone="success" icon="heart" /> : null}
              <Badge label={`${Math.round(match.hours * 10) / 10} h this week`} tone="neutral" icon="time-outline" />
              {match.availabilitySet ? <Badge label="Hours set" tone="info" icon="checkmark-circle" /> : null}
            </View>
            <View style={styles.actions}>
              <Button label={offered ? "Offered" : "Offer"} icon={offered ? "checkmark" : "paper-plane-outline"} size="md" variant="secondary" style={styles.fill}
                disabled={Boolean(offered) || Boolean(busy)} loading={busy === `offer-${match.id}`} onPress={() => void offer(match)} />
              <Button label="Assign" icon="person-add" size="md" style={styles.fill} disabled={Boolean(busy)} loading={busy === `assign-${match.id}`} onPress={() => confirmAssign(match)} />
            </View>
          </Card></FadeIn>;
        })}

      {result?.skipped.length ? <Pressy accessibilityRole="button" accessibilityLabel={showSkipped ? "Hide who isn't suggested" : "Show who isn't suggested and why"} onPress={() => setShowSkipped((value) => !value)} scaleTo={0.98}>
        <Text style={styles.toggle}>{showSkipped ? "Hide" : "Show"} {result.skipped.length} not suggested, and why</Text>
      </Pressy> : null}
      {showSkipped && result ? <Card>{result.skipped.map((item) => <View key={item.id} style={styles.skipRow}><Text style={[type.body, styles.fill]} numberOfLines={1}>{item.name}</Text><Text style={[type.small, styles.reason]} numberOfLines={2}>{item.reason}</Text></View>)}</Card> : null}
    </ScrollView>
  </View>;
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  content: { padding: space.xl, paddingTop: space.sm, gap: space.md, paddingBottom: 56 },
  fill: { flex: 1 },
  matchTop: { flexDirection: "row", alignItems: "center", gap: space.md },
  badges: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  actions: { flexDirection: "row", gap: space.sm },
  offerRow: { flexDirection: "row", alignItems: "center", gap: space.md },
  toggle: { fontSize: 14, fontWeight: "800", color: colors.primaryText, textAlign: "center", paddingVertical: space.sm },
  skipRow: { flexDirection: "row", alignItems: "center", gap: space.md },
  reason: { flex: 1.3, textAlign: "right" },
});
