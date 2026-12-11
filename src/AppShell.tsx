import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Animated, BackHandler, Easing, StyleSheet, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { workerApi } from "./api";
import { NavigationContext, useSession, type Navigation, type Route } from "./app-context";
import { FadeIn } from "./components/FadeIn";
import { TabBar, type TabKey } from "./components/TabBar";
import { ClockOutScreen } from "./screens/ClockOutScreen";
import { IncidentDetailScreen } from "./screens/IncidentDetailScreen";
import { MyIncidentsScreen } from "./screens/MyIncidentsScreen";
import { MyNotesScreen } from "./screens/MyNotesScreen";
import { NoteDetailScreen } from "./screens/NoteDetailScreen";
import { NoteEditorScreen } from "./screens/NoteEditorScreen";
import { AddBusinessScreen } from "./screens/AddBusinessScreen";
import { CombineSignInsScreen } from "./screens/CombineSignInsScreen";
import { DeleteAccountScreen } from "./screens/DeleteAccountScreen";
import { LinkCodeScreen } from "./screens/LinkCodeScreen";
import { PayScreen } from "./screens/PayScreen";
import { PoliciesScreen, PolicyDetailScreen } from "./screens/PoliciesScreen";
import { AddWorkerScreen } from "./screens/AddWorkerScreen";
import { PayslipScreen } from "./screens/PayslipScreen";
import { ClaimsScreen } from "./screens/ClaimsScreen";
import { ProfileScreen } from "./screens/ProfileScreen";
import { ReportIncidentScreen } from "./screens/ReportIncidentScreen";
import { ShiftDetailScreen } from "./screens/ShiftDetailScreen";
import { ShiftsScreen } from "./screens/ShiftsScreen";
import { colors } from "./theme";
import { AvailabilityScreen } from "./screens/AvailabilityScreen";
import type { Abilities } from "./access";
import { Header } from "./components/Header";
import { BotsScreen } from "./screens/BotsScreen";
import { FillShiftScreen } from "./screens/FillShiftScreen";
import { HomeScreen } from "./screens/HomeScreen";
import { IncidentsReviewScreen } from "./screens/IncidentsReviewScreen";
import { ParticipantsScreen } from "./screens/ParticipantsScreen";
import { PersonScreen, TeamScreen } from "./screens/TeamScreen";
import { RosterDayScreen } from "./screens/RosterDayScreen";
import { TodoScreen } from "./screens/TodoScreen";
import { useNavigation } from "./app-context";
import { useWork, WorkProvider } from "./work";

interface Entry { key: number; route: Route; leaving?: boolean; /** The screen this one replaces, removed once this one has slid in. */ replaces?: number }

/** One pushed screen: slides in from the right on mount and out again when popped. */
function StackLayer({ entry, onExited, children }: { entry: Entry; onExited: (key: number) => void; children: ReactNode }) {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const progress = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(progress, { toValue: 1, duration: 280, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start(() => {
      if (entry.replaces !== undefined) onExited(entry.replaces);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [progress]);
  useEffect(() => {
    if (!entry.leaving) return;
    Animated.timing(progress, { toValue: 0, duration: 220, easing: Easing.in(Easing.cubic), useNativeDriver: true }).start(() => onExited(entry.key));
  }, [entry.leaving, entry.key, onExited, progress]);
  return <Animated.View
    pointerEvents={entry.leaving ? "none" : "auto"}
    style={[StyleSheet.absoluteFill, styles.layer, { paddingTop: insets.top, paddingBottom: insets.bottom, transform: [{ translateX: progress.interpolate({ inputRange: [0, 1], outputRange: [width, 0] }) }] }]}
  >{children}</Animated.View>;
}

function renderRoute(route: Route) {
  switch (route.name) {
    case "shift": return <ShiftDetailScreen shiftId={route.shiftId} />;
    case "clock-out": return <ClockOutScreen shiftId={route.shiftId} />;
    case "note-editor": return <NoteEditorScreen shiftId={route.shiftId} note={route.note} />;
    case "note": return <NoteDetailScreen noteId={route.noteId} initial={route.note} />;
    case "report-incident": return <ReportIncidentScreen shiftId={route.shiftId} onReported={route.onReported} />;
    case "my-incidents": return <MyIncidentsScreen />;
    case "incident": return <IncidentDetailScreen incidentId={route.incidentId} />;
    case "add-business": return <AddBusinessScreen />;
    case "link-code": return <LinkCodeScreen />;
    case "combine-sign-ins": return <CombineSignInsScreen />;
    case "delete-account": return <DeleteAccountScreen />;
    case "policies": return <PoliciesScreen />;
    case "policy": return <PolicyDetailScreen documentId={route.documentId} />;
    case "add-worker": return <AddWorkerScreen onAdded={route.onAdded} />;
    case "payslip": return <PayslipScreen payslipId={route.payslipId} />;
    case "availability": return <AvailabilityScreen />;
    case "claims": return <ClaimsScreen shiftId={route.shiftId} title={route.title} />;
    case "roster-day": return <RosterDayScreen day={route.day} pushed />;
    case "fill-shift": return <FillShiftScreen shiftId={route.shiftId} initial={route.shift} onFilled={route.onFilled} />;
    case "participants": return <ParticipantsScreen search={route.search} />;
    case "person": return <PersonScreen person={route.person} />;
    case "bots": return <BotsScreen />;
    case "incidents-review": return <IncidentsReviewScreen />;
    case "todo": return <TodoScreen pushed />;
    case "team": return <TeamScreen pushed />;
    case "my-pay": return <Pushed title="Pay"><PayScreen /></Pushed>;
    case "my-notes": return <Pushed title="My notes"><MyNotesScreen /></Pushed>;
  }
}

/** A tab screen opened from somewhere else, with a way back. */
function Pushed({ title, children }: { title: string; children: ReactNode }) {
  const { pop } = useNavigation();
  return <View style={styles.fill}><Header title={title} onBack={pop} />{children}</View>;
}

/**
 * The tabs a role needs, Home first and Me last, at most five. People who work shifts get their shifts, pay and notes;
 * people who run the business get the roster, their approvals and the team. Someone who does both gets their shifts and
 * the management tabs, with pay and notes one tap away on Home and Me.
 */
export function tabsFor(can: Abilities): TabKey[] {
  const middle: TabKey[] = [
    ...(can.worksShifts ? ["shifts" as const] : []),
    ...(can.seesRoster && !can.worksShifts ? ["roster" as const] : []),
    ...(can.approves ? ["todo" as const] : []),
    ...(can.seesTeam ? ["team" as const] : []),
    ...(can.worksShifts ? ["pay" as const, "notes" as const] : []),
  ];
  return ["home", ...middle.slice(0, 3), "profile"];
}

export function AppShell() {
  return <WorkProvider><Shell /></WorkProvider>;
}

function Shell() {
  const { token, notesVersion } = useSession();
  const work = useWork();
  const tabs = useMemo(() => tabsFor(work.can), [work.can]);
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<TabKey>("home");
  const [stack, setStack] = useState<Entry[]>([]);
  const [returned, setReturned] = useState(0);
  const sequence = useRef(0);

  const push = useCallback((route: Route) => setStack((current) => [...current, { key: ++sequence.current, route }]), []);
  const pop = useCallback(() => setStack((current) => {
    const index = current.map((entry) => !entry.leaving).lastIndexOf(true);
    if (index < 0) return current;
    return current.map((entry, position) => (position === index ? { ...entry, leaving: true } : entry));
  }), []);
  const replace = useCallback((route: Route) => setStack((current) => {
    const top = [...current].reverse().find((entry) => !entry.leaving);
    return [...current, { key: ++sequence.current, route, replaces: top?.key }];
  }), []);
  const onExited = useCallback((key: number) => setStack((current) => current.filter((entry) => entry.key !== key)), []);

  const replaced = new Set(stack.map((entry) => entry.replaces));
  const live = stack.filter((entry) => !entry.leaving && !replaced.has(entry.key)).length;
  useEffect(() => {
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      if (live > 0) { pop(); return true; }
      if (tab !== "home") { setTab("home"); return true; }
      return false;
    });
    return () => subscription.remove();
  }, [live, pop, tab]);

  // Badge on the My notes tab: notes a supervisor returned for changes. Only people who write notes have any.
  useEffect(() => {
    let active = true;
    if (!work.can.worksShifts) return;
    workerApi.myNotes(token, { status: "returned", limit: 1, offset: 0 })
      .then((page) => { if (active) setReturned(page.meta.total); })
      .catch(() => undefined);
    return () => { active = false; };
  }, [token, notesVersion, tab, work.can.worksShifts]);
  // Approvals waiting: refreshed whenever the person changes tab, so the badge stays honest.
  const { refresh } = work;
  useEffect(() => { void refresh(); }, [tab, refresh]);

  const navigation = useMemo<Navigation>(() => ({ tab, setTab, push, pop, replace }), [tab, push, pop, replace]);

  return <NavigationContext.Provider value={navigation}>
    <View style={styles.root}>
      <View style={[styles.fill, { paddingTop: insets.top }]}>
        <FadeIn key={tab} style={styles.fill} distance={6}>
          {tab === "home" ? <HomeScreen returnedNotes={returned} /> : tab === "shifts" ? <ShiftsScreen /> : tab === "roster" ? <RosterDayScreen /> : tab === "todo" ? <TodoScreen /> : tab === "team" ? <TeamScreen />
            : tab === "pay" ? <PayScreen /> : tab === "notes" ? <MyNotesScreen returnedCount={returned} /> : <ProfileScreen tabs={tabs} />}
        </FadeIn>
      </View>
      <TabBar tabs={tabs} active={tab} onChange={setTab} badges={{ notes: returned, todo: work.todo }} />
      {stack.map((entry) => <StackLayer key={entry.key} entry={entry} onExited={onExited}>{renderRoute(entry.route)}</StackLayer>)}
    </View>
  </NavigationContext.Provider>;
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  fill: { flex: 1 },
  layer: { backgroundColor: colors.background, shadowColor: "#000", shadowOpacity: 0.12, shadowRadius: 18, shadowOffset: { width: -4, height: 0 }, elevation: 8 },
});
