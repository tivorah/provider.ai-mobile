import { useState } from "react";
import { Alert, ScrollView, StyleSheet, Text, View } from "react-native";
import { baseUrl, errorMessage, workerApi, type Workspace } from "../api";
import { useNavigation, useSession } from "../app-context";
import { Banner } from "../components/Banner";
import { Button } from "../components/Button";
import { BusinessList, useBusinesses } from "../components/Businesses";
import { Card } from "../components/Card";
import { FadeIn } from "../components/FadeIn";
import { TabTitle } from "../components/Header";
import { Icon, type IconName } from "../components/Icon";
import { Pressy } from "../components/Pressy";
import { openPrivacyPolicy, openTerms } from "../legal";
import type { Route } from "../app-context";
import type { TabKey } from "../components/TabBar";
import { initials } from "../format";
import { useWork } from "../work";
import { colors, radius, space, type } from "../theme";

function Row({ icon, label, value }: { icon: IconName; label: string; value: string }) {
  return <View style={styles.row}>
    <View style={styles.rowIcon}><Icon name={icon} size={18} color={colors.primaryText} /></View>
    <View style={styles.fill}><Text style={styles.rowLabel}>{label}</Text><Text style={styles.rowValue} numberOfLines={2}>{value}</Text></View>
  </View>;
}

function Link({ icon, title, hint, onPress }: { icon: IconName; title: string; hint: string; onPress: () => void }) {
  return <Pressy accessibilityRole="button" accessibilityLabel={title} accessibilityHint={hint} onPress={onPress} scaleTo={0.98} style={styles.link}>
    <View style={styles.rowIcon}><Icon name={icon} size={18} color={colors.primaryText} /></View>
    <View style={styles.fill}><Text style={styles.linkTitle}>{title}</Text><Text style={type.small}>{hint}</Text></View>
    <Icon name="chevron-forward" size={18} color={colors.subtle} />
  </Pressy>;
}

export function ProfileScreen({ tabs = [] }: { tabs?: TabKey[] }) {
  const { principal, signOut, shifts, token, switchBusiness, announce } = useSession();
  const { push } = useNavigation();
  const { can } = useWork();
  /** Places that are not tabs for this person, so they are one tap away here instead. */
  const extra: Array<{ icon: IconName; title: string; hint: string; route: Route }> = [
    ...(can.worksShifts && !tabs.includes("pay") ? [{ icon: "wallet-outline" as IconName, title: "My pay", hint: "Hours, timesheets and payslips", route: { name: "my-pay" } as Route }] : []),
    ...(can.worksShifts && !tabs.includes("notes") ? [{ icon: "document-text-outline" as IconName, title: "My notes", hint: "Shift notes you've written", route: { name: "my-notes" } as Route }] : []),
    ...(can.approves && !tabs.includes("todo") ? [{ icon: "checkmark-done-circle-outline" as IconName, title: "Approvals", hint: "Notes, timesheets and claims waiting", route: { name: "todo" } as Route }] : []),
    ...(can.seesTeam && !tabs.includes("team") ? [{ icon: "people-outline" as IconName, title: "Team", hint: "Call, text or email anyone", route: { name: "team" } as Route }] : []),
    ...(can.seesRoster && !tabs.includes("roster") ? [{ icon: "today-outline" as IconName, title: "Roster", hint: "Everyone's shifts, day by day", route: { name: "roster-day" } as Route }] : []),
  ];
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const businesses = useBusinesses();
  const completed = shifts.filter((shift) => shift.status === "completed").length;
  const upcoming = shifts.filter((shift) => shift.status === "published" && new Date(shift.startsAt).getTime() > Date.now()).length;

  const confirmSignOut = () => Alert.alert("Sign out?", "You'll need your password to sign back in.", [
    { text: "Cancel", style: "cancel" },
    { text: "Sign out", style: "destructive", onPress: async () => {
      setBusy(true); setError("");
      try { await signOut(); } catch (cause) { setError(errorMessage(cause, "Couldn't sign out.")); setBusy(false); }
    } },
  ]);

  /** Leave a business: access there ends, its records stay, and its owners are told. */
  const confirmLeave = (item: Workspace) => {
    const current = item.id === principal.organisation.id;
    Alert.alert(`Leave ${item.name}?`, `You'll no longer see its shifts, notes or pay. Shift offers waiting on you there are withdrawn. ${item.name} keeps your record and past shifts, and its owners are told.${current ? " Your next business opens instead." : ""}`, [
      { text: "Stay", style: "cancel" },
      { text: "Leave", style: "destructive", onPress: async () => {
        setError("");
        try {
          const left = await workerApi.leaveBusiness(token, item.id);
          if (left.next) await switchBusiness(left.next.organisation.id, left.next.organisation.name);
          else { await businesses.reload(); announce(`You left ${left.left}.`); }
        } catch (cause) { setError(errorMessage(cause, `Couldn't leave ${item.name}.`)); }
      } },
    ]);
  };

  let host = "";
  try { host = baseUrl ? new URL(baseUrl).host : ""; } catch { host = baseUrl ?? ""; }

  return <ScrollView style={styles.page} contentContainerStyle={styles.content}>
    <TabTitle eyebrow="Account" title="Profile" />
    <FadeIn style={styles.identity}>
      <View style={styles.avatar}><Text style={styles.avatarText}>{initials(principal.firstName, principal.lastName)}</Text></View>
      <Text style={type.title}>{principal.firstName} {principal.lastName}</Text>
      <View style={styles.rolePill}><Text style={styles.roleText}>{principal.roleName}</Text></View>
    </FadeIn>
    {can.worksShifts ? <FadeIn index={1} style={styles.stats}>
      <View style={styles.stat}><Text style={styles.statValue}>{upcoming}</Text><Text style={type.small}>Upcoming shifts</Text></View>
      <View style={styles.stat}><Text style={styles.statValue}>{completed}</Text><Text style={type.small}>Completed</Text></View>
    </FadeIn> : null}
    <FadeIn index={2}>
      <Card>
        <Row icon="mail-outline" label="Email" value={principal.email} />
        <Row icon="shield-checkmark-outline" label="Role" value={principal.roleName} />
      </Card>
    </FadeIn>
    <FadeIn index={3} style={styles.section}>
      <Text style={type.heading}>Businesses</Text>
      <Text style={type.small}>One sign-in for every business you're part of. Tap one to switch.</Text>
      <BusinessList businesses={businesses} onAdd={() => push({ name: "add-business" })} onLeave={confirmLeave} />
    </FadeIn>
    <FadeIn index={3}><Link icon="link-outline" title="Your link code" hint="Give it to another business so they can add you" onPress={() => push({ name: "link-code" })} /></FadeIn>
    <FadeIn index={3}><Link icon="git-merge-outline" title="Combine sign-ins" hint="Got a second sign-in with another email? Move it into this one" onPress={() => push({ name: "combine-sign-ins" })} /></FadeIn>
    <FadeIn index={4}><Link icon="library-outline" title="Policies" hint="Policies and procedures to read and confirm" onPress={() => push({ name: "policies" })} /></FadeIn>
    {extra.map((item) => <FadeIn key={item.title} index={4}><Link icon={item.icon} title={item.title} hint={item.hint} onPress={() => push(item.route)} /></FadeIn>)}
    {can.worksShifts ? <FadeIn index={4}>
      <Pressy accessibilityRole="button" accessibilityLabel="When I can work" accessibilityHint="Set your weekly hours and days you're away, so shifts are only offered when you can work" onPress={() => push({ name: "availability" })} scaleTo={0.98} style={[styles.link]}>
        <View style={styles.rowIcon}><Icon name="time-outline" size={18} color={colors.primaryText} /></View>
        <View style={styles.fill}><Text style={styles.linkTitle}>When I can work</Text><Text style={type.small}>Your weekly hours, leave and days you can't work</Text></View>
        <Icon name="chevron-forward" size={18} color={colors.subtle} />
      </Pressy>
    </FadeIn> : null}
    <FadeIn index={4}>
      <Pressy accessibilityRole="button" accessibilityLabel="My incident reports" accessibilityHint="See the incidents you have reported and where each is up to" onPress={() => push({ name: "my-incidents" })} scaleTo={0.98} style={[styles.link]}>
        <View style={styles.rowIcon}><Icon name="shield-checkmark-outline" size={18} color={colors.primaryText} /></View>
        <View style={styles.fill}><Text style={styles.linkTitle}>My incident reports</Text><Text style={type.small}>Where each report is up to, and add anything you remember</Text></View>
        <Icon name="chevron-forward" size={18} color={colors.subtle} />
      </Pressy>
    </FadeIn>
    {error ? <Banner tone="danger" message={error} /> : null}
    <FadeIn index={5}>
      <Button label={busy ? "Signing out…" : "Sign out"} icon="log-out-outline" variant="danger" loading={busy} onPress={confirmSignOut} />
    </FadeIn>
    <Pressy accessibilityRole="button" accessibilityLabel="Delete my account" onPress={() => push({ name: "delete-account" })} style={styles.deleteLink} hitSlop={6}><Text style={styles.deleteText}>Delete my account</Text></Pressy>
    <View style={styles.legal}>
      <Pressy accessibilityRole="link" accessibilityLabel="Privacy policy" onPress={openPrivacyPolicy} hitSlop={6}><Text style={styles.legalText}>Privacy policy</Text></Pressy>
      <Pressy accessibilityRole="link" accessibilityLabel="Terms of service" onPress={openTerms} hitSlop={6}><Text style={styles.legalText}>Terms of service</Text></Pressy>
    </View>
    <Text style={[type.small, styles.version]}>VivaWorkbench{host ? ` · ${host}` : ""}</Text>
  </ScrollView>;
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: space.xl, paddingBottom: 48, gap: space.lg },
  identity: { alignItems: "center", gap: space.sm, paddingVertical: space.md },
  avatar: { width: 88, height: 88, borderRadius: 44, backgroundColor: colors.brand, alignItems: "center", justifyContent: "center", borderWidth: 4, borderColor: colors.primaryTint },
  avatarText: { color: colors.white, fontSize: 30, fontWeight: "800" },
  rolePill: { backgroundColor: colors.primarySoft, borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 5 },
  roleText: { color: colors.primaryText, fontWeight: "800", fontSize: 13 },
  stats: { flexDirection: "row", gap: space.md },
  stat: { flex: 1, backgroundColor: colors.surface, borderRadius: radius.lg, padding: space.lg, borderWidth: 1, borderColor: colors.border, gap: 2 },
  statValue: { fontSize: 26, fontWeight: "800", color: colors.ink },
  row: { flexDirection: "row", alignItems: "center", gap: space.md },
  rowIcon: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center" },
  fill: { flex: 1 },
  link: { flexDirection: "row", alignItems: "center", gap: space.md, backgroundColor: colors.surface, borderRadius: radius.lg, padding: space.lg, borderWidth: 1, borderColor: colors.border },
  linkTitle: { fontSize: 15, fontWeight: "700", color: colors.ink },
  rowLabel: { fontSize: 12, fontWeight: "700", color: colors.muted },
  rowValue: { fontSize: 15, color: colors.ink },
  version: { textAlign: "center" },
  section: { gap: space.sm },
  deleteLink: { alignSelf: "center", paddingVertical: space.xs },
  deleteText: { fontSize: 13.5, fontWeight: "700", color: colors.danger },
  legal: { flexDirection: "row", justifyContent: "center", gap: space.lg },
  legalText: { fontSize: 13, fontWeight: "600", color: colors.muted },
});
