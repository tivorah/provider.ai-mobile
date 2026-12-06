import { useCallback, useEffect, useState } from "react";
import { RefreshControl, ScrollView, Share, StyleSheet, Text, View } from "react-native";
import { errorMessage, workerApi, type Payslip } from "../api";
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
import { formatDate, formatDateLong, formatHours, formatMoney, formatPeriod } from "../format";
import { colors, radius, space, type } from "../theme";

/** The payslip as plain text, for sharing or keeping. */
function asText(slip: Payslip) {
  return [
    `Payslip · ${slip.employer.name}${slip.employer.abn ? ` (ABN ${slip.employer.abn})` : ""}`,
    `${slip.employee.name} · ${slip.employee.classification}`,
    `Pay period: ${formatPeriod(slip.periodStart, slip.periodEnd)}`,
    `Paid: ${formatDateLong(slip.paymentDate)}`,
    "",
    `Ordinary hours: ${formatHours(slip.hours)} at ${formatMoney(slip.hourlyRate)} an hour`,
    `Gross pay: ${formatMoney(slip.gross)}`,
    ...(slip.reimbursements && slip.reimbursements.total > 0 ? [`Paid back for travel and expenses (not wages): ${formatMoney(slip.reimbursements.total)}`] : []),
    `Year to date (from ${formatDateLong(slip.yearToDate.from)}): ${formatMoney(slip.yearToDate.gross)} gross, ${formatHours(slip.yearToDate.hours)}`,
    "",
    ...slip.shifts.map((shift) => `${formatDate(shift.date)} · ${shift.participant} · ${formatHours(shift.hours)} · ${formatMoney(shift.amount)}`),
    "",
    slip.taxAndSuper,
  ].join("\n");
}

function Line({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return <View style={styles.line}><Text style={[styles.lineLabel, strong && styles.strongLabel]}>{label}</Text><Text style={[styles.lineValue, strong && styles.strongValue]}>{value}</Text></View>;
}

/** One payslip, laid out the way a payslip reads: who paid whom, for what period, the earnings, and year to date. */
export function PayslipScreen({ payslipId }: { payslipId: string }) {
  const { token } = useSession();
  const { pop } = useNavigation();
  const [slip, setSlip] = useState<Payslip | null>(null);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const load = useCallback(async () => {
    try { setSlip(await workerApi.payslip(token, payslipId)); setError(""); }
    catch (cause) { setError(errorMessage(cause, "Couldn't load this payslip.")); }
  }, [token, payslipId]);
  useEffect(() => { void load(); }, [load]);

  const share = () => { if (slip) void Share.share({ title: `Payslip ${formatPeriod(slip.periodStart, slip.periodEnd)}`, message: asText(slip) }).catch(() => undefined); };

  return <View style={styles.page}>
    <Header title="Payslip" onBack={pop} right={slip ? <Pressy accessibilityRole="button" accessibilityLabel="Share payslip" onPress={share} style={styles.shareButton} hitSlop={8}><Icon name="share-outline" size={20} color={colors.primaryText} /></Pressy> : null} />
    {!slip ? <View style={styles.content}>
      {error ? <EmptyState icon="receipt-outline" title="Couldn't open this payslip" message={error}><Button label="Try again" size="md" variant="secondary" icon="refresh" onPress={load} /></EmptyState> : <ListSkeleton count={3} lines={3} />}
    </View> : <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} tintColor={colors.brand} colors={[colors.brand]} />}>
      <FadeIn style={[cardStyle, styles.paper]}>
        <View style={styles.top}>
          <View style={styles.fill}>
            <Text style={styles.employer}>{slip.employer.name}</Text>
            {slip.employer.abn ? <Text style={type.small}>ABN {slip.employer.abn}</Text> : null}
          </View>
          <View style={styles.paidPill}><Icon name="checkmark-circle" size={14} color={colors.success} /><Text style={styles.paidText}>Paid {formatDate(slip.paymentDate)}</Text></View>
        </View>
        <View style={styles.divider} />
        <Line label="Employee" value={slip.employee.name} />
        <Line label="Classification" value={slip.employee.classification} />
        <Line label="Pay period" value={formatPeriod(slip.periodStart, slip.periodEnd)} />
        <Line label="Payment date" value={formatDateLong(slip.paymentDate)} />
        <View style={styles.divider} />
        <Text style={styles.section}>EARNINGS</Text>
        <Line label={`Ordinary hours · ${formatHours(slip.hours)} × ${formatMoney(slip.hourlyRate)}`} value={formatMoney(slip.gross)} />
        {slip.travelTime ? <Line label={`of which travel between shifts · ${slip.travelTime.minutes} min`} value={formatMoney(slip.travelTime.amount)} /> : null}
        <View style={styles.grossRow}><Text style={styles.grossLabel}>Gross pay</Text><Text style={styles.grossValue}>{formatMoney(slip.gross)}</Text></View>
        {slip.reimbursements && slip.reimbursements.total > 0 ? <>
          <Text style={styles.section}>PAID BACK TO YOU</Text>
          <Text style={type.small}>Money you spent or kilometres you drove for work. These are reimbursements, not wages.</Text>
          {slip.reimbursements.km ? <Line label={`Kilometres · ${slip.reimbursements.km.km} km × ${formatMoney(slip.reimbursements.km.rate)}`} value={formatMoney(slip.reimbursements.km.amount)} /> : null}
          {slip.reimbursements.expenses.map((expense) => <Line key={expense.id} label={`${formatDate(expense.date)} · ${expense.label}${expense.note ? ` · ${expense.note}` : ""}`} value={formatMoney(expense.amount)} />)}
          <View style={styles.backRow}><Text style={styles.grossLabel}>Paid back</Text><Text style={styles.backValue}>{formatMoney(slip.reimbursements.total)}</Text></View>
        </> : null}
        <Text style={styles.section}>YEAR TO DATE</Text>
        <Line label={`Since ${formatDateLong(slip.yearToDate.from)}`} value={`${formatMoney(slip.yearToDate.gross)} · ${formatHours(slip.yearToDate.hours)}`} />
      </FadeIn>
      <Banner tone="info" title="Tax, super and take-home pay" message={slip.taxAndSuper} />
      {slip.shifts.length ? <FadeIn index={1} style={styles.shifts}>
        <Text style={type.heading}>Shifts in this pay</Text>
        <View style={[cardStyle, styles.shiftCard]}>
          {slip.shifts.map((shift, index) => <View key={shift.shiftId} style={[styles.shiftRow, index > 0 && styles.border]}>
            <View style={styles.fill}><Text style={styles.shiftDate}>{formatDate(shift.date)}</Text><Text style={styles.shiftWho} numberOfLines={1}>{shift.participant}</Text></View>
            <View style={styles.right}><Text style={styles.shiftAmount}>{formatMoney(shift.amount)}</Text><Text style={type.small}>{formatHours(shift.hours)}</Text></View>
          </View>)}
        </View>
      </FadeIn> : null}
      <Button label="Share or save" icon="share-outline" variant="secondary" size="md" onPress={share} />
    </ScrollView>}
  </View>;
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  content: { padding: space.xl, paddingTop: space.sm, gap: space.lg, paddingBottom: 48 },
  fill: { flex: 1 }, right: { alignItems: "flex-end" },
  shareButton: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: colors.primarySoft },
  paper: { gap: space.sm + 2, padding: space.xl, borderRadius: radius.xl },
  top: { flexDirection: "row", alignItems: "flex-start", gap: space.md },
  employer: { fontSize: 19, fontWeight: "800", color: colors.ink, letterSpacing: -0.3 },
  paidPill: { flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: colors.successSoft, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 5 },
  paidText: { fontSize: 12, fontWeight: "800", color: colors.success },
  divider: { height: 1, backgroundColor: colors.border, marginVertical: space.xs },
  line: { flexDirection: "row", justifyContent: "space-between", gap: space.md },
  lineLabel: { flex: 1, fontSize: 14, color: colors.muted }, lineValue: { fontSize: 14, fontWeight: "700", color: colors.ink, textAlign: "right", flexShrink: 1 },
  strongLabel: { color: colors.ink, fontWeight: "700" }, strongValue: { fontSize: 16 },
  section: { fontSize: 11, fontWeight: "800", letterSpacing: 1.1, color: colors.primaryText, marginTop: space.xs },
  grossRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", backgroundColor: colors.primarySoft, borderRadius: radius.md, paddingHorizontal: space.md, paddingVertical: space.md },
  backRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", backgroundColor: colors.infoSoft, borderRadius: radius.md, paddingHorizontal: space.md, paddingVertical: space.md },
  backValue: { fontSize: 18, fontWeight: "800", color: colors.ink, fontVariant: ["tabular-nums"] },
  grossLabel: { fontSize: 15, fontWeight: "800", color: colors.ink }, grossValue: { fontSize: 22, fontWeight: "800", color: colors.ink, fontVariant: ["tabular-nums"] },
  shifts: { gap: space.sm },
  shiftCard: { paddingVertical: space.xs },
  shiftRow: { flexDirection: "row", alignItems: "center", gap: space.md, paddingVertical: space.md },
  border: { borderTopWidth: 1, borderTopColor: colors.border },
  shiftDate: { fontSize: 12, fontWeight: "800", color: colors.muted, textTransform: "uppercase", letterSpacing: 0.5 },
  shiftWho: { fontSize: 15, fontWeight: "700", color: colors.ink },
  shiftAmount: { fontSize: 15, fontWeight: "800", color: colors.ink, fontVariant: ["tabular-nums"] },
});
