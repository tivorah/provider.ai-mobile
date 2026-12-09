import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Animated, Image, StyleSheet, Text, View } from "react-native";
import * as SecureStore from "expo-secure-store";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider, useSafeAreaInsets } from "react-native-safe-area-context";
import { ApiError, errorMessage, onUnauthorized, setWorkspace, workerApi, type Principal, type Shift } from "./src/api";
import { can } from "./src/access";
import { SessionContext, type Session } from "./src/app-context";
import { AppShell } from "./src/AppShell";
import { Button } from "./src/components/Button";
import { FadeIn } from "./src/components/FadeIn";
import { Icon } from "./src/components/Icon";
import { SignInScreen } from "./src/screens/SignInScreen";
import { colors, space } from "./src/theme";
import { watchForCrashes } from "./src/crashReports";

watchForCrashes();

const SESSION_KEY = "provider_ai_worker_session";
/** The business the worker last chose, for people who work for more than one. */
const WORKSPACE_KEY = "provider_ai_worker_workspace";

/** A short message that drops in at the top and leaves by itself. */
function Toast({ message, onDone }: { message: string; onDone: () => void }) {
  const insets = useSafeAreaInsets();
  const progress = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    progress.setValue(0);
    const run = Animated.sequence([
      Animated.spring(progress, { toValue: 1, useNativeDriver: true, speed: 16, bounciness: 6 }),
      Animated.delay(2600),
      Animated.timing(progress, { toValue: 0, duration: 220, useNativeDriver: true }),
    ]);
    run.start(({ finished }) => { if (finished) onDone(); });
    return () => run.stop();
  }, [message, onDone, progress]);
  return <Animated.View pointerEvents="none" accessibilityLiveRegion="polite" style={[styles.toast, { top: insets.top + 8, opacity: progress, transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [-30, 0] }) }] }]}>
    <Icon name="swap-horizontal" size={17} color={colors.white} />
    <Text style={styles.toastText} numberOfLines={2}>{message}</Text>
  </Animated.View>;
}

type Phase = { name: "booting" } | { name: "offline"; message: string } | { name: "signed-out"; notice?: string } | { name: "signed-in"; token: string; principal: Principal };

function Splash({ message, onRetry }: { message?: string; onRetry?: () => void }) {
  return <View style={styles.splash}>
    <StatusBar style="light" />
    <FadeIn style={styles.splashInner}>
      <View style={styles.mark}><Image source={require("./assets/vivaworkbench-mark.png")} style={styles.markImage} accessibilityIgnoresInvertColors /></View>
      <Text style={styles.splashTitle}>VivaWorkbench</Text>
      {message ? <>
        <Text style={styles.splashMessage}>{message}</Text>
        {onRetry ? <Button label="Try again" icon="refresh" variant="dark" size="md" onPress={onRetry} /> : null}
      </> : <ActivityIndicator color={colors.white} style={styles.spinner} />}
    </FadeIn>
  </View>;
}

export default function App() {
  const [phase, setPhase] = useState<Phase>({ name: "booting" });
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [shiftsState, setShiftsState] = useState<Session["shiftsState"]>("loading");
  const [shiftsError, setShiftsError] = useState("");
  const [notesVersion, setNotesVersion] = useState(0);
  const tokenRef = useRef<string | null>(null);
  const workspaceRef = useRef<string | undefined>(undefined);
  const [toast, setToast] = useState("");
  const clearToast = useCallback(() => setToast(""), []);

  /** Remember which business is showing, and send it with every request. */
  const chooseWorkspace = useCallback(async (organisationId: string | undefined) => {
    workspaceRef.current = organisationId;
    setWorkspace(organisationId);
    if (organisationId) await SecureStore.setItemAsync(WORKSPACE_KEY, organisationId).catch(() => undefined);
    else await SecureStore.deleteItemAsync(WORKSPACE_KEY).catch(() => undefined);
  }, []);

  const endSession = useCallback(async (notice?: string) => {
    tokenRef.current = null;
    await SecureStore.deleteItemAsync(SESSION_KEY).catch(() => undefined);
    await chooseWorkspace(undefined);
    setShifts([]); setShiftsState("loading"); setShiftsError("");
    setPhase({ name: "signed-out", notice });
  }, [chooseWorkspace]);

  /** Whether the person showing works shifts here; people who only run the business have no shifts of their own to load. */
  const worksShiftsRef = useRef(true);
  const loadShifts = useCallback(async (token: string) => {
    const workspace = workspaceRef.current;
    if (!worksShiftsRef.current) { setShifts([]); setShiftsState("ready"); setShiftsError(""); return; }
    try {
      const roster = await workerApi.shifts(token);
      // Signed out, or switched business, while this was loading: it belongs to someone else's screen now.
      if (tokenRef.current !== token || workspaceRef.current !== workspace) return;
      setShifts(roster); setShiftsState("ready"); setShiftsError("");
    } catch (cause) {
      if (tokenRef.current !== token || workspaceRef.current !== workspace) return;
      setShiftsError(errorMessage(cause, "Couldn't load your shifts."));
      setShiftsState((current) => (current === "ready" ? "ready" : "error"));
    }
  }, []);

  const startSession = useCallback(async (token: string, principal: Principal) => {
    tokenRef.current = token;
    worksShiftsRef.current = can(principal, "roster", "perform");
    // Whatever business the server answered with is the one showing (the saved choice may no longer be allowed).
    await chooseWorkspace(principal.organisation.id);
    setShifts([]);
    setShiftsState("loading");
    setPhase({ name: "signed-in", token, principal });
    void loadShifts(token);
  }, [loadShifts, chooseWorkspace]);

  const restore = useCallback(async () => {
    setPhase({ name: "booting" });
    const saved = await SecureStore.getItemAsync(SESSION_KEY).catch(() => null);
    if (!saved) { setPhase({ name: "signed-out" }); return; }
    const savedWorkspace = await SecureStore.getItemAsync(WORKSPACE_KEY).catch(() => null);
    workspaceRef.current = savedWorkspace ?? undefined;
    setWorkspace(savedWorkspace ?? undefined);
    try {
      await startSession(saved, await workerApi.me(saved));
    } catch (cause) {
      if (cause instanceof ApiError && (cause.code === "NETWORK" || cause.code === "TIMEOUT" || cause.status >= 500)) {
        setPhase({ name: "offline", message: cause.message });
        return;
      }
      await endSession(cause instanceof ApiError && cause.code === "ACCESS_SUSPENDED" ? cause.message : undefined);
    }
  }, [endSession, startSession]);

  useEffect(() => { void restore(); }, [restore]);

  // Any request that finds the session expired, revoked or suspended returns the worker to sign in.
  useEffect(() => {
    onUnauthorized((error) => {
      if (!tokenRef.current) return;
      void endSession(error.code === "ACCESS_SUSPENDED" ? error.message : "Your session has ended. Please sign in again.");
    });
    return () => onUnauthorized(undefined);
  }, [endSession]);

  async function signIn(token: string, principal: Principal) {
    await SecureStore.setItemAsync(SESSION_KEY, token);
    await startSession(token, principal);
  }

  const session = useMemo<Session | null>(() => {
    if (phase.name !== "signed-in") return null;
    const { token, principal } = phase;
    return {
      token, principal, shifts, shiftsState, shiftsError, notesVersion,
      refreshShifts: () => loadShifts(token),
      upsertShift: (shift) => setShifts((current) => current.some((item) => item.id === shift.id) ? current.map((item) => item.id === shift.id ? { ...item, ...shift } : item) : [...current, shift]),
      notesChanged: () => setNotesVersion((value) => value + 1),
      announce: setToast,
      switchBusiness: async (organisationId, name) => {
        const previous = workspaceRef.current;
        await chooseWorkspace(organisationId);
        try {
          const next = await workerApi.me(token);
          await startSession(token, next);
          setToast(next.organisation.id === organisationId ? `Now showing ${next.organisation.name}` : `${name ?? "That business"} isn't available any more. Showing ${next.organisation.name}.`);
        } catch (cause) {
          await chooseWorkspace(previous);
          throw cause;
        }
      },
      signOut: async () => {
        await workerApi.logout(token);
        await endSession();
      },
    };
  }, [phase, shifts, shiftsState, shiftsError, notesVersion, loadShifts, endSession, chooseWorkspace, startSession]);

  return <SafeAreaProvider>
    {phase.name === "booting" ? <Splash />
      : phase.name === "offline" ? <Splash message={phase.message} onRetry={restore} />
      : phase.name === "signed-out" ? <><StatusBar style="light" /><SignInScreen onSignedIn={signIn} notice={phase.notice} /></>
      : session ? <SessionContext.Provider value={session}><StatusBar style="dark" /><AppShell key={session.principal.organisation.id} /></SessionContext.Provider> : null}
    {toast ? <Toast message={toast} onDone={clearToast} /> : null}
  </SafeAreaProvider>;
}

const styles = StyleSheet.create({
  splash: { flex: 1, backgroundColor: colors.brand, alignItems: "center", justifyContent: "center", padding: space.xxl },
  splashInner: { alignItems: "center", gap: space.md },
  mark: { width: 72, height: 72, borderRadius: 22, backgroundColor: colors.white, alignItems: "center", justifyContent: "center" },
  markImage: { width: 50, height: 50 },
  splashTitle: { color: colors.white, fontSize: 26, fontWeight: "800", letterSpacing: -0.5 },
  splashMessage: { color: "#fff3ea", fontSize: 15, lineHeight: 22, textAlign: "center", marginBottom: space.sm },
  spinner: { marginTop: space.md },
  toast: { position: "absolute", left: space.xl, right: space.xl, flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: colors.ink, borderRadius: 16, paddingHorizontal: space.lg, paddingVertical: 13, shadowColor: "#000", shadowOpacity: 0.2, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 6 },
  toastText: { flex: 1, color: colors.white, fontSize: 14, fontWeight: "700" },
});
