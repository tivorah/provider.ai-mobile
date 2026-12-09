import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { errorMessage, workerApi, type Workspace, type Workspaces } from "../api";
import { useNavigation, useSession } from "../app-context";
import { colors, radius, space, type } from "../theme";
import { Banner } from "./Banner";
import { Icon } from "./Icon";
import { Pressy } from "./Pressy";
import { Skeleton } from "./Skeleton";

const letters = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((word) => word[0]).join("").toUpperCase() || "?";

/** The businesses this sign-in works for. Re-read whenever it is shown. */
export function useBusinesses(active = true) {
  const { token } = useSession();
  const [data, setData] = useState<Workspaces | null>(null);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    try { setData(await workerApi.workspaces(token)); setError(""); }
    catch (cause) { setError(errorMessage(cause, "Couldn't load your businesses.")); }
  }, [token]);
  useEffect(() => { if (active) void load(); }, [active, load]);
  return { data, error, reload: load };
}

/**
 * Every business on this sign-in: the one showing is ticked, a tap switches to another. Businesses where the person
 * does not work shifts (a manager role) are listed but point to the web. Ends with "Add a business with a code".
 */
export function BusinessList({ businesses, onPicked, onAdd, onLeave }: { businesses: ReturnType<typeof useBusinesses>; onPicked?: () => void; onAdd: () => void; /** Shown as a Leave button on each business when there is more than one. */ onLeave?: (item: Workspace) => void }) {
  const { principal, switchBusiness } = useSession();
  const [switching, setSwitching] = useState<string | null>(null);
  const [problem, setProblem] = useState("");
  const { data, error, reload } = businesses;

  async function pick(item: Workspace) {
    if (item.id === principal.organisation.id || switching) return;
    setSwitching(item.id); setProblem("");
    try { await switchBusiness(item.id, item.name); onPicked?.(); }
    catch (cause) { setProblem(errorMessage(cause, `Couldn't switch to ${item.name}.`)); void reload(); }
    finally { setSwitching(null); }
  }

  const full = data ? data.workerCount >= data.workerLimit : false;
  return <View style={styles.list}>
    {problem ? <Banner tone="danger" message={problem} /> : null}
    {error && !data ? <Banner tone="danger" title="Couldn't load your businesses" message={error} /> : null}
    {!data && !error ? [0, 1].map((key) => <View key={key} style={styles.row}><Skeleton width={42} height={42} rounded={13} /><View style={styles.fill}><Skeleton width="60%" height={15} /><Skeleton width="35%" height={11} style={styles.gap} /></View></View>) : null}
    {data?.workspaces.map((item) => {
      const current = item.id === principal.organisation.id;
      return <Pressy key={item.id} accessibilityRole="button" accessibilityState={{ selected: current, busy: switching === item.id }}
        accessibilityLabel={`${item.name}, ${item.roleName}${current ? ", showing now" : ", switch to it"}`}
        onPress={() => void pick(item)} scaleTo={0.98} style={[styles.row, current && styles.current]}>
        <View style={[styles.avatar, current && styles.avatarCurrent]}><Text style={[styles.avatarText, current && styles.avatarTextCurrent]}>{letters(item.name)}</Text></View>
        <View style={styles.fill}>
          <Text style={styles.name} numberOfLines={1}>{item.name}</Text>
          <Text style={[styles.role, { color: current ? colors.primaryText : colors.muted }]} numberOfLines={1}>{current ? `Showing now · ${item.roleName}` : item.roleName}</Text>
        </View>
        {switching === item.id ? <ActivityIndicator color={colors.brand} /> : current ? <Icon name="checkmark-circle" size={24} color={colors.brand} /> : <Icon name="swap-horizontal" size={20} color={colors.subtle} />}
        {onLeave && data.workspaces.length > 1 ? <Pressy accessibilityRole="button" accessibilityLabel={`Leave ${item.name}`} onPress={() => onLeave(item)} scaleTo={0.94} hitSlop={8} style={styles.leave}>
          <Icon name="log-out-outline" size={15} color={colors.muted} /><Text style={styles.leaveText}>Leave</Text>
        </Pressy> : null}
      </Pressy>;
    })}
    <Pressy accessibilityRole="button" accessibilityLabel="Add a business with a code" accessibilityHint={full ? "You have reached the most businesses for one sign-in" : undefined} onPress={onAdd} scaleTo={0.98} style={[styles.row, styles.add]}>
      <View style={styles.addIcon}><Icon name="add" size={22} color={colors.primaryText} /></View>
      <View style={styles.fill}>
        <Text style={styles.addText}>Add a business with a code</Text>
        {data ? <Text style={styles.role}>{full ? `You work for ${data.workerLimit} businesses, the most one sign-in can hold` : `For when another business uses VivaWorkbench too · ${data.workerCount} of ${data.workerLimit}`}</Text> : null}
      </View>
      <Icon name="chevron-forward" size={18} color={colors.subtle} />
    </Pressy>
  </View>;
}

/** A sheet from the bottom with the business list, opened from the business chip at the top of Shifts. */
export function BusinessSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const { push } = useNavigation();
  const businesses = useBusinesses(visible);
  return <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
    <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close" accessibilityRole="button" />
    <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, space.lg) + space.sm }]}>
      <View style={styles.handle} />
      <Text style={type.title}>Your businesses</Text>
      <Text style={[type.small, styles.subtitle]}>{businesses.data ? `Signed in as ${businesses.data.linkedThrough}. Your shifts, notes and pay are shown for one business at a time.` : "Your shifts, notes and pay are shown for one business at a time."}</Text>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent}>
        <BusinessList businesses={businesses} onPicked={onClose} onAdd={() => { onClose(); push({ name: "add-business" }); }} />
      </ScrollView>
    </View>
  </Modal>;
}

/** The chip at the top of Shifts: which business is showing, and the way to switch. */
export function BusinessChip({ onPress }: { onPress: () => void }) {
  const { principal } = useSession();
  return <Pressy accessibilityRole="button" accessibilityLabel={`Business: ${principal.organisation.name}. Switch business`} onPress={onPress} scaleTo={0.96} style={styles.chip} hitSlop={6}>
    <View style={styles.chipDot}><Text style={styles.chipLetters}>{letters(principal.organisation.name)}</Text></View>
    <Text style={styles.chipText} numberOfLines={1}>{principal.organisation.name}</Text>
    <Icon name="chevron-down" size={15} color={colors.primaryText} />
  </Pressy>;
}

const styles = StyleSheet.create({
  fill: { flex: 1 }, gap: { marginTop: 6 },
  list: { gap: space.sm },
  row: { flexDirection: "row", alignItems: "center", gap: space.md, backgroundColor: colors.surface, borderRadius: radius.lg, padding: space.md + 2, borderWidth: 1, borderColor: colors.border },
  current: { borderColor: colors.brand, backgroundColor: "#fffaf6" },
  avatar: { width: 42, height: 42, borderRadius: 13, backgroundColor: colors.surfaceMuted, alignItems: "center", justifyContent: "center" },
  avatarCurrent: { backgroundColor: colors.brand }, avatarMuted: { opacity: 0.6 },
  avatarText: { fontSize: 15, fontWeight: "800", color: colors.text }, avatarTextCurrent: { color: colors.white },
  name: { fontSize: 15.5, fontWeight: "700", color: colors.ink }, muted: { color: colors.muted },
  role: { fontSize: 12.5, fontWeight: "600", color: colors.muted, marginTop: 2 },
  add: { borderStyle: "dashed", borderColor: colors.primaryTint, backgroundColor: colors.primarySoft },
  addIcon: { width: 42, height: 42, borderRadius: 13, backgroundColor: colors.white, alignItems: "center", justifyContent: "center" },
  addText: { fontSize: 15, fontWeight: "800", color: colors.primaryText },
  backdrop: { flex: 1, backgroundColor: "rgba(15,18,28,0.45)" },
  sheet: { backgroundColor: colors.background, borderTopLeftRadius: 26, borderTopRightRadius: 26, paddingHorizontal: space.xl, paddingTop: space.sm, maxHeight: "80%", gap: space.xs },
  handle: { alignSelf: "center", width: 42, height: 5, borderRadius: 3, backgroundColor: colors.borderStrong, marginBottom: space.md },
  subtitle: { marginBottom: space.md },
  scroll: { flexGrow: 0 }, scrollContent: { paddingBottom: space.sm },
  leave: { flexDirection: "row", alignItems: "center", gap: 3, paddingHorizontal: 8, paddingVertical: 6, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border },
  leaveText: { fontSize: 12, fontWeight: "700", color: colors.muted },
  chip: { flexDirection: "row", alignItems: "center", gap: 7, alignSelf: "flex-start", maxWidth: "100%", backgroundColor: colors.primarySoft, borderRadius: radius.pill, paddingLeft: 4, paddingRight: 12, paddingVertical: 4, borderWidth: 1, borderColor: colors.primaryTint },
  chipDot: { width: 24, height: 24, borderRadius: 12, backgroundColor: colors.brand, alignItems: "center", justifyContent: "center" },
  chipLetters: { color: colors.white, fontSize: 10.5, fontWeight: "800" },
  chipText: { flexShrink: 1, color: colors.primaryText, fontWeight: "800", fontSize: 13.5 },
});
