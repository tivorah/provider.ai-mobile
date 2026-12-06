import * as ImagePicker from "expo-image-picker";
import { useState } from "react";
import { ActionSheetIOS, Alert, Image, LayoutAnimation, Platform, StyleSheet, Text, View } from "react-native";
import { claimText, expenseLabel, type Claim, type ClaimInput, type ClaimOptions, type ExpenseCategory, type ReceiptFile } from "../api";
import { colors, radius, space, type } from "../theme";
import { formatMoney } from "../format";
import { Button } from "./Button";
import { Card } from "./Card";
import { Chip } from "./Chip";
import { Icon, type IconName } from "./Icon";
import { Pressy } from "./Pressy";
import { TextField } from "./TextField";

/** Where a claim is up to, in coloured words. */
export function claimState(claim: Pick<Claim, "status" | "needsReceipt" | "paid" | "autoApproved">) {
  if (claim.paid) return { label: "Paid back", colour: colors.success };
  if (claim.status === "approved") return { label: claim.autoApproved ? "Approved by Tick" : "Approved", colour: colors.info };
  if (claim.status === "rejected") return { label: "Not approved", colour: colors.danger };
  return claim.needsReceipt ? { label: "Needs a receipt", colour: colors.warning } : { label: "Waiting", colour: colors.warning };
}
export const claimIcon: Record<Claim["kind"], IconName> = { participant_km: "car-outline", travel_km: "navigate-outline", travel_time: "time-outline", expense: "receipt-outline" };

/** Take a photo of a receipt, or choose one. Returns undefined if the person changes their mind or says no. */
export async function pickReceipt(): Promise<ReceiptFile | undefined> {
  const choice = await new Promise<"camera" | "library" | undefined>((resolve) => {
    if (Platform.OS === "ios") ActionSheetIOS.showActionSheetWithOptions({ options: ["Take a photo", "Choose from photos", "Cancel"], cancelButtonIndex: 2, title: "Add the receipt" }, (index) => resolve(index === 0 ? "camera" : index === 1 ? "library" : undefined));
    else Alert.alert("Add the receipt", undefined, [{ text: "Take a photo", onPress: () => resolve("camera") }, { text: "Choose from photos", onPress: () => resolve("library") }, { text: "Cancel", style: "cancel", onPress: () => resolve(undefined) }], { cancelable: true, onDismiss: () => resolve(undefined) });
  });
  if (!choice) return undefined;
  const permission = choice === "camera" ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) { Alert.alert(choice === "camera" ? "Camera is off for VivaWorkbench" : "Photos are off for VivaWorkbench", "Turn it on in your phone's Settings to add a receipt."); return undefined; }
  const result = choice === "camera" ? await ImagePicker.launchCameraAsync({ mediaTypes: ["images"], quality: 0.6 }) : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.6 });
  const asset = result.canceled ? undefined : result.assets[0];
  if (!asset) return undefined;
  const type = asset.mimeType && /^image\/(jpeg|png|webp)$/.test(asset.mimeType) ? asset.mimeType : "image/jpeg";
  const extension = type === "image/png" ? "png" : type === "image/webp" ? "webp" : "jpg";
  return { uri: asset.uri, name: `receipt.${extension}`, type };
}

/** An expense being written at clock-out, with its receipt photo if one was taken. */
export interface ExpenseDraft { key: string; category?: ExpenseCategory; amount: string; note: string; receipt?: ReceiptFile }
export interface TravelDraft { participantKm: string; travelKm: string; travelMinutes: string; expenses: ExpenseDraft[] }
export const emptyTravel: TravelDraft = { participantKm: "", travelKm: "", travelMinutes: "", expenses: [] };
const number = (value: string) => Number(value.replace(",", "."));

/** The claims a clock-out draft adds up to, in order, with the receipt for each expense. */
export function draftClaims(draft: TravelDraft, options?: ClaimOptions | null): Array<{ input: ClaimInput; receipt?: ReceiptFile }> {
  const out: Array<{ input: ClaimInput; receipt?: ReceiptFile }> = [];
  if (number(draft.participantKm) > 0) out.push({ input: { kind: "participant_km", quantity: number(draft.participantKm) } });
  if (options?.betweenTravel && number(draft.travelKm) > 0) out.push({ input: { kind: "travel_km", quantity: number(draft.travelKm) } });
  if (options?.betweenTravel && number(draft.travelMinutes) > 0) out.push({ input: { kind: "travel_time", quantity: Math.round(number(draft.travelMinutes)) } });
  for (const expense of draft.expenses) if (expense.category && number(expense.amount) > 0) out.push({ input: { kind: "expense", category: expense.category, amount: Math.round(number(expense.amount) * 100) / 100, note: expense.note.trim() || undefined }, receipt: expense.receipt });
  return out;
}
/** What still needs fixing before the draft can be sent, in words. */
export function draftProblem(draft: TravelDraft) {
  for (const value of [draft.participantKm, draft.travelKm, draft.travelMinutes]) if (value.trim() && !(number(value) >= 0)) return "Kilometres and minutes need to be numbers.";
  if (number(draft.participantKm) > 2000 || number(draft.travelKm) > 2000) return "That's a lot of kilometres. Check the number.";
  for (const expense of draft.expenses) {
    if (!expense.category) return "Choose what each expense was for.";
    if (!(number(expense.amount) > 0)) return "Enter what you paid for each expense.";
    if (number(expense.amount) > 5000) return "An expense can be up to $5,000.";
  }
  return "";
}

function ReceiptThumb({ receipt, onPress, needed }: { receipt?: ReceiptFile; onPress: () => void; needed: boolean }) {
  return <Pressy accessibilityRole="button" accessibilityLabel={receipt ? "Change the receipt photo" : "Add a photo of the receipt"} onPress={onPress} scaleTo={0.96} style={[styles.receipt, needed && !receipt && styles.receiptNeeded]}>
    {receipt ? <Image source={{ uri: receipt.uri }} style={styles.receiptImage} accessibilityIgnoresInvertColors /> : <Icon name="camera-outline" size={20} color={needed ? colors.primaryText : colors.muted} />}
    <Text style={[styles.receiptText, needed && !receipt && { color: colors.primaryText }]}>{receipt ? "Receipt added" : needed ? "Receipt needed" : "Add receipt"}</Text>
  </Pressy>;
}

/** At clock-out: kilometres with the participant, travel between shifts (when the business claims it), and expenses. */
export function TravelCard({ options, value, onChange, loading }: { options?: ClaimOptions | null; value: TravelDraft; onChange: (next: TravelDraft) => void; loading?: boolean }) {
  const set = (patch: Partial<TravelDraft>) => onChange({ ...value, ...patch });
  const setExpense = (key: string, patch: Partial<ExpenseDraft>) => set({ expenses: value.expenses.map((item) => (item.key === key ? { ...item, ...patch } : item)) });
  const categories = options?.categories ?? [];
  const threshold = options?.receiptRequiredOver ?? 10;
  return <Card>
    <View style={styles.titleRow}><Icon name="car-outline" size={20} color={colors.primaryText} /><Text style={type.heading}>Travel and expenses</Text></View>
    <Text style={type.small}>Leave anything empty that you didn't do. You can add or change these later from Pay until they're approved.</Text>
    <TextField label="Kilometres you drove with the participant" value={value.participantKm} onChangeText={(text) => set({ participantKm: text })} keyboardType="decimal-pad" placeholder="0" maxLength={7} trailing={<Text style={styles.unit}>km</Text>} />
    {options?.betweenTravel ? <View style={styles.pair}>
      <View style={styles.flex}><TextField label="Km from your last shift" value={value.travelKm} onChangeText={(text) => set({ travelKm: text })} keyboardType="decimal-pad" placeholder="0" maxLength={7} trailing={<Text style={styles.unit}>km</Text>} /></View>
      <View style={styles.flex}><TextField label="Travel time" value={value.travelMinutes} onChangeText={(text) => set({ travelMinutes: text })} keyboardType="number-pad" placeholder="0" maxLength={3} trailing={<Text style={styles.unit}>min</Text>} /></View>
    </View> : null}
    {value.expenses.map((expense, index) => {
      const needed = number(expense.amount) > threshold;
      return <View key={expense.key} style={styles.expense}>
        <View style={styles.expenseHead}><Text style={type.label}>Expense {value.expenses.length > 1 ? index + 1 : ""}</Text>
          <Pressy accessibilityRole="button" accessibilityLabel="Remove this expense" onPress={() => { LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut); set({ expenses: value.expenses.filter((item) => item.key !== expense.key) }); }} style={styles.remove}><Icon name="close" size={18} color={colors.muted} /></Pressy></View>
        <View style={styles.chips}>{categories.map((category) => <Chip key={category.id} label={category.label} selected={expense.category === category.id} onPress={() => setExpense(expense.key, { category: category.id })} />)}</View>
        <View style={styles.pair}>
          <View style={styles.flex}><TextField label="What you paid" value={expense.amount} onChangeText={(text) => setExpense(expense.key, { amount: text })} keyboardType="decimal-pad" placeholder="0.00" maxLength={8} trailing={<Text style={styles.unit}>$</Text>} /></View>
          <ReceiptThumb receipt={expense.receipt} needed={needed} onPress={async () => { const receipt = await pickReceipt(); if (receipt) setExpense(expense.key, { receipt }); }} />
        </View>
        <TextField label="What it was (optional)" value={expense.note} onChangeText={(text) => setExpense(expense.key, { note: text })} placeholder="e.g. Cinema tickets" maxLength={300} />
        {needed && !expense.receipt ? <Text style={styles.warn}>Over {formatMoney(threshold)}: add a photo of the receipt so it can be approved.</Text> : null}
      </View>;
    })}
    <Button label={value.expenses.length ? "Add another expense" : "Add an expense"} icon="add" variant="secondary" size="md" disabled={loading || !categories.length} onPress={() => { LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut); set({ expenses: [...value.expenses, { key: `${Date.now()}-${value.expenses.length}`, amount: "", note: "" }] }); }} />
  </Card>;
}

/** A saved claim: what it is, where it is up to, and (while it is waiting) change, receipt and remove. */
export function ClaimRow({ claim, busy, onEdit, onReceipt, onRemove }: { claim: Claim; busy?: boolean; onEdit?: () => void; onReceipt?: () => void; onRemove?: () => void }) {
  const state = claimState(claim);
  const open = claim.status === "pending" && !claim.paid;
  return <View style={styles.row} accessible accessibilityLabel={`${claimText(claim)}, ${state.label}${claim.reason ? `. ${claim.reason}` : ""}`}>
    <View style={styles.rowIcon}><Icon name={claimIcon[claim.kind]} size={18} color={colors.primaryText} /></View>
    <View style={styles.flex}>
      <Text style={styles.rowTitle}>{claimText(claim)}</Text>
      {claim.note ? <Text style={type.small} numberOfLines={2}>{claim.note}</Text> : null}
      <Text style={[styles.rowState, { color: state.colour }]}>{state.label}{claim.kind === "expense" && claim.hasReceipt ? " · receipt added" : ""}</Text>
      {claim.status === "rejected" && claim.reason ? <Text style={styles.reason}>{claim.reason}</Text> : null}
      {open ? <View style={styles.actions}>
        {onEdit ? <Pressy accessibilityRole="button" onPress={onEdit} disabled={busy} style={styles.action}><Icon name="create-outline" size={16} color={colors.primaryText} /><Text style={styles.actionText}>Change</Text></Pressy> : null}
        {claim.kind === "expense" && onReceipt ? <Pressy accessibilityRole="button" onPress={onReceipt} disabled={busy} style={styles.action}><Icon name="camera-outline" size={16} color={colors.primaryText} /><Text style={styles.actionText}>{claim.hasReceipt ? "New receipt" : "Add receipt"}</Text></Pressy> : null}
        {onRemove ? <Pressy accessibilityRole="button" onPress={onRemove} disabled={busy} style={styles.action}><Icon name="trash-outline" size={16} color={colors.danger} /><Text style={[styles.actionText, { color: colors.danger }]}>Remove</Text></Pressy> : null}
      </View> : null}
    </View>
  </View>;
}

/** The fields for changing a saved claim. */
export function ClaimEditFields({ claim, onSave, onCancel, busy, categories }: { claim: Claim; onSave: (input: Partial<ClaimInput>) => void; onCancel: () => void; busy?: boolean; categories: ClaimOptions["categories"] }) {
  const [amount, setAmount] = useState(String(claim.kind === "expense" ? claim.amount : claim.quantity));
  const [note, setNote] = useState(claim.note);
  const [category, setCategory] = useState(claim.category);
  const value = number(amount);
  return <View style={styles.edit}>
    {claim.kind === "expense" ? <View style={styles.chips}>{categories.map((item) => <Chip key={item.id} label={item.label} selected={category === item.id} onPress={() => setCategory(item.id)} />)}</View> : null}
    <TextField label={claim.kind === "expense" ? "What you paid" : claim.kind === "travel_time" ? "Minutes" : "Kilometres"} value={amount} onChangeText={setAmount} keyboardType="decimal-pad" maxLength={8} trailing={<Text style={styles.unit}>{claim.kind === "expense" ? "$" : claim.kind === "travel_time" ? "min" : "km"}</Text>} />
    <TextField label="Note (optional)" value={note} onChangeText={setNote} maxLength={300} />
    <View style={styles.pair}>
      <Button label="Save" size="md" style={styles.flex} loading={busy} disabled={!(value > 0)} onPress={() => onSave(claim.kind === "expense" ? { amount: Math.round(value * 100) / 100, note: note.trim(), category } : { quantity: value, note: note.trim() })} />
      <Button label="Cancel" size="md" variant="ghost" style={styles.flex} onPress={onCancel} />
    </View>
  </View>;
}

export const expenseCategoryText = (category?: ExpenseCategory) => (category ? expenseLabel[category] : "Expense");

const styles = StyleSheet.create({
  flex: { flex: 1 },
  titleRow: { flexDirection: "row", alignItems: "center", gap: space.sm },
  pair: { flexDirection: "row", gap: space.md, alignItems: "flex-end" },
  unit: { paddingHorizontal: space.md, fontSize: 14, fontWeight: "700", color: colors.muted },
  expense: { gap: space.md, padding: space.md, borderRadius: radius.md, backgroundColor: colors.surfaceMuted },
  expenseHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  remove: { width: 32, height: 32, alignItems: "center", justifyContent: "center", borderRadius: 16 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  receipt: { width: 96, height: 76, borderRadius: radius.md, borderWidth: 1.5, borderStyle: "dashed", borderColor: colors.borderStrong, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center", gap: 4, overflow: "hidden" },
  receiptNeeded: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  receiptImage: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, opacity: 0.35 },
  receiptText: { fontSize: 11.5, fontWeight: "700", color: colors.muted, textAlign: "center" },
  warn: { fontSize: 13, fontWeight: "600", color: colors.warning },
  row: { flexDirection: "row", gap: space.md, paddingVertical: space.md },
  rowIcon: { width: 34, height: 34, borderRadius: 10, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center" },
  rowTitle: { fontSize: 15, fontWeight: "700", color: colors.ink },
  rowState: { fontSize: 13, fontWeight: "800", marginTop: 3 },
  reason: { fontSize: 13, color: colors.danger, marginTop: 2 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: space.lg, marginTop: space.sm },
  action: { flexDirection: "row", alignItems: "center", gap: 5, minHeight: 36 },
  actionText: { fontSize: 13.5, fontWeight: "700", color: colors.primaryText },
  edit: { gap: space.md, paddingVertical: space.md },
});
