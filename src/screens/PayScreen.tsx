import { useCallback, useEffect, useMemo, useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { errorMessage, workerApi, type PaySummary, type PayslipSummary, type TimesheetLine, type TimesheetState, type Timesheets } from "../api";
import { useNavigation, useSession } from "../app-context";
import { Banner } from "../components/Banner";
import { Button } from "../components/Button";
import { cardStyle } from "../components/Card";
import { EmptyState } from "../components/EmptyState";
import { FadeIn } from "../components/FadeIn";
import { TabTitle } from "../components/Header";
import { Icon } from "../components/Icon";
import { Pressy } from "../components/Pressy";
import { ListSkeleton, Skeleton } from "../components/Skeleton";
import { claimsSummary } from "./ClaimsScreen";
import { formatDate, formatHours, formatMoney, formatPeriod, formatTime, isoDay, weekStart } from "../format";
import { colors, radius, space, type } from "../theme";

/** Where a timesheet line is up to, as coloured words. */
export const timesheetState: Record<TimesheetState, { label: string; colour: string }> = {
  waiting: { label: "Waiting for approval", colour: colors.warning },
  approved: { label: "Approved", colour: colors.info },
  in_pay_run: { label: "In a pay run", colour: colors.primaryText },
  paid: { label: "Paid", colour: colors.success },
};
const stateText = (line: TimesheetLine) => line.state === "paid" && line.paymentDate ? `Paid on ${formatDate(line.paymentDate)}`
  : line.state === "in_pay_run" && line.paymentDate ? `In a pay run · paid ${formatDate(line.paymentDate)}` : timesheetState[line.state].label;

type Range = "4w" | "3m";
const ranges: Array<{ key: Range; label: string; days: number }> = [{ key: "4w", label: "Last 4 weeks", days: 27 }, { key: "3m", label: "Last 3 months", days: 91 }];

function Segmented<T extends string>({ value, options, onChange }: { value: T; options: Array<{ key: T; label: string }>; onChange: (value: T) => void }) {
  return <View style={styles.segmented} accessibilityRole="tablist">
    {options.map((option) => <Pressy key={option.key} accessibilityRole="tab" accessibilityState={{ selected: value === option.key }} onPress={() => onChange(option.key)} scaleTo={0.96}
      style={[styles.segment, value === option.key && styles.segmentOn]}>
      <Text style={[styles.segmentText, value === option.key && styles.segmentTextOn]}>{option.label}</Text>
    </Pressy>)}
  </View>;
}

function SummaryCards({ summary }: { summary: PaySummary }) {
  const { push } = useNavigation();
  const waiting = summary.notYetPaid?.waitingHours ?? 0;
  const approved = summary.notYetPaid?.approvedHours ?? 0;
  return <View style={styles.cards}>
    <FadeIn style={[styles.bigCard]}>
      <Text style={styles.bigEyebrow}>NOT PAID YET</Text>
      <Text style={styles.bigValue}>{formatHours(summary.notYetPaid?.hours ?? 0)}</Text>
      <View style={styles.split}>
        <Text style={styles.bigLine}><Text style={styles.bigStrong}>{formatHours(approved)}</Text> approved</Text>
        <Text style={styles.bigLine}><Text style={styles.bigStrong}>{formatHours(waiting)}</Text> waiting for approval</Text>
      </View>
      {summary.claims && (summary.claims.waiting || summary.claims.approved) ? <Text style={styles.bigNote}>Travel and expenses: {summary.claims.waiting ? `${summary.claims.waiting} waiting` : ""}{summary.claims.waiting && summary.claims.approved ? " · " : ""}{summary.claims.approved ? `${summary.claims.approved} approved to pay back` : ""}</Text> : null}
      {summary.hourlyRate ? <Text style={styles.bigNote}>About {formatMoney(Math.round((summary.notYetPaid?.hours ?? 0) * summary.hourlyRate * 100) / 100)} before tax, at {formatMoney(summary.hourlyRate)} an hour</Text> : null}
    </FadeIn>
    <View style={styles.pair}>
      <FadeIn index={1} style={[cardStyle, styles.small]}>
        <Icon name="calendar-outline" size={18} color={colors.primaryText} />
        <Text style={styles.smallLabel}>Next payment</Text>
        {summary.nextPayment ? <><Text style={styles.smallValue}>{formatDate(summary.nextPayment.date)}</Text><Text style={type.small}>{formatMoney(summary.nextPayment.gross)} gross</Text></> : <Text style={type.small}>Shows here once your business runs the next pay</Text>}
      </FadeIn>
      <FadeIn index={2} style={styles.flex}>
        <Pressy accessibilityRole="button" disabled={!summary.lastPayslip} onPress={() => summary.lastPayslip && push({ name: "payslip", payslipId: summary.lastPayslip.id })} scaleTo={0.97} style={[cardStyle, styles.small, styles.flex]}>
          <Icon name="receipt-outline" size={18} color={colors.success} />
          <Text style={styles.smallLabel}>Last payslip</Text>
          {summary.lastPayslip ? <><Text style={styles.smallValue}>{formatMoney(summary.lastPayslip.gross)}</Text><Text style={type.small}>{formatDate(summary.lastPayslip.date)} · open</Text></> : <Text style={type.small}>None yet</Text>}
        </Pressy>
      </FadeIn>
    </View>
  </View>;
}

function TimesheetList({ data }: { data: Timesheets }) {
  const { push } = useNavigation();
  const weeks = useMemo(() => {
    const groups = new Map<string, TimesheetLine[]>();
    for (const line of data.items) { const key = weekStart(line.date); groups.set(key, [...(groups.get(key) ?? []), line]); }
    return [...groups].map(([start, lines]) => ({ start, lines, hours: Math.round(lines.reduce((sum, line) => sum + line.hours, 0) * 100) / 100 }));
  }, [data.items]);
  if (!data.items.length) return <EmptyState icon="time-outline" title="No timesheets in this period" message="Each shift you finish becomes a timesheet line here, with where it is up to on its way to being paid." />;
  return <View style={styles.weeks}>
    <View style={[cardStyle, styles.totals]}>
      <View style={styles.total}><Text style={styles.totalValue}>{formatHours(data.totals.hours)}</Text><Text style={type.small}>Total</Text></View>
      {([["waiting", data.totals.waiting], ["approved", data.totals.approved], ["in_pay_run", data.totals.inPayRun], ["paid", data.totals.paid]] as Array<[TimesheetState, number]>).filter(([, hours]) => hours > 0).map(([state, hours]) =>
        <View key={state} style={styles.total}><Text style={[styles.totalValue, { color: timesheetState[state].colour }]}>{formatHours(hours)}</Text><Text style={type.small}>{timesheetState[state].label}</Text></View>)}
    </View>
    {weeks.map((week, index) => <FadeIn key={week.start} index={Math.min(index, 6)} style={styles.week}>
      <View style={styles.weekHead}><Text style={type.heading}>Week of {formatDate(week.start)}</Text><Text style={styles.weekHours}>{formatHours(week.hours)}</Text></View>
      <View style={[cardStyle, styles.weekCard]}>
        {week.lines.map((line, row) => {
          const clocked = Boolean(line.clockedIn && line.clockedOut);
          const claims = claimsSummary(line.claims ?? []);
          const attention = (line.claims ?? []).some((claim) => claim.status === "rejected" || claim.needsReceipt);
          return <Pressy key={line.shiftId} accessibilityRole="button" accessibilityLabel={`${formatDate(line.date)}, ${line.participant}, ${formatHours(line.hours)}, ${stateText(line)}${claims ? `, ${claims}` : ""}. Open travel and expenses`}
            onPress={() => push({ name: "claims", shiftId: line.shiftId, title: `${formatDate(line.date)} · ${line.participant}` })} scaleTo={0.99} style={[styles.line, row > 0 && styles.lineBorder]}>
            <View style={styles.fill}>
              <Text style={styles.lineDate}>{formatDate(line.date)}</Text>
              <Text style={styles.lineWho} numberOfLines={1}>{line.participant}</Text>
              <Text style={type.small}>{clocked ? `${formatTime(line.clockedIn!)} – ${formatTime(line.clockedOut!)} clocked` : `${formatTime(line.rosteredStart)} – ${formatTime(line.rosteredEnd)} rostered`}</Text>
              <Text style={[styles.state, { color: timesheetState[line.state].colour }]}>{stateText(line)}</Text>
              <View style={styles.claimLine}><Icon name="car-outline" size={14} color={attention ? colors.warning : colors.muted} /><Text style={[styles.claimText, attention && { color: colors.warning }]}>{claims || "Add travel or expenses"}</Text></View>
            </View>
            <Text style={styles.lineHours}>{formatHours(line.hours)}</Text>
          </Pressy>;
        })}
      </View>
    </FadeIn>)}
  </View>;
}

function PayslipList({ items }: { items: PayslipSummary[] }) {
  const { push } = useNavigation();
  if (!items.length) return <EmptyState icon="receipt-outline" title="No payslips yet" message="When your business finishes a pay run you're in, the payslip appears here." />;
  return <View style={styles.weeks}>
    {items.map((slip, index) => <FadeIn key={slip.id} index={Math.min(index, 8)}>
      <Pressy accessibilityRole="button" accessibilityLabel={`Payslip for ${formatPeriod(slip.periodStart, slip.periodEnd)}, ${formatMoney(slip.gross)}`} onPress={() => push({ name: "payslip", payslipId: slip.id })} scaleTo={0.98} style={[cardStyle, styles.slip]}>
        <View style={styles.slipIcon}><Icon name="receipt" size={20} color={colors.success} /></View>
        <View style={styles.fill}>
          <Text style={styles.lineWho}>{formatPeriod(slip.periodStart, slip.periodEnd)}</Text>
          <Text style={type.small}>Paid {formatDate(slip.paymentDate)} · {formatHours(slip.hours)}{slip.reimbursements ? ` · ${formatMoney(slip.reimbursements)} paid back` : ""}</Text>
        </View>
        <Text style={styles.slipAmount}>{formatMoney(slip.gross)}</Text>
        <Icon name="chevron-forward" size={18} color={colors.subtle} />
      </Pressy>
    </FadeIn>)}
  </View>;
}

/** Pay: what is not paid yet, timesheets for each shift, and payslips. */
export function PayScreen() {
  const { token, principal } = useSession();
  const [view, setView] = useState<"timesheets" | "payslips">("timesheets");
  const [range, setRange] = useState<Range>("4w");
  const [summary, setSummary] = useState<PaySummary | null>(null);
  const [timesheets, setTimesheets] = useState<Timesheets | null>(null);
  const [payslips, setPayslips] = useState<PayslipSummary[] | null>(null);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);

  const loadTimesheets = useCallback(async (which: Range) => {
    const days = ranges.find((item) => item.key === which)!.days;
    const to = new Date(); const from = new Date(to.getTime() - days * 86_400_000);
    setTimesheets(await workerApi.timesheets(token, { from: isoDay(from), to: isoDay(to) }));
  }, [token]);
  const load = useCallback(async () => {
    try {
      const [nextSummary, slips] = await Promise.all([workerApi.paySummary(token), workerApi.payslips(token)]);
      setSummary(nextSummary); setPayslips(slips.items);
      await loadTimesheets(range);
      setError("");
    } catch (cause) { setError(errorMessage(cause, "Couldn't load your pay.")); }
  }, [token, range, loadTimesheets]);
  useEffect(() => { void load(); }, [load]);

  async function changeRange(next: Range) {
    setRange(next); setTimesheets(null);
    try { await loadTimesheets(next); } catch (cause) { setError(errorMessage(cause, "Couldn't load your timesheets.")); }
  }

  const loading = summary === null && !error;
  return <ScrollView style={styles.page} contentContainerStyle={styles.content}
    refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} tintColor={colors.brand} colors={[colors.brand]} />}>
    <TabTitle eyebrow={principal.organisation.name} title="Pay" />
    {error ? <Banner tone="danger" title="Couldn't load your pay" message={error}><Button label="Try again" size="sm" variant="secondary" icon="refresh" onPress={load} style={styles.retry} /></Banner> : null}
    {loading ? <View style={styles.cards}><Skeleton height={150} rounded={radius.xl} /><View style={styles.pair}><Skeleton height={110} rounded={radius.lg} style={styles.flex} /><Skeleton height={110} rounded={radius.lg} style={styles.flex} /></View></View>
      : summary && !summary.linked ? <EmptyState icon="link-outline" title="Your pay record isn't linked yet" message={`${principal.organisation.name} hasn't linked your pay record to this sign-in. Ask them to check the email they have for you is ${principal.email}.`} />
      : summary ? <SummaryCards summary={summary} /> : null}
    {summary?.linked !== false ? <>
      <Segmented value={view} onChange={setView} options={[{ key: "timesheets", label: "Timesheets" }, { key: "payslips", label: "Payslips" }]} />
      {view === "timesheets" ? <>
        <View style={styles.rangeRow}>{ranges.map((item) => <Pressy key={item.key} accessibilityRole="button" accessibilityState={{ selected: range === item.key }} onPress={() => void changeRange(item.key)} style={[styles.rangeChip, range === item.key && styles.rangeChipOn]}>
          <Text style={[styles.rangeText, range === item.key && styles.rangeTextOn]}>{item.label}</Text>
        </Pressy>)}</View>
        {timesheets ? <TimesheetList data={timesheets} /> : !error ? <ListSkeleton count={3} lines={2} /> : null}
      </> : payslips ? <PayslipList items={payslips} /> : !error ? <ListSkeleton count={3} lines={2} /> : null}
    </> : null}
  </ScrollView>;
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: space.xl, paddingBottom: 48, gap: space.lg },
  fill: { flex: 1 }, flex: { flex: 1 },
  retry: { alignSelf: "flex-start", marginTop: space.sm },
  cards: { gap: space.md },
  bigCard: { backgroundColor: colors.brand, borderRadius: radius.xl, padding: space.xl, gap: 6, shadowColor: colors.primary, shadowOpacity: 0.28, shadowRadius: 16, shadowOffset: { width: 0, height: 8 }, elevation: 4 },
  bigEyebrow: { color: "#fff3ea", fontSize: 11, fontWeight: "800", letterSpacing: 1.1 },
  bigValue: { color: colors.white, fontSize: 36, fontWeight: "800", letterSpacing: -1 },
  split: { gap: 2 },
  bigLine: { color: "#fff3ea", fontSize: 14 }, bigStrong: { color: colors.white, fontWeight: "800" },
  bigNote: { color: "#ffe1cc", fontSize: 12.5, marginTop: 4 },
  pair: { flexDirection: "row", gap: space.md },
  small: { flex: 1, gap: 4 },
  smallLabel: { fontSize: 12, fontWeight: "700", color: colors.muted, marginTop: 4 },
  smallValue: { fontSize: 19, fontWeight: "800", color: colors.ink },
  segmented: { flexDirection: "row", backgroundColor: colors.surfaceMuted, borderRadius: radius.pill, padding: 4 },
  segment: { flex: 1, minHeight: 40, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  segmentOn: { backgroundColor: colors.surface, shadowColor: "#1b2236", shadowOpacity: 0.08, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 1 },
  segmentText: { fontSize: 14, fontWeight: "700", color: colors.muted }, segmentTextOn: { color: colors.ink },
  rangeRow: { flexDirection: "row", gap: space.sm },
  rangeChip: { borderRadius: radius.pill, paddingHorizontal: 14, paddingVertical: 8, borderWidth: 1, borderColor: colors.borderStrong, backgroundColor: colors.surface },
  rangeChipOn: { backgroundColor: colors.ink, borderColor: colors.ink },
  rangeText: { fontSize: 13, fontWeight: "700", color: colors.text }, rangeTextOn: { color: colors.white },
  weeks: { gap: space.lg },
  totals: { flexDirection: "row", flexWrap: "wrap", gap: space.lg, rowGap: space.md },
  total: { minWidth: 90, gap: 2 },
  totalValue: { fontSize: 18, fontWeight: "800", color: colors.ink },
  week: { gap: space.sm },
  weekHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  weekHours: { fontSize: 14, fontWeight: "800", color: colors.primaryText },
  weekCard: { paddingVertical: space.xs },
  line: { flexDirection: "row", alignItems: "center", gap: space.md, paddingVertical: space.md },
  lineBorder: { borderTopWidth: 1, borderTopColor: colors.border },
  lineDate: { fontSize: 12, fontWeight: "800", color: colors.muted, textTransform: "uppercase", letterSpacing: 0.5 },
  lineWho: { fontSize: 15.5, fontWeight: "700", color: colors.ink },
  lineHours: { fontSize: 17, fontWeight: "800", color: colors.ink, fontVariant: ["tabular-nums"] },
  state: { fontSize: 13, fontWeight: "800", marginTop: 2 },
  claimLine: { flexDirection: "row", alignItems: "center", gap: 5, marginTop: 4 },
  claimText: { fontSize: 12.5, fontWeight: "600", color: colors.muted },
  slip: { flexDirection: "row", alignItems: "center", gap: space.md },
  slipIcon: { width: 40, height: 40, borderRadius: 12, backgroundColor: colors.successSoft, alignItems: "center", justifyContent: "center" },
  slipAmount: { fontSize: 16, fontWeight: "800", color: colors.ink, fontVariant: ["tabular-nums"] },
});
