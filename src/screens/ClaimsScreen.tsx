import { useCallback, useEffect, useState } from "react";
import { Alert, LayoutAnimation, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { errorMessage, isApiError, workerApi, type Claim, type ClaimOptions } from "../api";
import { useNavigation, useSession } from "../app-context";
import { Banner } from "../components/Banner";
import { Button } from "../components/Button";
import { Card } from "../components/Card";
import { ClaimEditFields, ClaimRow, draftClaims, draftProblem, emptyTravel, pickReceipt, TravelCard, type TravelDraft } from "../components/Claims";
import { EmptyState } from "../components/EmptyState";
import { FadeIn } from "../components/FadeIn";
import { Header } from "../components/Header";
import { ListSkeleton } from "../components/Skeleton";
import { formatMoney } from "../format";
import { colors, space, type } from "../theme";

/**
 * Travel and expenses on one shift, after clock-out: see where each claim is up to (and why one wasn't approved),
 * change or remove one that is still waiting, add a receipt, or add something that was forgotten.
 */
export function ClaimsScreen({ shiftId, title }: { shiftId: string; title?: string }) {
  const { token } = useSession();
  const { pop } = useNavigation();
  const [claims, setClaims] = useState<Claim[] | null>(null);
  const [options, setOptions] = useState<ClaimOptions | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState<TravelDraft>(emptyTravel);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const [list, settings] = await Promise.all([workerApi.shiftClaims(token, shiftId), workerApi.claimOptions(token)]);
      setClaims(list); setOptions(settings); setError("");
    } catch (cause) {
      setError(isApiError(cause, "DATABASE_UPDATE_NEEDED") ? "Travel and expenses aren't switched on for your business yet." : errorMessage(cause, "Couldn't load your travel and expenses."));
    }
  }, [token, shiftId]);
  useEffect(() => { void load(); }, [load]);

  const replace = (saved: Claim) => setClaims((current) => (current ?? []).map((item) => (item.id === saved.id ? saved : item)));
  async function act(id: string, work: () => Promise<void>) {
    setBusy(id); setError("");
    try { await work(); } catch (cause) { setError(errorMessage(cause, "That didn't save. Try again.")); } finally { setBusy(null); }
  }
  async function addNew() {
    const problem = draftProblem(draft);
    if (problem) { setError(problem); return; }
    const items = draftClaims(draft, options);
    if (!items.length) { setError("Add kilometres, travel time or an expense first."); return; }
    await act("new", async () => {
      const created = await workerApi.addClaims(token, shiftId, items.map((item) => item.input));
      const failed: string[] = [];
      for (const [index, item] of items.entries()) {
        const claim = created[index];
        if (item.receipt && claim) await workerApi.attachReceipt(token, claim.id, item.receipt).then((saved) => { created[index] = saved; }).catch(() => failed.push(claim.id));
      }
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
      setClaims((current) => [...(current ?? []), ...created]); setAdding(false); setDraft(emptyTravel);
      if (failed.length) Alert.alert("Saved, but a receipt didn't upload", "Tap “Add receipt” on the expense to try again.");
    });
  }

  const waiting = (claims ?? []).filter((claim) => claim.status === "pending");
  const paidBack = (claims ?? []).filter((claim) => claim.status === "approved").reduce((sum, claim) => sum + (claim.kind === "expense" ? claim.amount : 0), 0);
  return <View style={styles.page}>
    <Header title="Travel and expenses" onBack={pop} />
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} tintColor={colors.brand} colors={[colors.brand]} />}>
      {title ? <FadeIn><Text style={type.eyebrow}>{title}</Text></FadeIn> : null}
      {error ? <Banner tone="danger" message={error} /> : null}
      {claims === null && !error ? <ListSkeleton count={2} lines={2} /> : null}
      {claims && !claims.length && !adding ? <EmptyState icon="car-outline" title="Nothing claimed for this shift" message="Add kilometres you drove with the person you support, travel from your last shift, or money you spent." /> : null}
      {claims && claims.length ? <FadeIn index={1}><Card>
        {waiting.length ? <Text style={type.small}>Waiting claims can be changed until your business approves them.</Text> : paidBack > 0 ? <Text style={type.small}>{formatMoney(paidBack)} of expenses approved to be paid back.</Text> : null}
        {claims.map((claim) => editing === claim.id
          ? <ClaimEditFields key={claim.id} claim={claim} busy={busy === claim.id} categories={options?.categories ?? []} onCancel={() => setEditing(null)} onSave={(input) => void act(claim.id, async () => { replace(await workerApi.updateClaim(token, claim.id, input)); setEditing(null); })} />
          : <ClaimRow key={claim.id} claim={claim} busy={busy === claim.id}
            onEdit={() => setEditing(claim.id)}
            onReceipt={() => void (async () => { const receipt = await pickReceipt(); if (receipt) await act(claim.id, async () => replace(await workerApi.attachReceipt(token, claim.id, receipt))); })()}
            onRemove={() => Alert.alert("Remove this claim?", undefined, [{ text: "Keep", style: "cancel" }, { text: "Remove", style: "destructive", onPress: () => void act(claim.id, async () => { await workerApi.removeClaim(token, claim.id); LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut); setClaims((current) => (current ?? []).filter((item) => item.id !== claim.id)); }) }])} />)}
      </Card></FadeIn> : null}
      {claims && options ? (adding ? <>
        <TravelCard options={options} value={draft} onChange={setDraft} />
        <View style={styles.pair}>
          <Button label={busy === "new" ? "Saving…" : "Save"} icon="checkmark" loading={busy === "new"} style={styles.flex} onPress={() => void addNew()} />
          <Button label="Cancel" variant="ghost" style={styles.flex} onPress={() => { setAdding(false); setDraft(emptyTravel); setError(""); }} />
        </View>
      </> : <Button label="Add travel or an expense" icon="add" variant="secondary" onPress={() => setAdding(true)} />) : null}
      {options && !options.kmRateSet ? <Text style={type.small}>Your business hasn't set how much it pays back per kilometre yet. You can still record kilometres; they're paid once it's set.</Text> : null}
    </ScrollView>
  </View>;
}

/** The short line for a shift's claims on the Pay screen. */
export function claimsSummary(claims: Claim[]) {
  if (!claims.length) return "";
  const rejected = claims.filter((claim) => claim.status === "rejected").length;
  const waiting = claims.filter((claim) => claim.status === "pending").length;
  const receipt = claims.filter((claim) => claim.needsReceipt).length;
  return [`${claims.length} ${claims.length === 1 ? "claim" : "claims"}`, receipt ? `${receipt} needs a receipt` : "", waiting && !receipt ? `${waiting} waiting` : "", rejected ? `${rejected} not approved` : ""].filter(Boolean).join(" · ");
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  content: { padding: space.xl, paddingTop: space.sm, gap: space.lg, paddingBottom: 48 },
  pair: { flexDirection: "row", gap: space.md },
  flex: { flex: 1 },
});
