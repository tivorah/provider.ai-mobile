import { useEffect, useMemo, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { errorMessage, formatAccessCode, isApiError, teamApi, workerLinksApi, type StaffMember, type WorkerLinkPreview } from "../api";
import { useNavigation, useSession } from "../app-context";
import { Banner } from "../components/Banner";
import { Button } from "../components/Button";
import { Chip } from "../components/Chip";
import { FadeIn } from "../components/FadeIn";
import { Header } from "../components/Header";
import { Icon } from "../components/Icon";
import { Avatar, SearchField } from "../components/Kit";
import { Pressy } from "../components/Pressy";
import { TextField } from "../components/TextField";
import { colors, radius, space, type } from "../theme";

const NEW = "new";
const employmentTypes = ["Full-time", "Permanent part-time", "Casual", "Contractor"];
const problemText = (cause: unknown, fallback: string) => (isApiError(cause) && cause.status === 429 ? "Too many tries. Wait a minute and try again." : errorMessage(cause, fallback));

interface Option { value: string; label: string; detail: string }

function OptionRow({ option, selected, onPress }: { option: Option; selected: boolean; onPress: () => void }) {
  return <Pressy accessibilityRole="radio" accessibilityState={{ selected }} accessibilityLabel={`${option.label}, ${option.detail}`} onPress={onPress} scaleTo={0.98} style={[styles.option, selected && styles.optionSelected]}>
    <Icon name={selected ? "radio-button-on" : "radio-button-off"} size={20} color={selected ? colors.primary : colors.subtle} />
    <View style={styles.fill}><Text style={styles.optionLabel} numberOfLines={1}>{option.label}</Text><Text style={type.small} numberOfLines={2}>{option.detail}</Text></View>
  </Pressy>;
}

/**
 * Team → Add a worker by code. Someone who already uses VivaWorkbench with another business gives you their link
 * code. Enter it, see who it is, say which record on your team is them (or add them as new), and confirm. Only then
 * does your business open with their sign-in. The same steps as Workforce → Add a worker by code on the web.
 */
export function AddWorkerScreen({ onAdded }: { onAdded?: () => void }) {
  const { token, announce } = useSession();
  const { pop } = useNavigation();
  const [code, setCode] = useState("");
  const [preview, setPreview] = useState<WorkerLinkPreview | null>(null);
  const [pick, setPick] = useState("");
  const [people, setPeople] = useState<StaffMember[]>([]);
  const [search, setSearch] = useState("");
  const [jobTitle, setJobTitle] = useState("Disability Support Worker");
  const [employment, setEmployment] = useState("Casual");
  const [status, setStatus] = useState<"onboarding" | "active">("onboarding");
  const [busy, setBusy] = useState(false);
  const [fault, setFault] = useState("");
  useEffect(() => { teamApi.staff(token).then(setPeople).catch(() => setPeople([])); }, [token]);

  async function check() {
    setFault("");
    if (code.replace(/-/g, "").length < 10) { setFault("Codes have 10 letters and numbers, like 7KQ4-M9XP-2H."); return; }
    setBusy(true);
    try { const found = await workerLinksApi.check(token, code); setPreview(found); setPick(found.tiedRecord?.id ?? found.suggestions[0]?.id ?? NEW); }
    catch (cause) { setFault(problemText(cause, "That code couldn't be checked. Try again.")); }
    finally { setBusy(false); }
  }
  async function confirm() {
    setFault("");
    if (pick === NEW && jobTitle.trim().length < 2) { setFault("Enter their job title."); return; }
    setBusy(true);
    try {
      const result = await workerLinksApi.accept(token, pick === NEW ? { code, newWorker: { jobTitle: jobTitle.trim(), employmentType: employment, status } } : { code, employeeId: pick });
      announce(result.joined || result.reactivated ? `${result.name} is linked. Their sign-in now opens your business.` : `${result.name}'s record is now tied to their sign-in.`);
      onAdded?.(); pop();
    } catch (cause) { setFault(problemText(cause, "That didn't work. Try again.")); }
    finally { setBusy(false); }
  }

  // Records free to tie: not marked as left, and not already suggested. Searchable when the team is big.
  const options = useMemo<Option[]>(() => {
    if (!preview) return [];
    if (preview.tiedRecord) return [{ value: preview.tiedRecord.id, label: preview.tiedRecord.name, detail: "Already tied to their sign-in" }];
    const term = search.trim().toLowerCase();
    const others = people.filter((person) => person.status !== "terminated" && !preview.suggestions.some((item) => item.id === person.id))
      .filter((person) => !term || `${person.firstName} ${person.lastName} ${person.jobTitle} ${person.email}`.toLowerCase().includes(term))
      .sort((a, b) => `${a.firstName} ${a.lastName}`.localeCompare(`${b.firstName} ${b.lastName}`));
    return [
      ...preview.suggestions.map((item) => ({ value: item.id, label: item.name, detail: `${item.reason === "email" ? "Same email" : "Same name"} · ${item.jobTitle}${item.status === "terminated" ? " · marked as left" : ""}` })),
      { value: NEW, label: `Add ${preview.firstName} as a new worker`, detail: "A new record on your team list" },
      ...others.map((person) => ({ value: person.id, label: `${person.firstName} ${person.lastName}`, detail: `${person.jobTitle} · ${person.email}` })),
    ];
  }, [people, preview, search]);

  if (!preview) return <View style={styles.page}>
    <Header title="Add a worker by code" onBack={pop} />
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.fill}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <FadeIn style={styles.intro}>
          <View style={styles.icon}><Icon name="key-outline" size={26} color={colors.primaryText} /></View>
          <Text style={type.title}>Already on VivaWorkbench?</Text>
          <Text style={type.body}>For someone who already uses VivaWorkbench with another business. They get a link code from their profile and give it to you.</Text>
        </FadeIn>
        <TextField label="Their link code" value={code} onChangeText={(value) => { setCode(formatAccessCode(value)); setFault(""); }} placeholder="XXXX-XXXX-XX" autoCapitalize="characters" autoCorrect={false} autoComplete="off" autoFocus style={styles.code} returnKeyType="go" onSubmitEditing={check} />
        <Banner tone="info" icon="shield-checkmark-outline" message="Nothing changes yet. You'll see who the code belongs to and confirm before they're added. They only ever see your business's shifts and records for themselves." />
        {fault ? <Banner tone="danger" message={fault} /> : null}
        <Button label={busy ? "Checking…" : "Check code"} icon="search" loading={busy} disabled={busy} onPress={check} />
      </ScrollView>
    </KeyboardAvoidingView>
  </View>;

  const name = `${preview.firstName} ${preview.lastName}`;
  return <View style={styles.page}>
    <Header title={`Add ${preview.firstName}?`} onBack={() => { setPreview(null); setFault(""); }} />
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.fill}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <FadeIn style={styles.person}>
          <Avatar first={preview.firstName} last={preview.lastName} size={48} tone="brand" />
          <View style={styles.fill}><Text style={styles.name} numberOfLines={1}>{name}</Text><Text style={type.small} numberOfLines={1}>Signs in as {preview.email}</Text></View>
        </FadeIn>
        {preview.membership === "active" ? <Banner tone="neutral" message={`${preview.firstName} already signs in to your business. Confirming ties their record to that sign-in.`} /> : null}
        {preview.membership === "suspended" ? <Banner tone="neutral" message={`${preview.firstName}'s access to your business is switched off. Confirming switches it back on.`} /> : null}
        {preview.atLimit ? <Banner tone="warning" message={`${preview.firstName} already works shifts for the most businesses one sign-in can hold. They need to leave one first.`} /> : null}

        <Text style={type.heading}>Who are they on your team?</Text>
        <Text style={type.small}>{preview.tiedRecord ? "Their sign-in is already tied to this record." : preview.suggestions.length ? "We found a likely match. Check it's the same person." : "Nobody on your team matches their name or email. Add them as new, or pick their record."}</Text>
        {!preview.tiedRecord && people.length > 8 ? <SearchField value={search} onChangeText={setSearch} placeholder="Search your team" /> : null}
        <View style={styles.options}>{options.map((option) => <OptionRow key={option.value} option={option} selected={pick === option.value} onPress={() => { setPick(option.value); setFault(""); }} />)}</View>

        {pick === NEW ? <View style={styles.newBox}>
          <TextField label="Job title" value={jobTitle} onChangeText={setJobTitle} maxLength={120} />
          <Text style={styles.label}>Employment type</Text>
          <View style={styles.chips}>{employmentTypes.map((kind) => <Chip key={kind} label={kind} selected={employment === kind} onPress={() => setEmployment(kind)} />)}</View>
          <Text style={styles.label}>Status</Text>
          <View style={styles.chips}>
            <Chip label="Onboarding" selected={status === "onboarding"} onPress={() => setStatus("onboarding")} />
            <Chip label="Active" selected={status === "active"} onPress={() => setStatus("active")} />
          </View>
          <Text style={type.small}>{status === "active" ? "Can be assigned to shifts now." : "Not yet available to roster."}</Text>
        </View> : null}

        <Text style={type.small}>They join as a support worker. They'll see only their own shifts, notes and pay here, and you can switch their access off at any time on the web.</Text>
        {fault ? <Banner tone="danger" message={fault} /> : null}
        <Button label={busy ? "Adding…" : preview.membership === "active" ? "Tie to their sign-in" : `Add ${preview.firstName}`} icon="person-add-outline" loading={busy} disabled={busy || preview.atLimit} onPress={confirm} />
      </ScrollView>
    </KeyboardAvoidingView>
  </View>;
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  fill: { flex: 1, gap: 2 },
  content: { padding: space.xl, paddingTop: space.sm, gap: space.md, paddingBottom: 48 },
  intro: { gap: space.sm },
  icon: { width: 52, height: 52, borderRadius: 16, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center", marginBottom: space.xs },
  code: { fontSize: 22, fontWeight: "800", letterSpacing: 3, fontVariant: ["tabular-nums"] },
  person: { flexDirection: "row", alignItems: "center", gap: space.md, backgroundColor: colors.surface, borderRadius: radius.lg, padding: space.lg, borderWidth: 1, borderColor: colors.border },
  name: { fontSize: 16, fontWeight: "800", color: colors.ink },
  options: { gap: space.sm },
  option: { flexDirection: "row", alignItems: "center", gap: space.md, backgroundColor: colors.surface, borderRadius: radius.lg, padding: space.md, borderWidth: 1, borderColor: colors.border },
  optionSelected: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  optionLabel: { fontSize: 15, fontWeight: "700", color: colors.ink },
  newBox: { gap: space.sm, backgroundColor: colors.surface, borderRadius: radius.lg, padding: space.lg, borderWidth: 1, borderColor: colors.border },
  label: { fontSize: 13, fontWeight: "700", color: colors.ink, marginTop: space.xs },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
});
