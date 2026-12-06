import { StyleSheet, Text, View } from "react-native";
import type { NoteStatus, ShiftStatus } from "../api";
import { colors, radius } from "../theme";
import { Icon, type IconName } from "./Icon";
import { PulseDot } from "./PulseDot";

export type Tone = "brand" | "success" | "danger" | "warning" | "info" | "neutral";
export const toneColors: Record<Tone, { bg: string; fg: string }> = {
  brand: { bg: colors.primarySoft, fg: colors.primaryText },
  success: { bg: colors.successSoft, fg: colors.success },
  danger: { bg: colors.dangerSoft, fg: colors.danger },
  warning: { bg: colors.warningSoft, fg: colors.warning },
  info: { bg: colors.infoSoft, fg: colors.info },
  neutral: { bg: colors.surfaceMuted, fg: colors.muted },
};

export function Badge({ label, tone = "neutral", icon, live }: { label: string; tone?: Tone; icon?: IconName; live?: boolean }) {
  const { bg, fg } = toneColors[tone];
  return <View style={[styles.badge, { backgroundColor: bg }]} accessible accessibilityLabel={label}>
    {live ? <PulseDot color={fg} size={7} /> : icon ? <Icon name={icon} size={12} color={fg} /> : null}
    <Text style={[styles.text, { color: fg }]}>{label}</Text>
  </View>;
}

const shiftStatus: Record<ShiftStatus, { label: string; tone: Tone; icon?: IconName; live?: boolean }> = {
  draft: { label: "Draft", tone: "neutral" },
  published: { label: "Scheduled", tone: "info", icon: "calendar-outline" },
  in_progress: { label: "Clocked in", tone: "brand", live: true },
  completed: { label: "Completed", tone: "success", icon: "checkmark-circle" },
  cancelled: { label: "Cancelled", tone: "danger", icon: "close-circle" },
};
export const ShiftStatusBadge = ({ status }: { status: ShiftStatus }) => <Badge {...shiftStatus[status]} />;

export const noteStatus: Record<NoteStatus, { label: string; tone: Tone; icon: IconName }> = {
  submitted: { label: "Submitted", tone: "info", icon: "paper-plane" },
  returned: { label: "Returned", tone: "danger", icon: "arrow-undo" },
  approved: { label: "Approved", tone: "success", icon: "checkmark-circle" },
};
export const NoteStatusBadge = ({ status }: { status: NoteStatus }) => <Badge {...noteStatus[status]} />;

const styles = StyleSheet.create({
  badge: { flexDirection: "row", alignItems: "center", gap: 5, alignSelf: "flex-start", paddingHorizontal: 9, paddingVertical: 4, borderRadius: radius.pill },
  text: { fontSize: 12, fontWeight: "700" },
});
