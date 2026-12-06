import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, FlatList, LayoutAnimation, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { errorMessage, workerApi, type NoteStatus, type ShiftNote } from "../api";
import { useNavigation, useSession } from "../app-context";
import { Banner } from "../components/Banner";
import { Button } from "../components/Button";
import { Chip } from "../components/Chip";
import { EmptyState } from "../components/EmptyState";
import { FadeIn } from "../components/FadeIn";
import { TabTitle } from "../components/Header";
import { NoteCard } from "../components/NoteCard";
import { ListSkeleton } from "../components/Skeleton";
import { colors, space, type } from "../theme";

const PAGE = 20;
const filters: { key: NoteStatus | "all"; label: string }[] = [
  { key: "all", label: "All" }, { key: "returned", label: "Returned" }, { key: "submitted", label: "Submitted" }, { key: "approved", label: "Approved" },
];
const emptyCopy: Record<NoteStatus | "all", { title: string; message: string }> = {
  all: { title: "No notes yet", message: "Notes you write during your shifts will appear here." },
  returned: { title: "Nothing to fix", message: "When a supervisor asks for changes, the note shows up here." },
  submitted: { title: "Nothing waiting", message: "Notes waiting for review will appear here." },
  approved: { title: "No approved notes yet", message: "Approved notes will appear here once your supervisor reviews them." },
};

export function MyNotesScreen({ returnedCount }: { returnedCount?: number }) {
  const { token, notesVersion } = useSession();
  const { push } = useNavigation();
  const [filter, setFilter] = useState<NoteStatus | "all">("all");
  const [items, setItems] = useState<ShiftNote[]>([]);
  const [total, setTotal] = useState(0);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState("");
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const requestId = useRef(0);

  const load = useCallback(async (mode: "reset" | "refresh") => {
    const id = ++requestId.current;
    if (mode === "reset") setState("loading");
    try {
      const page = await workerApi.myNotes(token, { status: filter === "all" ? undefined : filter, limit: PAGE, offset: 0 });
      if (id !== requestId.current) return;
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
      setItems(page.data); setTotal(page.meta.total); setState("ready"); setError("");
    } catch (cause) {
      if (id !== requestId.current) return;
      setError(errorMessage(cause, "Couldn't load your notes."));
      setState((current) => (mode === "reset" ? "error" : current));
    }
  }, [filter, token]);

  useEffect(() => { void load("reset"); }, [load]);
  // Reload quietly when a note changes elsewhere in the app.
  const firstVersion = useRef(notesVersion);
  useEffect(() => { if (notesVersion !== firstVersion.current) void load("refresh"); }, [notesVersion, load]);

  async function loadMore() {
    if (loadingMore || state !== "ready" || items.length >= total) return;
    setLoadingMore(true);
    const id = requestId.current;
    try {
      const page = await workerApi.myNotes(token, { status: filter === "all" ? undefined : filter, limit: PAGE, offset: items.length });
      if (id !== requestId.current) return;
      setItems((current) => {
        const seen = new Set(current.map((note) => note.id));
        return [...current, ...page.data.filter((note) => !seen.has(note.id))];
      });
      setTotal(page.meta.total);
    } catch (cause) {
      setError(errorMessage(cause, "Couldn't load more notes."));
    } finally { setLoadingMore(false); }
  }

  async function onRefresh() {
    setRefreshing(true);
    await load("refresh");
    setRefreshing(false);
  }

  const header = <View style={styles.header}>
    <TabTitle eyebrow="Shift notes" title="My notes" />
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
      {filters.map((item) => <Chip key={item.key} label={item.label} selected={filter === item.key} onPress={() => setFilter(item.key)}
        count={item.key === "returned" && returnedCount ? returnedCount : undefined} />)}
    </ScrollView>
    {state === "ready" ? <Text style={type.small}>{total} {total === 1 ? "note" : "notes"}</Text> : null}
    {error && state !== "error" ? <Banner tone="danger" message={error} /> : null}
  </View>;

  if (state === "loading") return <View style={styles.page}><View style={styles.pad}>{header}<ListSkeleton count={4} lines={3} /></View></View>;

  return <FlatList
    style={styles.page}
    contentContainerStyle={styles.list}
    data={items}
    keyExtractor={(item) => item.id}
    ListHeaderComponent={header}
    renderItem={({ item, index }) => <FadeIn index={index % PAGE} style={styles.item}><NoteCard note={item} showParticipant onPress={() => push({ name: "note", noteId: item.id, note: item })} /></FadeIn>}
    onEndReached={loadMore}
    onEndReachedThreshold={0.4}
    refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.brand} colors={[colors.brand]} />}
    ListFooterComponent={loadingMore ? <ActivityIndicator color={colors.brand} style={styles.footer} />
      : items.length > 0 && items.length < total ? <Button label="Load more" variant="ghost" size="sm" onPress={loadMore} style={styles.footer} />
      : items.length > 0 ? <Text style={[type.small, styles.end]}>You're all caught up</Text> : undefined}
    ListEmptyComponent={state === "error"
      ? <EmptyState icon="cloud-offline-outline" title="Can't load your notes" message={error}><Button label="Try again" icon="refresh" size="md" variant="secondary" onPress={() => load("reset")} /></EmptyState>
      : <EmptyState icon={filter === "returned" ? "checkmark-done-circle-outline" : "document-text-outline"} {...emptyCopy[filter]} />}
  />;
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  pad: { paddingHorizontal: space.xl, gap: space.md },
  list: { paddingHorizontal: space.xl, paddingBottom: 40 },
  header: { gap: space.md, paddingBottom: space.md },
  chips: { gap: space.sm, paddingRight: space.xl },
  item: { marginBottom: space.md },
  footer: { marginVertical: space.lg, alignSelf: "center" },
  end: { textAlign: "center", marginVertical: space.lg },
});
