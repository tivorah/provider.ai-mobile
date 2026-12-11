import { useCallback, useEffect, useMemo, useState } from "react";
import { Alert, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { creditsApi, documentsApi, errorMessage, teamApi, workerApi, type AiCreditsBrief, type AppNotification, type BotPresence, type ParticipantSummary, type PaySummary, type RosterShift, type Shift, type ShiftOffer, type StaffMember } from "../api";
import { useNavigation, useSession, type Route } from "../app-context";
import { Banner } from "../components/Banner";
import { AiCreditsCard } from "../components/AiCreditsCard";
import { BusinessChip, BusinessSheet } from "../components/Businesses";
import { Button } from "../components/Button";
import { Card } from "../components/Card";
import { FadeIn } from "../components/FadeIn";
import { Icon, type IconName } from "../components/Icon";
import { Avatar, ListRow, SearchField, SectionTitle, Stat, Tile, TileGrid } from "../components/Kit";
import { Pressy } from "../components/Pressy";
import { PulseDot } from "../components/PulseDot";
import { Skeleton } from "../components/Skeleton";
import type { TabKey } from "../components/TabBar";
import { formatDayShort, formatMoney, formatRelative, formatTime, formatTimeRange, startOfDay } from "../format";
import { colors, radius, space, type } from "../theme";
import { useWork } from "../work";

const CLOCK_IN_EARLY_MS = 30 * 60_000;
const DAY_MS = 86_400_000;

function greeting(now = new Date()) {
  const hour = now.getHours();
  return hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
}

/** Where a notification leads on the phone, given what this person can open. */
type Go = { tab: TabKey } | { route: Route } | undefined;

interface Destination { key: string; label: string; words: string; icon: IconName; go: () => void }

/**
 * Home: what needs this person now and one tap to everything else. A support worker sees their shift right now (or next),
 * offers waiting and their shortcuts; someone who runs the business sees today at a glance, open shifts, approvals,
 * incidents and bots. Someone who does both sees both.
 */
export function HomeScreen({ returnedNotes = 0 }: { returnedNotes?: number }) {
  const { token, principal, shifts, upsertShift, refreshShifts } = useSession();
  const { push, setTab } = useNavigation();
  const work = useWork();
  const { can, waiting } = work;
  const [businessesOpen, setBusinessesOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [feed, setFeed] = useState<AppNotification[] | null>(null);
  const [roster, setRoster] = useState<RosterShift[] | null>(null);
  const [rosterError, setRosterError] = useState("");
  const [offers, setOffers] = useState<ShiftOffer[]>([]);
  const [pay, setPay] = useState<PaySummary | null>(null);
  const [bots, setBots] = useState<BotPresence[] | null>(null);
  const [credits, setCredits] = useState<AiCreditsBrief | null>(null);
  const [creditsLoading, setCreditsLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [people, setPeople] = useState<StaffMember[] | null>(null);
  const [clients, setClients] = useState<ParticipantSummary[] | null>(null);
  const [busy, setBusy] = useState("");
  const [problem, setProblem] = useState("");
  /** Policies this person is asked to read and hasn't confirmed yet. */
  const [policiesToRead, setPoliciesToRead] = useState(0);

  const load = useCallback(async () => {
    const today = new Date(startOfDay());
    await Promise.all([
      teamApi.notifications(token).then((value) => setFeed(value.items)).catch(() => setFeed([])),
      can.seesRoster ? teamApi.roster(token, today, new Date(today.getTime() + 8 * DAY_MS)).then((value) => { setRoster(value); setRosterError(""); }).catch((cause) => setRosterError(errorMessage(cause, "Couldn't load the roster."))) : Promise.resolve(),
      can.worksShifts ? teamApi.myOffers(token).then((value) => setOffers(value.filter((offer) => offer.status === "pending"))).catch(() => undefined) : Promise.resolve(),
      can.worksShifts ? workerApi.paySummary(token).then(setPay).catch(() => undefined) : Promise.resolve(),
      can.seesBots ? teamApi.bots(token).then((value) => setBots(value.bots)).catch(() => setBots([])) : Promise.resolve(),
      can.seesAiCredits ? (setCreditsLoading(true), creditsApi.summary(token).then(setCredits).catch(() => setCredits(null)).finally(() => setCreditsLoading(false))) : Promise.resolve(),
      documentsApi.mine(token).then((value) => setPoliciesToRead(value.data.filter((item) => item.state === "to_read" || item.state === "overdue").length)).catch(() => undefined),
      work.refresh(),
    ]);
  }, [can, token, work]);
  useEffect(() => { void load(); }, [load]); // eslint-disable-line react-hooks/exhaustive-deps

  async function onRefresh() {
    setRefreshing(true);
    try { await load(); } finally { setRefreshing(false); }
  }

  // ── Worker: the shift that matters right now ──
  const now = Date.now();
  const live = shifts.find((shift) => shift.status === "in_progress");
  const next = live ? undefined : shifts.filter((shift) => shift.status === "published" && new Date(shift.endsAt).getTime() > now).sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt))[0];
  const canClockIn = next ? now >= Date.parse(next.startsAt) - CLOCK_IN_EARLY_MS : false;
  const lastWorked = shifts.filter((shift) => shift.status === "completed").sort((a, b) => Date.parse(b.endsAt) - Date.parse(a.endsAt))[0];

  async function clockIn(shift: Shift) {
    setBusy(shift.id); setProblem("");
    try { upsertShift(await workerApi.clockIn(token, shift.id)); }
    catch (cause) { setProblem(errorMessage(cause, "Couldn't clock you in. Open the shift and try again.")); }
    finally { setBusy(""); }
  }
  const confirmClockIn = (shift: Shift) => Alert.alert("Clock in?", `Start your shift with ${shift.participantName} now.`, [{ text: "Cancel", style: "cancel" }, { text: "Clock in", onPress: () => void clockIn(shift) }]);

  async function answer(offer: ShiftOffer, decision: "accept" | "decline") {
    // Optimistic: the card leaves straight away, and comes back if the server says no.
    const before = offers;
    setOffers((current) => current.filter((item) => item.id !== offer.id)); setProblem("");
    try {
      await teamApi.answerOffer(token, offer.id, decision);
      if (decision === "accept") await Promise.all([refreshShifts(), work.refresh()]);
    } catch (cause) { setOffers(before); setProblem(errorMessage(cause, decision === "accept" ? "Couldn't take that shift." : "Couldn't decline that offer.")); }
  }

  // ── Managers: today at a glance ──
  const glance = useMemo(() => {
    if (!roster) return undefined;
    const todayStart = startOfDay(); const tomorrow = todayStart + DAY_MS;
    const at = (shift: RosterShift) => Date.parse(shift.startsAt);
    const today = roster.filter((shift) => shift.status !== "cancelled" && at(shift) >= todayStart && at(shift) < tomorrow);
    const onNow = roster.filter((shift) => shift.status === "in_progress");
    const open = roster.filter((shift) => !shift.employeeId && (shift.status === "published" || shift.status === "draft") && Date.parse(shift.endsAt) > Date.now()).sort((a, b) => at(a) - at(b));
    const late = today.filter((shift) => shift.employeeId && shift.status === "published" && at(shift) + 15 * 60_000 < Date.now() && Date.parse(shift.endsAt) > Date.now());
    return { today, onNow, open, late };
  }, [roster]);
  const botsNeeding = bots?.reduce((total, bot) => total + (bot.needsYou ?? 0), 0) ?? 0;

  // ── Notifications: where each one leads on the phone ──
  const goFor = (item: AppNotification): Go => {
    switch (item.page) {
      case "shifts": return can.worksShifts ? { tab: "shifts" } : undefined;
      case "roster": return can.seesRoster ? { route: { name: "roster-day" } } : undefined;
      case "notes": return can.reviewsNotes ? { route: { name: "todo" } } : can.worksShifts ? { route: { name: "my-notes" } } : undefined;
      case "finance": return can.approves ? { route: { name: "todo" } } : can.worksShifts ? { route: { name: "my-pay" } } : undefined;
      case "people": return can.seesTeam ? { route: { name: "team" } } : undefined;
      case "bots": return can.seesBots ? { route: { name: "bots" } } : undefined;
      case "incidents": return can.seesAllIncidents ? { route: { name: "incidents-review" } } : { route: { name: "my-incidents" } };
      default: return undefined;
    }
  };
  function follow(item: AppNotification) {
    void teamApi.markRead(token, [item.id]).catch(() => undefined);
    setFeed((current) => current?.map((entry) => entry.id === item.id ? { ...entry, read: true } : entry) ?? null);
    const go = goFor(item);
    if (!go) return;
    if ("tab" in go) setTab(go.tab); else push(go.route);
  }

  // ── Quick jump: every shortcut this person has, plus people and participants by name ──
  const destinations = useMemo<Destination[]>(() => [
    ...(can.worksShifts ? [
      { key: "shifts", label: "My shifts", words: "roster shifts calendar work clock in out", icon: "calendar-outline" as IconName, go: () => setTab("shifts") },
      { key: "pay", label: "My pay and payslips", words: "pay payslip money wages timesheet", icon: "wallet-outline" as IconName, go: () => push({ name: "my-pay" }) },
      { key: "notes", label: "My shift notes", words: "notes progress write returned", icon: "document-text-outline" as IconName, go: () => push({ name: "my-notes" }) },
      { key: "availability", label: "When I can work", words: "availability hours leave time off holiday away", icon: "time-outline" as IconName, go: () => push({ name: "availability" }) },
      { key: "my-incidents", label: "My incident reports", words: "incident report my", icon: "shield-checkmark-outline" as IconName, go: () => push({ name: "my-incidents" }) },
    ] : []),
    { key: "report", label: "Report an incident", words: "incident report accident injury hurt", icon: "warning-outline", go: () => push({ name: "report-incident", shiftId: live?.id }) },
    ...(can.seesRoster ? [{ key: "roster", label: "Today's roster", words: "roster today shifts who working on", icon: "today-outline" as IconName, go: () => push({ name: "roster-day" }) }] : []),
    ...(can.approves ? [{ key: "todo", label: "Approvals and reviews", words: "approve approvals review timesheets claims expenses km notes to do", icon: "checkmark-done-circle-outline" as IconName, go: () => push({ name: "todo" }) }] : []),
    ...(can.seesTeam ? [{ key: "team", label: "Team directory", words: "team staff workers people phone call", icon: "people-outline" as IconName, go: () => push({ name: "team" }) }] : []),
    ...(can.seesParticipants ? [{ key: "participants", label: "Participants", words: "participants clients people ndis", icon: "heart-outline" as IconName, go: () => push({ name: "participants" }) }] : []),
    ...(can.seesAllIncidents ? [{ key: "incidents", label: "Incidents to review", words: "incidents commission review reportable", icon: "alert-circle-outline" as IconName, go: () => push({ name: "incidents-review" }) }] : []),
    ...(can.seesBots ? [{ key: "bots", label: "Bots", words: "bots automation rosie tick penny mason", icon: "sparkles-outline" as IconName, go: () => push({ name: "bots" }) }] : []),
  ], [can, live?.id, push, setTab]);

  const loadDirectory = useCallback(() => {
    if (can.seesTeam && people === null) teamApi.staff(token).then(setPeople).catch(() => setPeople([]));
    if (can.seesParticipants && clients === null) teamApi.participants(token).then(setClients).catch(() => setClients([]));
  }, [can.seesParticipants, can.seesTeam, clients, people, token]);
  const term = search.trim().toLowerCase();
  const results = term ? [
    ...destinations.filter((item) => `${item.label} ${item.words}`.toLowerCase().includes(term)).map((item) => ({ key: item.key, title: item.label, subtitle: "Go there", icon: item.icon, go: item.go })),
    ...(people ?? []).filter((person) => `${person.firstName} ${person.lastName} ${person.jobTitle}`.toLowerCase().includes(term)).slice(0, 5)
      .map((person) => ({ key: `p-${person.id}`, title: `${person.firstName} ${person.lastName}`, subtitle: person.jobTitle, icon: "person-outline" as IconName, go: () => push({ name: "person", person }) })),
    ...(clients ?? []).filter((client) => `${client.firstName} ${client.lastName} ${client.preferredName ?? ""}`.toLowerCase().includes(term)).slice(0, 5)
      .map((client) => ({ key: `c-${client.id}`, title: `${client.preferredName ?? client.firstName} ${client.lastName}`, subtitle: "Participant", icon: "heart-outline" as IconName, go: () => push({ name: "participants", search: `${client.firstName} ${client.lastName}` }) })),
  ].slice(0, 10) : [];

  const unread = feed?.filter((item) => !item.read) ?? [];
  const needsYou = (feed ?? []).slice(0, 4);

  return <ScrollView style={styles.page} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled"
    refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.brand} colors={[colors.brand]} />}>
    <View style={styles.chipRow}><BusinessChip onPress={() => setBusinessesOpen(true)} /></View>
    <BusinessSheet visible={businessesOpen} onClose={() => setBusinessesOpen(false)} />
    <FadeIn style={styles.hello}>
      <Text style={type.eyebrow}>{principal.roleName} · {principal.organisation.name}</Text>
      <Text style={type.display} accessibilityRole="header">{greeting()}, {principal.firstName}</Text>
      <Text style={type.small}>{unread.length ? `${unread.length} ${unread.length === 1 ? "thing needs" : "things need"} you. Everything else is one tap away.` : "You're all caught up. Everything is one tap away."}</Text>
    </FadeIn>

    <SearchField value={search} onChangeText={setSearch} onFocus={loadDirectory} placeholder={can.seesTeam || can.seesParticipants ? "Find a person, participant or task" : "Find a task, like pay or availability"} />
    {term ? <Card>
      {results.length ? results.map((item) => <ListRow key={item.key} title={item.title} subtitle={item.subtitle} onPress={() => { setSearch(""); item.go(); }}
        left={<View style={styles.resultIcon}><Icon name={item.icon} size={18} color={colors.primaryText} /></View>} right={<Icon name="chevron-forward" size={18} color={colors.subtle} />} />)
        : <Text style={type.small}>{(can.seesTeam && people === null) || (can.seesParticipants && clients === null) ? "Searching…" : `Nothing matches “${search.trim()}”.`}</Text>}
    </Card> : null}

    {problem ? <Banner tone="danger" message={problem} /> : null}

    {/* ── Working a shift ── */}
    {can.worksShifts ? <>
      {live ? <FadeIn index={1}>
        <View style={styles.hero}>
          <View style={styles.heroTop}><PulseDot color={colors.white} size={9} /><Text style={styles.heroEyebrow}>RIGHT NOW{live.clockedInAt ? ` · SINCE ${formatTime(live.clockedInAt).toUpperCase()}` : ""}</Text></View>
          <Text style={styles.heroTitle} numberOfLines={1}>{live.participantName}</Text>
          <Text style={styles.heroBody}>Ends {formatTime(live.endsAt)}{live.location ? ` · ${live.location}` : ""}</Text>
          <View style={styles.heroActions}>
            <HeroButton icon="create-outline" label="Write a note" onPress={() => push({ name: "note-editor", shiftId: live.id })} />
            <HeroButton icon="log-out-outline" label="Clock out" onPress={() => push({ name: "clock-out", shiftId: live.id })} />
            <HeroButton icon="open-outline" label="Open" onPress={() => push({ name: "shift", shiftId: live.id })} />
          </View>
        </View>
      </FadeIn> : next ? <FadeIn index={1}>
        <Card>
          <Text style={type.eyebrow}>Next up</Text>
          <Pressy accessibilityRole="button" accessibilityLabel={`Next shift with ${next.participantName}. Open it.`} onPress={() => push({ name: "shift", shiftId: next.id })} scaleTo={0.98} style={styles.nextRow}>
            <View style={styles.fill}>
              <Text style={type.heading} numberOfLines={1}>{next.participantName}</Text>
              <Text style={type.small}>{formatDayShort(next.startsAt)} · {formatTimeRange(next.startsAt, next.endsAt)}{next.location ? ` · ${next.location}` : ""}</Text>
            </View>
            <Icon name="chevron-forward" size={18} color={colors.subtle} />
          </Pressy>
          {canClockIn ? <Button label={busy === next.id ? "Clocking in…" : "Clock in"} icon="play-circle" loading={busy === next.id} onPress={() => confirmClockIn(next)} />
            : <Text style={type.small}>You can clock in from 30 minutes before {formatTime(next.startsAt)}.</Text>}
        </Card>
      </FadeIn> : null}

      {offers.length ? <FadeIn index={2}>
        <SectionTitle title={offers.length === 1 ? "A shift is offered to you" : `${offers.length} shifts are offered to you`} />
        {offers.map((offer) => <Card key={offer.id} style={styles.offer}>
          <Text style={type.heading}>{offer.startsAt ? `${formatDayShort(offer.startsAt)} · ${formatTimeRange(offer.startsAt, offer.endsAt ?? offer.startsAt)}` : "Open shift"}</Text>
          <Text style={type.small}>{[offer.participantName, offer.location].filter(Boolean).join(" · ")}{offer.expiresAt ? ` · answer by ${formatDayShort(offer.expiresAt)}, ${formatTime(offer.expiresAt)}` : ""}</Text>
          {offer.message ? <Text style={type.body}>“{offer.message}”</Text> : null}
          <View style={styles.offerActions}>
            <Button label="Take it" icon="checkmark" size="md" style={styles.fill} onPress={() => void answer(offer, "accept")} />
            <Button label="Not this time" size="md" variant="secondary" style={styles.fill} onPress={() => void answer(offer, "decline")} />
          </View>
        </Card>)}
      </FadeIn> : null}
    </> : null}

    {/* ── What needs this person ── */}
    {feed === null ? <View style={styles.gap}><Skeleton height={18} width="40%" /><Skeleton height={64} rounded={radius.lg} /><Skeleton height={64} rounded={radius.lg} /></View>
      : needsYou.length ? <FadeIn index={3}>
        <SectionTitle title="Needs you" />
        <Card style={styles.feed}>
          {needsYou.map((item) => {
            const go = goFor(item);
            const tone = item.severity === "urgent" ? colors.danger : item.severity === "warning" ? colors.warning : colors.info;
            return <Pressy key={item.id} accessibilityRole="button" accessibilityLabel={`${item.title}. ${item.detail}`} accessibilityHint={go ? "Opens it" : "Open VivaWorkbench on the web for this one"} onPress={() => follow(item)} scaleTo={0.98} style={styles.feedRow}>
              <View style={[styles.feedDot, { backgroundColor: tone }, item.read && styles.feedDotRead]} />
              <View style={styles.fill}>
                <Text style={styles.feedTitle} numberOfLines={2}>{item.title}</Text>
                <Text style={type.small} numberOfLines={2}>{item.detail}</Text>
                <Text style={styles.feedWhen}>{formatRelative(item.at)}{go ? "" : " · on the web"}</Text>
              </View>
              {go ? <Icon name="chevron-forward" size={18} color={colors.subtle} /> : <Icon name="desktop-outline" size={16} color={colors.subtle} />}
            </Pressy>;
          })}
        </Card>
      </FadeIn> : null}

    {/* ── Running the business ── */}
    {can.seesRoster ? <FadeIn index={4} style={styles.gap}>
      <SectionTitle title="Today at a glance" action="Roster" onAction={() => push({ name: "roster-day" })} />
      {rosterError ? <Banner tone="danger" message={rosterError} /> : null}
      {glance ? <View style={styles.stats}>
        <Stat value={glance.today.length} label="Shifts today" onPress={() => push({ name: "roster-day" })} />
        <Stat value={glance.onNow.length} label="Working now" tone="brand" onPress={() => push({ name: "roster-day" })} />
        <Stat value={glance.open.length} label={glance.open.length === 1 ? "Open shift" : "Open shifts"} tone={glance.open.length ? "danger" : undefined} onPress={() => push({ name: "roster-day" })} />
      </View> : !rosterError ? <View style={styles.stats}><Skeleton height={78} rounded={radius.lg} style={styles.fill} /><Skeleton height={78} rounded={radius.lg} style={styles.fill} /><Skeleton height={78} rounded={radius.lg} style={styles.fill} /></View> : null}
      {glance?.late.length ? <Banner tone="warning" title={`${glance.late.length} ${glance.late.length === 1 ? "worker hasn't" : "workers haven't"} clocked in`} message={glance.late.map((shift) => `${shift.workerName ?? "Someone"} with ${shift.participantName}, from ${formatTime(shift.startsAt)}`).join("\n")} /> : null}
      {glance?.onNow.length ? <Card>
        <Text style={type.label}>Working now</Text>
        {glance.onNow.slice(0, 5).map((shift) => <ListRow key={shift.id} title={shift.workerName ?? "A worker"} subtitle={`With ${shift.participantName} · until ${formatTime(shift.endsAt)}`} left={<Avatar first={shift.workerName?.split(" ")[0]} last={shift.workerName?.split(" ")[1]} size={36} />} right={<PulseDot color={colors.brand} size={8} />} />)}
      </Card> : null}
      {can.fillsShifts && glance?.open.length ? <Card>
        <View style={styles.cardHead}><Text style={type.label}>Open shifts to fill</Text>{glance.open.length > 3 ? <Text style={styles.more}>{glance.open.length - 3} more on the roster</Text> : null}</View>
        {glance.open.slice(0, 3).map((shift) => <ListRow key={shift.id} title={shift.participantName} subtitle={`${formatDayShort(shift.startsAt)} · ${formatTimeRange(shift.startsAt, shift.endsAt)}${shift.status === "draft" ? " · draft" : ""}`}
          onPress={() => push({ name: "fill-shift", shiftId: shift.id, shift, onFilled: () => void load() })} label={`Fill the shift with ${shift.participantName}`}
          left={<View style={[styles.resultIcon, styles.openIcon]}><Icon name="person-add-outline" size={18} color={colors.danger} /></View>} right={<Text style={styles.fillText}>Fill</Text>} />)}
      </Card> : null}
    </FadeIn> : null}

    {can.seesAiCredits ? <FadeIn index={5} style={styles.gap}>
      <AiCreditsCard data={credits} loading={creditsLoading} />
    </FadeIn> : null}

    <FadeIn index={6} style={styles.gap}>
      <SectionTitle title="Shortcuts" />
      <TileGrid>
        {can.worksShifts ? <>
          <Tile icon="create-outline" label="Write a shift note" hint={live ? `For ${live.participantName}` : "Pick a shift"} tone="brand" onPress={() => live ? push({ name: "note-editor", shiftId: live.id }) : setTab("shifts")} />
          <Tile icon="warning-outline" label="Report an incident" hint="Takes a few minutes" onPress={() => push({ name: "report-incident", shiftId: live?.id })} />
          <Tile icon="car-outline" label="Claim km or expenses" hint={live ? "On this shift" : lastWorked ? `On ${formatDayShort(lastWorked.startsAt)}` : "On a shift you worked"} onPress={() => { const shift = live ?? lastWorked; if (shift) push({ name: "claims", shiftId: shift.id, title: shift.participantName }); else push({ name: "my-pay" }); }} />
          <Tile icon="time-outline" label="When I can work" hint="Hours and time off" onPress={() => push({ name: "availability" })} />
          <Tile icon="receipt-outline" label="Latest payslip" hint={pay?.lastPayslip ? `${formatMoney(pay.lastPayslip.gross)} · ${formatDayShort(pay.lastPayslip.date)}` : "Pay and timesheets"} onPress={() => pay?.lastPayslip ? push({ name: "payslip", payslipId: pay.lastPayslip.id }) : push({ name: "my-pay" })} />
          <Tile icon="document-text-outline" label="My notes" hint={returnedNotes ? "Some need changes" : "Notes you've written"} count={returnedNotes} tone={returnedNotes ? "danger" : "neutral"} onPress={() => push({ name: "my-notes" })} />
        </> : <Tile icon="warning-outline" label="Report an incident" hint="Takes a few minutes" onPress={() => push({ name: "report-incident" })} />}
        {can.approves ? <Tile icon="checkmark-done-circle-outline" label="Approvals" hint="Notes, timesheets, claims" count={work.todo} tone={work.todo ? "danger" : "neutral"} onPress={() => push({ name: "todo" })} /> : null}
        {can.seesRoster ? <Tile icon="today-outline" label="Roster" hint="Who's working, day by day" onPress={() => push({ name: "roster-day" })} /> : null}
        {can.seesTeam ? <Tile icon="people-outline" label="Team" hint="Call, text or email" onPress={() => push({ name: "team" })} /> : null}
        {can.seesParticipants ? <Tile icon="heart-outline" label="Participants" hint="Contacts and alerts" onPress={() => push({ name: "participants" })} /> : null}
        {can.seesAllIncidents ? <Tile icon="alert-circle-outline" label="Incidents" hint={waiting.toNotify ? `${waiting.toNotify} to tell the Commission` : "Reports to review"} count={(waiting.incidents ?? 0) + (waiting.toNotify ?? 0)} tone={waiting.toNotify ? "danger" : "neutral"} onPress={() => push({ name: "incidents-review" })} /> : null}
        {can.seesBots ? <Tile icon="sparkles-outline" label="Bots" hint={botsNeeding ? "Waiting on you" : "What they did today"} count={botsNeeding} onPress={() => push({ name: "bots" })} /> : null}
        <Tile icon="library-outline" label="Policies" hint={policiesToRead ? "Waiting for you to read" : "Policies and procedures"} count={policiesToRead} tone={policiesToRead ? "danger" : "neutral"} onPress={() => push({ name: "policies" })} />
        {can.worksShifts ? <Tile icon="shield-checkmark-outline" label="My incident reports" hint="Where each is up to" onPress={() => push({ name: "my-incidents" })} /> : null}
      </TileGrid>
    </FadeIn>
  </ScrollView>;
}

function HeroButton({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  return <Pressy accessibilityRole="button" accessibilityLabel={label} onPress={onPress} scaleTo={0.94} style={styles.heroButton}>
    <Icon name={icon} size={16} color={colors.primaryText} /><Text style={styles.heroButtonText}>{label}</Text>
  </Pressy>;
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: space.xl, paddingBottom: 48, gap: space.lg },
  chipRow: { paddingTop: space.md },
  hello: { gap: 4 },
  fill: { flex: 1 },
  gap: { gap: space.md },
  stats: { flexDirection: "row", gap: space.md },
  resultIcon: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center" },
  openIcon: { backgroundColor: colors.dangerSoft },
  fillText: { fontSize: 14, fontWeight: "800", color: colors.primaryText },
  cardHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  more: { fontSize: 12.5, color: colors.muted },
  hero: { backgroundColor: colors.brand, borderRadius: radius.xl, padding: space.xl, gap: 6, shadowColor: colors.primary, shadowOpacity: 0.3, shadowRadius: 16, shadowOffset: { width: 0, height: 8 }, elevation: 4 },
  heroTop: { flexDirection: "row", alignItems: "center", gap: 10 },
  heroEyebrow: { color: colors.white, fontSize: 11, fontWeight: "800", letterSpacing: 1.1 },
  heroTitle: { color: colors.white, fontSize: 24, fontWeight: "800", letterSpacing: -0.5 },
  heroBody: { color: "#fff3ea", fontSize: 14, lineHeight: 20 },
  heroActions: { flexDirection: "row", flexWrap: "wrap", gap: space.sm, marginTop: space.sm },
  heroButton: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: colors.white, borderRadius: radius.pill, paddingHorizontal: 14, paddingVertical: 9 },
  heroButtonText: { color: colors.primaryText, fontWeight: "800", fontSize: 14 },
  nextRow: { flexDirection: "row", alignItems: "center", gap: space.md },
  offer: { borderColor: colors.primaryTint },
  offerActions: { flexDirection: "row", gap: space.sm },
  feed: { gap: 0, paddingVertical: space.sm },
  feedRow: { flexDirection: "row", alignItems: "center", gap: space.md, paddingVertical: space.md },
  feedDot: { width: 10, height: 10, borderRadius: 5 },
  feedDotRead: { opacity: 0.25 },
  feedTitle: { fontSize: 15, fontWeight: "700", color: colors.ink },
  feedWhen: { fontSize: 12, color: colors.subtle, marginTop: 2 },
});
