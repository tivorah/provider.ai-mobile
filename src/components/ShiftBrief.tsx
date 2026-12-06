import { useCallback, useEffect, useState } from "react";
import { Linking, StyleSheet, Text, View } from "react-native";
import { ApiError, errorMessage, workerApi, type ShiftBrief } from "../api";
import { useSession } from "../app-context";
import { formatDayShort, formatRelative, formatTime } from "../format";
import { colors, radius, space, type } from "../theme";
import { Banner } from "./Banner";
import { cardStyle } from "./Card";
import { FadeIn } from "./FadeIn";
import { Icon, type IconName } from "./Icon";
import { Pressy } from "./Pressy";
import { Skeleton } from "./Skeleton";

const wellbeingWords: Record<string, string> = { great: "Great", good: "Good", okay: "Okay", low: "Low", distressed: "Distressed" };
const call = (phone: string) => { void Linking.openURL(`tel:${phone.replace(/[^\d+]/g, "")}`).catch(() => undefined); };

function CallRow({ icon, title, detail, phone }: { icon: IconName; title: string; detail: string; phone?: string }) {
  return <View style={styles.row}>
    <View style={styles.rowIcon}><Icon name={icon} size={18} color={colors.primaryText} /></View>
    <View style={styles.fill}><Text style={styles.rowTitle} numberOfLines={1}>{title}</Text><Text style={type.small} numberOfLines={2}>{detail}</Text></View>
    {phone ? <Pressy accessibilityRole="button" accessibilityLabel={`Call ${title}, ${phone}`} onPress={() => call(phone)} style={styles.callButton} scaleTo={0.92} hitSlop={6}>
      <Icon name="call" size={17} color={colors.white} />
    </Pressy> : null}
  </View>;
}

/**
 * "Before you go": who they are supporting and how they like to be called, alerts first, how to communicate, who to call,
 * and what the last worker handed over. Only the worker on the shift sees it, from two weeks before until two days after.
 */
export function ShiftBriefSection({ shiftId }: { shiftId: string }) {
  const { token } = useSession();
  const [brief, setBrief] = useState<ShiftBrief | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "hidden" | "error">("loading");
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    setState((current) => (current === "ready" ? current : "loading"));
    try { setBrief(await workerApi.shiftBrief(token, shiftId)); setState("ready"); }
    catch (cause) {
      // Outside the window, or not this worker's shift any more: nothing to show, and nothing to worry about.
      if (cause instanceof ApiError && (cause.status === 404 || cause.status === 403)) { setState("hidden"); return; }
      setError(errorMessage(cause, "Couldn't load the brief for this shift.")); setState("error");
    }
  }, [shiftId, token]);
  useEffect(() => { void load(); }, [load]);

  if (state === "hidden") return null;
  if (state === "loading") return <View style={[cardStyle, styles.card]} accessibilityLabel="Loading the shift brief" accessible><Skeleton width="40%" height={12} /><Skeleton width="80%" height={18} /><Skeleton width="65%" height={12} /></View>;
  if (state === "error" || !brief) return <Banner tone="warning" title="Brief not loaded" message={error}>
    <Pressy accessibilityRole="button" onPress={() => void load()} style={styles.retry}><Text style={styles.retryText}>Try again</Text></Pressy>
  </Banner>;

  const { participant, contact, handover } = brief;
  const called = participant.preferredName && !participant.name.startsWith(participant.preferredName) ? `${participant.name} · likes to be called ${participant.preferredName}` : participant.name;
  return <FadeIn style={styles.wrap}>
    <View style={styles.heading}><Icon name="sparkles" size={16} color={colors.primaryText} /><Text style={type.heading}>Before you go</Text></View>
    {participant.alerts.length ? <View style={styles.alerts} accessibilityRole="alert">
      <View style={styles.alertsHead}><Icon name="warning" size={18} color={colors.danger} /><Text style={styles.alertsTitle}>{participant.alerts.length === 1 ? "Important" : `${participant.alerts.length} important things`}</Text></View>
      {participant.alerts.map((alert) => <View key={alert} style={styles.alertRow}><View style={styles.bullet} /><Text style={styles.alertText}>{alert}</Text></View>)}
    </View> : null}
    <View style={[cardStyle, styles.card]}>
      <CallRow icon="person-outline" title={participant.preferredName ?? participant.name} detail={participant.phone ? `${called} · ${participant.phone}` : called} phone={participant.phone} />
      {contact ? <CallRow icon="people-outline" title={contact.name} detail={`${contact.relationship}${contact.phone ? ` · ${contact.phone}` : " · no phone on file"}`} phone={contact.phone} /> : null}
      {participant.communication.map((item) => <View key={item.label} style={styles.fact}><Text style={styles.factLabel}>{item.label}</Text><Text style={styles.factValue}>{item.value}</Text></View>)}
    </View>
    {handover ? <View style={[cardStyle, styles.card]}>
      <View style={styles.handoverHead}>
        <Icon name="chatbubble-ellipses-outline" size={17} color={colors.info} />
        <Text style={[styles.rowTitle, styles.fill]} numberOfLines={1}>Last handover from {handover.author}</Text>
        <Text style={type.small}>{formatRelative(handover.at)}</Text>
      </View>
      <Text style={type.body} numberOfLines={8}>{handover.body}</Text>
      <Text style={type.small}>{formatDayShort(handover.at)}, {formatTime(handover.at)}{handover.wellbeing ? ` · they were ${wellbeingWords[handover.wellbeing]?.toLowerCase() ?? handover.wellbeing}` : ""}</Text>
    </View> : <Text style={[type.small, styles.none]}>No earlier note for this person yet. Yours will be the first handover.</Text>}
  </FadeIn>;
}

const styles = StyleSheet.create({
  wrap: { gap: space.md }, fill: { flex: 1 },
  heading: { flexDirection: "row", alignItems: "center", gap: 6 },
  card: { gap: space.md },
  alerts: { backgroundColor: colors.dangerSoft, borderRadius: radius.lg, padding: space.lg, gap: space.sm, borderWidth: 1, borderColor: "#f5c7c7" },
  alertsHead: { flexDirection: "row", alignItems: "center", gap: space.sm },
  alertsTitle: { fontSize: 14, fontWeight: "800", color: colors.danger },
  alertRow: { flexDirection: "row", gap: space.sm, alignItems: "flex-start" },
  bullet: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.danger, marginTop: 8 },
  alertText: { flex: 1, fontSize: 15, lineHeight: 22, color: "#7f1d1d", fontWeight: "600" },
  row: { flexDirection: "row", alignItems: "center", gap: space.md },
  rowIcon: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center" },
  rowTitle: { fontSize: 15, fontWeight: "700", color: colors.ink },
  callButton: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.success, alignItems: "center", justifyContent: "center" },
  fact: { gap: 2, paddingLeft: 48 },
  factLabel: { fontSize: 12, fontWeight: "700", color: colors.muted }, factValue: { fontSize: 15, color: colors.ink },
  handoverHead: { flexDirection: "row", alignItems: "center", gap: space.sm },
  none: { paddingHorizontal: space.xs },
  retry: { alignSelf: "flex-start", marginTop: 6 }, retryText: { color: colors.warning, fontWeight: "800" },
});
