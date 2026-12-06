import { useCallback, useEffect, useMemo, useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { availabilityApi, errorMessage, type Availability, type AvailabilityWindow, type TimeOffInput } from "../api";
import { useNavigation, useSession } from "../app-context";
import { Banner } from "../components/Banner";
import { Button } from "../components/Button";
import { cardStyle } from "../components/Card";
import { Chip } from "../components/Chip";
import { FadeIn } from "../components/FadeIn";
import { Header } from "../components/Header";
import { Icon } from "../components/Icon";
import { Pressy } from "../components/Pressy";
import { ListSkeleton } from "../components/Skeleton";
import { TextField } from "../components/TextField";
import { colors, radius, space, type } from "../theme";

const days = [["Monday", "Mon"], ["Tuesday", "Tue"], ["Wednesday", "Wed"], ["Thursday", "Thu"], ["Friday", "Fri"], ["Saturday", "Sat"], ["Sunday", "Sun"]] as const;
const STEP = 30;
const toMinutes = (time: string) => { const [h, m] = time.split(":").map(Number); return (h ?? 0) * 60 + (m ?? 0); };
const fromMinutes = (minutes: number) => (minutes >= 1440 ? "24:00" : `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`);
const clock = (time: string) => { if (time === "24:00") return "midnight"; const minutes = toMinutes(time); const h = Math.floor(minutes / 60), m = minutes % 60; return `${h % 12 || 12}${m ? `:${String(m).padStart(2, "0")}` : ""} ${h < 12 ? "am" : "pm"}`; };
const presets: Array<{ label: string; windows: AvailabilityWindow[] }> = [
  { label: "Weekdays 9 to 5", windows: [1, 2, 3, 4, 5].map((weekday) => ({ weekday, starts: "09:00", ends: "17:00" })) },
  { label: "Weekdays 7 to 7", windows: [1, 2, 3, 4, 5].map((weekday) => ({ weekday, starts: "07:00", ends: "19:00" })) },
  { label: "Weekends", windows: [6, 7].map((weekday) => ({ weekday, starts: "00:00", ends: "24:00" })) },
  { label: "Any time", windows: [1, 2, 3, 4, 5, 6, 7].map((weekday) => ({ weekday, starts: "00:00", ends: "24:00" })) },
];
const isoDay = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
const dayName = new Intl.DateTimeFormat("en-AU", { weekday: "short" });
const dayNumber = new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "short" });
const longDay = (date: string) => new Intl.DateTimeFormat("en-AU", { weekday: "short", day: "numeric", month: "long" }).format(new Date(`${date}T12:00:00`));
const when = new Intl.DateTimeFormat("en-AU", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
const span = (startsOn: string, endsOn: string) => (startsOn === endsOn ? longDay(startsOn) : `${longDay(startsOn)} to ${longDay(endsOn)}`);
const same = (a: AvailabilityWindow[], b: AvailabilityWindow[]) => JSON.stringify(a) === JSON.stringify(b);

/** A time with − and + either side: easier with a thumb than a picker, and always on a half hour. */
function Stepper({ value, min, max, onChange, label }: { value: string; min: number; max: number; onChange: (value: string) => void; label: string }) {
  const minutes = toMinutes(value);
  return <View style={styles.stepper}>
    <Pressy accessibilityRole="button" accessibilityLabel={`${label} earlier`} disabled={minutes - STEP < min} onPress={() => onChange(fromMinutes(minutes - STEP))} hitSlop={6} scaleTo={0.9} style={[styles.stepButton, minutes - STEP < min && styles.dim]}><Icon name="remove" size={16} color={colors.ink} /></Pressy>
    <Text style={styles.stepValue} accessibilityLabel={`${label} ${clock(value)}`}>{clock(value)}</Text>
    <Pressy accessibilityRole="button" accessibilityLabel={`${label} later`} disabled={minutes + STEP > max} onPress={() => onChange(fromMinutes(minutes + STEP))} hitSlop={6} scaleTo={0.9} style={[styles.stepButton, minutes + STEP > max && styles.dim]}><Icon name="add" size={16} color={colors.ink} /></Pressy>
  </View>;
}

/**
 * When I can work: weekly hours and days away. Shifts are only offered in these hours (by the open-shift bot, Sage,
 * and when the roster is built from repeating schedules), and never on days away.
 */
export function AvailabilityScreen() {
  const { token } = useSession();
  const { pop } = useNavigation();
  const [data, setData] = useState<Availability | null>(null);
  const [draft, setDraft] = useState<AvailabilityWindow[]>([]);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [adding, setAdding] = useState(false);
  const [range, setRange] = useState<{ first?: string; last?: string }>({});
  const [kind, setKind] = useState<TimeOffInput["kind"]>("leave");
  const [note, setNote] = useState("");
  const [clashes, setClashes] = useState<Array<{ shiftId: string; startsAt: string }>>([]);

  const show = useCallback((next: Availability) => { setData(next); setDraft(next.windows.map((window) => ({ ...window }))); }, []);
  const load = useCallback(async () => {
    try { show(await availabilityApi.mine(token)); setError(""); }
    catch (cause) { setError(errorMessage(cause, "Couldn't load when you can work.")); }
  }, [token, show]);
  useEffect(() => { void load(); }, [load]);
  const refresh = async () => { setRefreshing(true); await load(); setRefreshing(false); };

  const dirty = Boolean(data && !(data.set && same(data.windows, draft)));
  const invalid = draft.some((window) => toMinutes(window.ends) <= toMinutes(window.starts));
  const strip = useMemo(() => Array.from({ length: 42 }, (_, index) => { const date = new Date(); date.setDate(date.getDate() + index); return isoDay(date); }), []);
  const change = (index: number, patch: Partial<AvailabilityWindow>) => setDraft((current) => current.map((window, at) => (at === index ? { ...window, ...patch } : window)));
  const toggleDay = (weekday: number) => setDraft((current) => (current.some((window) => window.weekday === weekday) ? current.filter((window) => window.weekday !== weekday) : [...current, { weekday, starts: "09:00", ends: "17:00" }].sort((a, b) => a.weekday - b.weekday || a.starts.localeCompare(b.starts))));
  const addHours = (weekday: number) => setDraft((current) => { const last = current.filter((window) => window.weekday === weekday).at(-1); const starts = last ? Math.min(toMinutes(last.ends === "24:00" ? "23:30" : last.ends), 1410) : 540; return [...current, { weekday, starts: fromMinutes(starts), ends: fromMinutes(Math.min(starts + 240, 1440)) }].sort((a, b) => a.weekday - b.weekday || a.starts.localeCompare(b.starts)); });

  const run = async (work: () => Promise<void>, fallback: string) => {
    setBusy(true); setError(""); setSaved("");
    try { await work(); } catch (cause) { setError(errorMessage(cause, fallback)); } finally { setBusy(false); }
  };
  const save = () => run(async () => { show(await availabilityApi.save(token, draft)); setSaved("Saved. Shifts are offered to you in these hours."); }, "Couldn't save your hours.");
  const clear = () => run(async () => { show(await availabilityApi.clear(token)); setSaved("Cleared. You count as available any time."); }, "Couldn't clear your hours.");
  const pick = (date: string) => setRange((current) => (!current.first || current.last || date < current.first ? { first: date } : { first: current.first, last: date }));
  const addTimeOff = () => run(async () => {
    const first = range.first!, last = range.last ?? range.first!;
    const result = await availabilityApi.addTimeOff(token, { startsOn: first, endsOn: last, kind, note: note.trim() });
    show(result.availability); setClashes(result.clashes); setAdding(false); setRange({}); setNote("");
    setSaved(result.clashes.length ? "Saved. Your coordinator can see the shifts in that time on the roster." : "Saved.");
  }, "Couldn't save those dates.");
  const removeTimeOff = (id: string) => run(async () => { show(await availabilityApi.removeTimeOff(token, id)); setClashes([]); setSaved("Removed."); }, "Couldn't remove it.");

  return <View style={styles.screen}>
    <Header title="When I can work" onBack={pop} />
    <ScrollView contentContainerStyle={styles.body} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.brand} />} keyboardShouldPersistTaps="handled">
      {!data && !error ? <ListSkeleton count={4} lines={2} /> : null}
      {error ? <Banner tone="danger" message={error} /> : null}
      {saved ? <Banner tone="success" message={saved} /> : null}
      {data ? <>
        <FadeIn index={0}>
          <Text style={type.body}>Shifts are only offered to you in these hours, and never on days you're away.</Text>
          <Text style={[type.small, styles.status, { color: data.set ? colors.success : colors.warning }]}>{data.set ? "Your hours are set" : "Not set yet: you count as available any time"}</Text>
        </FadeIn>
        <FadeIn index={1}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
            {presets.map((preset) => <Chip key={preset.label} label={preset.label} selected={same(draft, preset.windows)} onPress={() => setDraft(preset.windows.map((window) => ({ ...window })))} />)}
          </ScrollView>
        </FadeIn>
        <FadeIn index={2} style={styles.days}>
          {days.map(([long, short], dayIndex) => {
            const weekday = dayIndex + 1;
            const theirs = draft.map((window, index) => ({ window, index })).filter(({ window }) => window.weekday === weekday);
            const on = theirs.length > 0;
            return <View key={long} style={[styles.day, on && styles.dayOn]}>
              <Pressy accessibilityRole="switch" accessibilityState={{ checked: on }} accessibilityLabel={`${long}: ${on ? "available" : "not available"}`} onPress={() => toggleDay(weekday)} scaleTo={0.98} style={styles.dayHead}>
                <Text style={[type.label, !on && styles.offText]}>{long}</Text>
                <View style={[styles.toggle, on && styles.toggleOn]}><View style={[styles.knob, on && styles.knobOn]} /></View>
              </Pressy>
              {theirs.map(({ window, index }) => <View key={index} style={styles.window}>
                <Stepper label={`${short} from`} value={window.starts} min={0} max={toMinutes(window.ends) - STEP} onChange={(starts) => change(index, { starts })} />
                <Text style={type.small}>to</Text>
                <Stepper label={`${short} until`} value={window.ends} min={toMinutes(window.starts) + STEP} max={1440} onChange={(ends) => change(index, { ends })} />
                {theirs.length > 1 ? <Pressy accessibilityRole="button" accessibilityLabel={`Remove these ${short} hours`} onPress={() => setDraft((current) => current.filter((_, at) => at !== index))} hitSlop={8} scaleTo={0.9}><Icon name="close-circle" size={20} color={colors.subtle} /></Pressy> : null}
              </View>)}
              {on ? <Pressy accessibilityRole="button" accessibilityLabel={`Add more ${long} hours`} onPress={() => addHours(weekday)} scaleTo={0.97} style={styles.more}><Icon name="add-circle-outline" size={16} color={colors.primaryText} /><Text style={styles.moreText}>Add more hours</Text></Pressy> : null}
            </View>;
          })}
        </FadeIn>
        <FadeIn index={3} style={styles.actions}>
          <Button label={busy ? "Saving…" : "Save hours"} icon="checkmark" loading={busy} disabled={!dirty || invalid} onPress={save} />
          {data.set ? <Button label="Clear my hours" variant="ghost" size="md" disabled={busy} onPress={clear} accessibilityHint="You'll count as available any time" /> : null}
        </FadeIn>

        <FadeIn index={4} style={styles.section}>
          <Text style={type.heading}>Leave and days you can't work</Text>
          {data.leave.length === 0 && !adding ? <Text style={type.small}>Nothing coming up.</Text> : null}
          {data.leave.map((item) => <View key={item.id} style={[cardStyle, styles.leave]}>
            <View style={styles.fill}>
              <Text style={[styles.kind, { color: item.kind === "leave" ? colors.primaryText : colors.warning }]}>{item.kind === "leave" ? "On leave" : "Can't work"}</Text>
              <Text style={type.label}>{span(item.startsOn, item.endsOn)}</Text>
              {item.note ? <Text style={type.small}>{item.note}</Text> : null}
            </View>
            <Pressy accessibilityRole="button" accessibilityLabel={`Remove ${span(item.startsOn, item.endsOn)}`} onPress={() => removeTimeOff(item.id)} disabled={busy} hitSlop={8} scaleTo={0.9}><Icon name="trash-outline" size={20} color={colors.danger} /></Pressy>
          </View>)}
          {clashes.length ? <Banner tone="warning" title="You have shifts in that time" message={`${clashes.map((clash) => when.format(new Date(clash.startsAt))).join(", ")}. Your coordinator sees a warning on the roster and will find someone else.`} /> : null}
          {adding ? <View style={[cardStyle, styles.form]}>
            <Text style={type.label}>{!range.first ? "Tap the first day" : !range.last ? "Tap the last day (or the same day again)" : span(range.first, range.last)}</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.strip}>
              {strip.map((date) => {
                const inside = range.first && date >= range.first && date <= (range.last ?? range.first);
                const at = new Date(`${date}T12:00:00`);
                return <Pressy key={date} accessibilityRole="button" accessibilityState={{ selected: Boolean(inside) }} accessibilityLabel={longDay(date)} onPress={() => pick(date)} scaleTo={0.92} style={[styles.date, inside && styles.dateOn]}>
                  <Text style={[styles.dateDay, inside && styles.dateTextOn]}>{dayName.format(at)}</Text>
                  <Text style={[styles.dateNumber, inside && styles.dateTextOn]}>{dayNumber.format(at)}</Text>
                </Pressy>;
              })}
            </ScrollView>
            <View style={styles.chips}>
              <Chip label="Leave" selected={kind === "leave"} onPress={() => setKind("leave")} />
              <Chip label="Can't work (a one-off)" selected={kind === "unavailable"} onPress={() => setKind("unavailable")} />
            </View>
            <TextField label="Note (optional)" hint="Your coordinators can see it" value={note} onChangeText={setNote} maxLength={120} placeholder="e.g. Annual leave" />
            <Button label={busy ? "Saving…" : "Save dates"} loading={busy} disabled={!range.first} onPress={addTimeOff} />
            <Button label="Cancel" variant="ghost" size="md" onPress={() => { setAdding(false); setRange({}); }} />
          </View> : <Button label="Add leave or a day off" icon="calendar-outline" variant="secondary" onPress={() => { setAdding(true); setSaved(""); setClashes([]); }} />}
        </FadeIn>
      </> : null}
    </ScrollView>
  </View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  body: { padding: space.lg, gap: space.lg, paddingBottom: space.xxl * 2 },
  status: { marginTop: space.xs, fontWeight: "700" },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  days: { gap: space.sm },
  day: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: space.md, gap: space.sm },
  dayOn: { borderColor: colors.primaryTint },
  dayHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: 32 },
  offText: { color: colors.muted },
  toggle: { width: 44, height: 26, borderRadius: radius.pill, backgroundColor: colors.borderStrong, padding: 3 },
  toggleOn: { backgroundColor: colors.primary },
  knob: { width: 20, height: 20, borderRadius: radius.pill, backgroundColor: colors.white },
  knobOn: { transform: [{ translateX: 18 }] },
  window: { flexDirection: "row", alignItems: "center", gap: space.sm, flexWrap: "wrap" },
  stepper: { flexDirection: "row", alignItems: "center", backgroundColor: colors.surfaceMuted, borderRadius: radius.md },
  stepButton: { width: 36, height: 40, alignItems: "center", justifyContent: "center" },
  stepValue: { minWidth: 72, textAlign: "center", fontSize: 14, fontWeight: "700", color: colors.ink },
  dim: { opacity: 0.3 },
  more: { flexDirection: "row", alignItems: "center", gap: space.xs, alignSelf: "flex-start", paddingVertical: space.xs },
  moreText: { fontSize: 13, fontWeight: "700", color: colors.primaryText },
  actions: { gap: space.sm },
  section: { gap: space.md },
  leave: { flexDirection: "row", alignItems: "center", gap: space.md },
  fill: { flex: 1, gap: 2 },
  kind: { fontSize: 12, fontWeight: "800" },
  form: { gap: space.md },
  strip: { gap: space.sm, paddingVertical: space.xs },
  date: { width: 58, paddingVertical: space.sm, borderRadius: radius.md, backgroundColor: colors.surfaceMuted, alignItems: "center", gap: 2 },
  dateOn: { backgroundColor: colors.primary },
  dateDay: { fontSize: 11, fontWeight: "700", color: colors.muted },
  dateNumber: { fontSize: 13, fontWeight: "800", color: colors.ink },
  dateTextOn: { color: colors.white },
});
