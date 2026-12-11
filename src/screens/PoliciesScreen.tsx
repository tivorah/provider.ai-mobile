import { useCallback, useEffect, useMemo, useState } from "react";
import { Alert, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { documentsApi, errorMessage, type DocumentReadState, type MyDocument, type RegisterDocument, type RegisterDocumentDetail } from "../api";
import { useNavigation, useSession } from "../app-context";
import { Badge } from "../components/Badge";
import { Banner } from "../components/Banner";
import { Button } from "../components/Button";
import { Card } from "../components/Card";
import { Chip } from "../components/Chip";
import { EmptyState } from "../components/EmptyState";
import { FadeIn } from "../components/FadeIn";
import { Header } from "../components/Header";
import { Icon } from "../components/Icon";
import { Avatar, SearchField, SectionTitle } from "../components/Kit";
import { Pressy } from "../components/Pressy";
import { ListSkeleton } from "../components/Skeleton";
import { areaLabels, kindLabels, openDocument, readMeta, reviewMeta } from "../documents";
import { formatDate, formatDayShort } from "../format";
import { colors, radius, space, type } from "../theme";

type Tab = "mine" | "register";
const asked = (state: DocumentReadState) => state === "to_read" || state === "overdue";

/**
 * Policies: the business's policies and procedures. Everyone reads the ones they are asked to and confirms they have.
 * People who look after compliance also see the register: who has read each one, reviews due, and reminders.
 * Adding documents and publishing new versions stays on the web, where the files are.
 */
export function PoliciesScreen() {
  const { token } = useSession();
  const { pop } = useNavigation();
  const [tab, setTab] = useState<Tab>("mine");
  const [register, setRegister] = useState(false);
  useEffect(() => { documentsApi.access(token).then((access) => setRegister(access.read)).catch(() => undefined); }, [token]);

  return <View style={styles.page}>
    <Header title="Policies" onBack={pop} />
    {register ? <View style={styles.tabs}>
      <Chip label="To read" selected={tab === "mine"} onPress={() => setTab("mine")} />
      <Chip label="Register" selected={tab === "register"} onPress={() => setTab("register")} />
    </View> : null}
    {tab === "register" && register ? <Register /> : <Reading />}
  </View>;
}

// ── Reading (everyone) ──
function Reading() {
  const { token, announce } = useSession();
  const [items, setItems] = useState<MyDocument[] | null>(null);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const load = useCallback(async () => {
    try { setItems((await documentsApi.mine(token)).data); setError(""); }
    catch (cause) { setError(errorMessage(cause, "Policies couldn't be loaded.")); }
  }, [token]);
  useEffect(() => { void load(); }, [load]);

  const term = search.trim().toLowerCase();
  const shown = (items ?? []).filter((item) => !term || `${item.reference} ${item.title}`.toLowerCase().includes(term));
  const toRead = shown.filter((item) => asked(item.state));
  const rest = shown.filter((item) => !asked(item.state));
  const changed = (next: MyDocument) => setItems((current) => current?.map((item) => (item.id === next.id ? next : item)) ?? current);

  if (items === null) return <View style={styles.content}>{error ? <EmptyState icon="cloud-offline-outline" title="Couldn't load policies" message={error}><Button label="Try again" icon="refresh" size="md" variant="secondary" onPress={load} /></EmptyState> : <ListSkeleton count={4} lines={3} />}</View>;
  if (!items.length) return <View style={styles.content}><EmptyState icon="document-text-outline" title="No policies to read" message="When your business publishes its policies and procedures, they appear here. Anything you need to read is shown first." /></View>;

  return <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled"
    refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} tintColor={colors.brand} colors={[colors.brand]} />}>
    {items.length > 5 ? <SearchField value={search} onChangeText={setSearch} placeholder="Find a policy" /> : null}
    {error ? <Banner tone="danger" message={error} /> : null}
    <SectionTitle title={toRead.length ? `To read · ${toRead.length}` : "To read"} />
    {toRead.length ? toRead.map((item, index) => <FadeIn key={item.id} index={index}><ReadingCard document={item} onChanged={changed} onRead={(name) => announce(`Thanks. ${name} is recorded as read.`)} /></FadeIn>)
      : <Banner tone="success" message="You're up to date. Nothing is waiting for you to read." />}
    {rest.length ? <>
      <SectionTitle title={`Library · ${rest.length}`} />
      {rest.map((item, index) => <FadeIn key={item.id} index={index}><ReadingCard document={item} onChanged={changed} onRead={() => undefined} /></FadeIn>)}
    </> : null}
  </ScrollView>;
}

function ReadingCard({ document, onChanged, onRead }: { document: MyDocument; onChanged: (next: MyDocument) => void; onRead: (reference: string) => void }) {
  const { token } = useSession();
  const [busy, setBusy] = useState<"open" | "ack" | null>(null);
  const [problem, setProblem] = useState("");
  const opened = Boolean(document.openedAt);
  const waiting = asked(document.state);
  const meta = readMeta[document.state];

  async function open() {
    if (!document.current) return;
    setBusy("open"); setProblem("");
    try {
      await openDocument(token, document.id, document.current.id, document.current.fileName);
      if (!document.openedAt) onChanged({ ...document, openedAt: new Date().toISOString() });
    } catch (cause) { setProblem(errorMessage(cause, `${document.title} couldn't be opened.`)); }
    finally { setBusy(null); }
  }
  async function acknowledge() {
    setBusy("ack"); setProblem("");
    try {
      const done = await documentsApi.acknowledge(token, document.id);
      onChanged({ ...document, state: "acknowledged", acknowledgedAt: done.acknowledgedAt });
      onRead(document.reference);
    } catch (cause) { setProblem(errorMessage(cause, "That couldn't be recorded. Try again.")); }
    finally { setBusy(null); }
  }

  const when = waiting && document.dueAt ? ` · ${document.state === "overdue" ? "was due" : "read by"} ${formatDayShort(document.dueAt)}`
    : document.state === "acknowledged" && document.acknowledgedAt ? ` · read ${formatDayShort(document.acknowledgedAt)}` : "";
  return <View style={[styles.card, document.state === "overdue" && styles.cardOverdue]}>
    <View style={styles.cardTop}>
      <View style={styles.fill}>
        <Text style={styles.reference}>{document.reference} · {kindLabels[document.kind]}</Text>
        <Text style={styles.title}>{document.title}</Text>
      </View>
      <Badge label={meta.label} tone={meta.tone} />
    </View>
    {document.summary ? <Text style={type.body} numberOfLines={3}>{document.summary}</Text> : null}
    <Text style={type.small}>{areaLabels[document.area]}{document.current ? ` · version ${document.current.versionNo}` : ""}{when}</Text>
    {problem ? <Banner tone="danger" message={problem} /> : null}
    <View style={styles.actions}>
      <Button label={busy === "open" ? "Opening…" : "Open"} icon="eye-outline" size="md" variant={waiting && !opened ? "primary" : "secondary"} loading={busy === "open"} disabled={!document.current || Boolean(busy)} onPress={open} style={styles.action} />
      {waiting ? <Button label={busy === "ack" ? "Saving…" : "I've read it"} icon="checkmark" size="md" variant={opened ? "primary" : "secondary"} loading={busy === "ack"} disabled={!opened || Boolean(busy)} onPress={acknowledge} style={styles.action}
        accessibilityHint={opened ? "Confirms you have read and understood this document" : "Open it and read it first"} /> : null}
    </View>
    {waiting && !opened ? <Text style={type.small}>Open it and read it first, then confirm you've read and understood it.</Text> : null}
  </View>;
}

// ── The register (compliance) ──
function Register() {
  const { token } = useSession();
  const { push } = useNavigation();
  const [items, setItems] = useState<RegisterDocument[] | null>(null);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<"active" | "attention" | "all">("active");
  const [refreshing, setRefreshing] = useState(false);
  const load = useCallback(async () => {
    try { setItems((await documentsApi.register(token)).data); setError(""); }
    catch (cause) { setError(errorMessage(cause, "The register couldn't be loaded.")); }
  }, [token]);
  useEffect(() => { void load(); }, [load]);

  const inUse = useMemo(() => (items ?? []).filter((item) => item.status === "active"), [items]);
  const attention = inUse.filter((item) => item.readers.overdue > 0 || item.reviewState === "overdue" || item.reviewState === "due_soon");
  const shown = filter === "all" ? items ?? [] : filter === "attention" ? attention : inUse;
  const totals = inUse.reduce((sum, item) => ({ required: sum.required + item.readers.required, done: sum.done + item.readers.acknowledged, overdue: sum.overdue + item.readers.overdue }), { required: 0, done: 0, overdue: 0 });

  if (items === null) return <View style={styles.content}>{error ? <EmptyState icon="cloud-offline-outline" title="Couldn't load the register" message={error}><Button label="Try again" icon="refresh" size="md" variant="secondary" onPress={load} /></EmptyState> : <ListSkeleton count={4} lines={2} />}</View>;
  return <ScrollView contentContainerStyle={styles.content}
    refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} tintColor={colors.brand} colors={[colors.brand]} />}>
    {error ? <Banner tone="danger" message={error} /> : null}
    <View style={styles.stats}>
      <View style={styles.stat}><Text style={styles.statValue}>{totals.required ? Math.floor((totals.done / totals.required) * 100) : 100}%</Text><Text style={type.small}>Read and acknowledged</Text></View>
      <View style={styles.stat}><Text style={[styles.statValue, totals.overdue ? styles.danger : null]}>{totals.overdue}</Text><Text style={type.small}>Reads overdue</Text></View>
    </View>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabsInline}>
      <Chip label="In use" count={inUse.length} selected={filter === "active"} onPress={() => setFilter("active")} />
      <Chip label="Needs attention" count={attention.length} selected={filter === "attention"} onPress={() => setFilter("attention")} />
      <Chip label="All" selected={filter === "all"} onPress={() => setFilter("all")} />
    </ScrollView>
    {shown.length ? shown.map((item, index) => <FadeIn key={item.id} index={index}>
      <Pressy accessibilityRole="button" accessibilityLabel={`${item.reference} ${item.title}`} onPress={() => push({ name: "policy", documentId: item.id })} scaleTo={0.98} style={styles.card}>
        <View style={styles.cardTop}>
          <View style={styles.fill}>
            <Text style={styles.reference}>{item.reference} · {kindLabels[item.kind]}{item.status !== "active" ? ` · ${item.status === "draft" ? "Draft" : "Archived"}` : ""}</Text>
            <Text style={styles.title}>{item.title}</Text>
          </View>
          <Icon name="chevron-forward" size={18} color={colors.subtle} />
        </View>
        {item.status === "active" && item.required ? <>
          <ReadBar done={item.readers.acknowledged} required={item.readers.required} overdue={item.readers.overdue} />
          <Text style={[type.small, item.readers.overdue ? styles.danger : null]}>{item.readers.overdue ? `${item.readers.overdue} overdue · ` : ""}{item.readers.acknowledged} of {item.readers.required} have read it</Text>
        </> : null}
        {item.status === "active" && item.reviewState !== "ok" ? <Badge label={`${reviewMeta[item.reviewState].label}${item.nextReviewOn ? ` · ${formatDate(item.nextReviewOn)}` : ""}`} tone={reviewMeta[item.reviewState].tone} /> : null}
      </Pressy>
    </FadeIn>) : <EmptyState icon="document-text-outline" title={filter === "attention" ? "Nothing needs attention" : "No policies yet"} message={filter === "attention" ? "Every policy in use is read and reviewed on time." : "Add your policies and procedures on the web. Staff read and acknowledge them here."} />}
    <Text style={[type.small, styles.center]}>To add a policy or publish a new version, use VivaWorkbench on the web.</Text>
  </ScrollView>;
}

function ReadBar({ done, required, overdue }: { done: number; required: number; overdue: number }) {
  const share = required ? done / required : 1;
  return <View style={styles.bar} accessibilityLabel={`${done} of ${required} have read it`}>
    <View style={[styles.barFill, { width: `${Math.round(share * 100)}%` }, overdue ? styles.barLate : null]} />
  </View>;
}

/** One document on the register: who has read the version in use, reminders and reviews. */
export function PolicyDetailScreen({ documentId }: { documentId: string }) {
  const { token, announce } = useSession();
  const { pop } = useNavigation();
  const [document, setDocument] = useState<RegisterDocumentDetail | null>(null);
  const [access, setAccess] = useState<{ manage: boolean; emailReady: boolean }>({ manage: false, emailReady: false });
  const [who, setWho] = useState<"to_read" | "acknowledged">("to_read");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<"open" | "remind" | "review" | null>(null);

  const load = useCallback(async () => {
    try {
      const [detail, rights] = await Promise.all([documentsApi.get(token, documentId), documentsApi.access(token)]);
      setDocument(detail); setAccess(rights); setError("");
    } catch (cause) { setError(errorMessage(cause, "This policy couldn't be loaded.")); }
  }, [documentId, token]);
  useEffect(() => { void load(); }, [load]);

  async function run(action: "open" | "remind" | "review") {
    if (!document) return;
    setBusy(action); setError("");
    try {
      if (action === "open" && document.current) await openDocument(token, document.id, document.current.id, document.current.fileName);
      if (action === "remind") { const sent = await documentsApi.remind(token, document.id); announce(sent.sent ? `Reminder emailed to ${sent.sent} ${sent.sent === 1 ? "person" : "people"}.` : "Nobody needed a reminder."); }
      if (action === "review") { setDocument(await documentsApi.reviewed(token, document.id)); announce(`${document.reference} is marked as reviewed.`); }
    } catch (cause) { setError(errorMessage(cause, "That didn't work. Try again.")); }
    finally { setBusy(null); }
  }
  const confirmReview = () => Alert.alert("Mark as reviewed?", "Records that you've checked this policy is still right today. The next review date moves on from today.", [
    { text: "Cancel", style: "cancel" }, { text: "Mark reviewed", onPress: () => void run("review") },
  ]);

  if (!document) return <View style={styles.page}><Header title="Policy" onBack={pop} />
    <View style={styles.content}>{error ? <EmptyState icon="cloud-offline-outline" title="Couldn't load this policy" message={error}><Button label="Try again" icon="refresh" size="md" variant="secondary" onPress={load} /></EmptyState> : <ListSkeleton count={3} lines={2} />}</View>
  </View>;

  const waiting = document.readers.required - document.readers.acknowledged;
  const readers = document.people.filter((person) => (who === "acknowledged" ? person.state === "acknowledged" : asked(person.state)));
  const count = (state: "to_read" | "acknowledged") => document.people.filter((person) => (state === "acknowledged" ? person.state === "acknowledged" : asked(person.state))).length;
  const facts: Array<[string, string]> = [
    ["Area", areaLabels[document.area]], ["Owner", document.ownerName ?? "Not set"],
    ["Version in use", document.current ? `Version ${document.current.versionNo}, published ${formatDayShort(document.current.publishedAt)}` : "Not published yet"],
    ["Next review", document.nextReviewOn ? `${formatDate(document.nextReviewOn)} · every ${document.reviewMonths} months` : `Every ${document.reviewMonths} months`],
    ["Time to read", `${document.acknowledgeWithinDays} days from publishing`],
  ];

  return <View style={styles.page}>
    <Header title={document.reference} onBack={pop} />
    <ScrollView contentContainerStyle={styles.content}>
      <FadeIn style={styles.intro}>
        <Text style={styles.reference}>{kindLabels[document.kind]}{document.status !== "active" ? ` · ${document.status === "draft" ? "Draft" : "Archived"}` : ""}</Text>
        <Text style={type.title}>{document.title}</Text>
        {document.summary ? <Text style={type.body}>{document.summary}</Text> : null}
        {document.status === "active" && document.reviewState !== "ok" ? <Badge label={reviewMeta[document.reviewState].label} tone={reviewMeta[document.reviewState].tone} /> : null}
      </FadeIn>
      {error ? <Banner tone="danger" message={error} /> : null}
      <FadeIn index={1} style={styles.actions}>
        {document.current ? <Button label={busy === "open" ? "Opening…" : "Open"} icon="eye-outline" size="md" variant="secondary" loading={busy === "open"} disabled={Boolean(busy)} onPress={() => void run("open")} style={styles.action} /> : null}
        {access.manage && document.status === "active" && waiting > 0 && access.emailReady ? <Button label={busy === "remind" ? "Sending…" : `Remind ${waiting === 1 ? "1 person" : `${waiting} people`}`} icon="notifications-outline" size="md" variant="secondary" loading={busy === "remind"} disabled={Boolean(busy)} onPress={() => void run("remind")} style={styles.action} /> : null}
      </FadeIn>
      {access.manage && document.status === "active" ? <Button label={busy === "review" ? "Saving…" : "Mark as reviewed"} icon="checkmark-done-outline" size="md" variant="ghost" loading={busy === "review"} disabled={Boolean(busy)} onPress={confirmReview} /> : null}
      <FadeIn index={2}><Card>{facts.map(([label, value]) => <View key={label} style={styles.fact}><Text style={styles.factLabel}>{label}</Text><Text style={type.body}>{value}</Text></View>)}</Card></FadeIn>

      <SectionTitle title="Who has read it" />
      {document.status !== "active" ? <Text style={type.small}>{document.status === "draft" ? "People are asked to read it once it is published." : "Archived: nobody is asked to read it."}</Text>
        : !document.required ? <Text style={type.small}>Nobody is asked to acknowledge this document.</Text> : <>
          <ReadBar done={document.readers.acknowledged} required={document.readers.required} overdue={document.readers.overdue} />
          <Text style={type.small}>{document.readers.acknowledged} of {document.readers.required} have read version {document.required.versionNo}{document.readers.overdue ? ` · ${document.readers.overdue} overdue` : ""}</Text>
          <View style={styles.tabsInline}>
            <Chip label="To read" count={count("to_read")} selected={who === "to_read"} onPress={() => setWho("to_read")} />
            <Chip label="Read" count={count("acknowledged")} selected={who === "acknowledged"} onPress={() => setWho("acknowledged")} />
          </View>
          {readers.length ? readers.map((person) => {
            const [first, ...last] = person.name.split(" ");
            const detail = person.state === "acknowledged" ? `Read ${person.acknowledgedAt ? formatDayShort(person.acknowledgedAt) : ""}${person.acknowledgedVersionNo && document.current && person.acknowledgedVersionNo < document.current.versionNo ? ` (version ${person.acknowledgedVersionNo})` : ""}`
              : person.openedAt ? `Opened ${formatDayShort(person.openedAt)}, not yet confirmed` : person.dueAt ? `${person.state === "overdue" ? "Was due" : "Due"} ${formatDayShort(person.dueAt)}` : "Not opened";
            return <View key={person.userId} style={styles.reader}>
              <Avatar first={first} last={last.join(" ")} size={36} />
              <View style={styles.fill}><Text style={styles.readerName} numberOfLines={1}>{person.name}</Text><Text style={[type.small, person.state === "overdue" ? styles.danger : null]}>{detail}</Text></View>
              {person.state === "overdue" ? <Badge label="Overdue" tone="danger" /> : null}
            </View>;
          }) : <Text style={type.small}>{who === "to_read" ? "Everyone asked has read it." : "Nobody has confirmed yet."}</Text>}
        </>}
    </ScrollView>
  </View>;
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: space.xl, paddingBottom: 48, gap: space.md },
  tabs: { flexDirection: "row", gap: space.sm, paddingHorizontal: space.xl, paddingBottom: space.md },
  tabsInline: { flexDirection: "row", gap: space.sm },
  intro: { gap: space.sm },
  fill: { flex: 1, gap: 2 },
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: space.lg, borderWidth: 1, borderColor: colors.border, gap: space.sm },
  cardOverdue: { borderColor: "#f0c9d1" },
  cardTop: { flexDirection: "row", alignItems: "flex-start", gap: space.md },
  reference: { fontSize: 12, fontWeight: "700", color: colors.muted, fontVariant: ["tabular-nums"] },
  title: { fontSize: 15.5, fontWeight: "800", color: colors.ink, lineHeight: 21 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  action: { flexGrow: 1 },
  stats: { flexDirection: "row", gap: space.md },
  stat: { flex: 1, backgroundColor: colors.surface, borderRadius: radius.lg, padding: space.lg, borderWidth: 1, borderColor: colors.border, gap: 2 },
  statValue: { fontSize: 26, fontWeight: "800", color: colors.ink },
  danger: { color: colors.danger },
  bar: { height: 8, borderRadius: 4, backgroundColor: colors.surfaceMuted, overflow: "hidden" },
  barFill: { height: 8, borderRadius: 4, backgroundColor: colors.success },
  barLate: { backgroundColor: colors.warning },
  fact: { gap: 3 },
  factLabel: { fontSize: 12, fontWeight: "700", color: colors.muted },
  reader: { flexDirection: "row", alignItems: "center", gap: space.md, backgroundColor: colors.surface, borderRadius: radius.lg, padding: space.md, borderWidth: 1, borderColor: colors.border },
  readerName: { fontSize: 15, fontWeight: "700", color: colors.ink },
  center: { textAlign: "center", paddingHorizontal: space.md, marginTop: space.sm },
});
