import { RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioRecorder, useAudioRecorderState, type AudioSource, type RecordingOptions } from "expo-audio";
import { useEffect, useRef, useState } from "react";
import { Alert, Animated, Linking, StyleSheet, Text, View } from "react-native";
import type { Recording } from "../api";
import { formatClock } from "../format";
import { colors, radius, space, type } from "../theme";
import { AudioPlaybackBar } from "./AudioPlaybackBar";
import { Banner } from "./Banner";
import { Button } from "./Button";
import { cardStyle } from "./Card";
import { Icon } from "./Icon";
import { Pressy } from "./Pressy";

export const MAX_RECORDING_SECONDS = 600;
const recordingOptions: RecordingOptions = { ...RecordingPresets.HIGH_QUALITY, isMeteringEnabled: true };
type Phase = "idle" | "starting" | "recording" | "stopping";

interface Props {
  recording: Recording | null;
  onChange: (recording: Recording | null) => void;
  /** A recording already attached to the note being edited. */
  existing?: { source: AudioSource; durationSeconds?: number };
  onTranscribe?: () => void;
  transcribing?: boolean;
  disabled?: boolean;
  onRecordingChange?: (active: boolean) => void;
}

/** Big pulsing mic button shown while recording. */
function RecordingPulse({ level }: { level: number }) {
  const pulse = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(pulse, { toValue: 1, duration: 1400, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [pulse]);
  const ring = (offset: number) => ({
    opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.45 - offset * 0.15, 0] }),
    transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1 + offset * 0.15, 1.9 + offset * 0.3] }) }],
  });
  return <View style={styles.pulseWrap}>
    <Animated.View style={[styles.ring, ring(0)]} />
    <Animated.View style={[styles.ring, ring(1)]} />
    <View style={[styles.core, { transform: [{ scale: 1 + level * 0.12 }] }]}><Icon name="mic" size={30} color={colors.white} /></View>
  </View>;
}

/** Five bars driven by the recorder's input level. */
function LevelBars({ level }: { level: number }) {
  return <View style={styles.bars}>
    {[0.5, 0.8, 1, 0.75, 0.55].map((weight, index) => <View key={index} style={[styles.bar, { height: 6 + Math.round(level * weight * 22) }]} />)}
  </View>;
}

export function VoiceRecorder({ recording, onChange, existing, onTranscribe, transcribing, disabled, onRecordingChange }: Props) {
  const recorder = useAudioRecorder(recordingOptions);
  const state = useAudioRecorderState(recorder, 150);
  const [phase, setPhase] = useState<Phase>("idle");
  const [denied, setDenied] = useState(false);
  const [error, setError] = useState("");
  const lastMillis = useRef(0);
  const sawRecording = useRef(false);

  useEffect(() => { onRecordingChange?.(phase === "recording" || phase === "starting"); }, [phase, onRecordingChange]);
  useEffect(() => { if (state.isRecording) { lastMillis.current = state.durationMillis; sawRecording.current = true; } }, [state.isRecording, state.durationMillis]);

  async function start() {
    if (disabled || phase !== "idle") return;
    setError("");
    try {
      const permission = await requestRecordingPermissionsAsync();
      if (!permission.granted) { setDenied(true); return; }
      setDenied(false);
      setPhase("starting");
      lastMillis.current = 0;
      sawRecording.current = false;
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record({ forDuration: MAX_RECORDING_SECONDS });
      setPhase("recording");
    } catch {
      setPhase("idle");
      setError("Couldn't start the microphone. Close other apps using it and try again, or type your note.");
    }
  }

  async function finish() {
    if (phase === "stopping" || phase === "idle") return;
    setPhase("stopping");
    const seconds = Math.min(MAX_RECORDING_SECONDS, Math.max(1, Math.round(Math.max(lastMillis.current, state.durationMillis) / 1000)));
    try { await recorder.stop(); } catch { /* already stopped by the 10-minute limit */ }
    await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => undefined);
    const uri = recorder.uri ?? state.url;
    if (uri) onChange({ uri, durationSeconds: seconds });
    else setError("The recording couldn't be saved. Please try again.");
    setPhase("idle");
  }

  // Stop at the 10-minute limit (the native recorder also stops itself via forDuration).
  useEffect(() => {
    if (phase !== "recording") return;
    if (state.durationMillis >= MAX_RECORDING_SECONDS * 1000 || (sawRecording.current && !state.isRecording)) void finish();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, state.durationMillis, state.isRecording]);

  function confirm(title: string, message: string, action: string, run: () => void) {
    Alert.alert(title, message, [{ text: "Cancel", style: "cancel" }, { text: action, style: "destructive", onPress: run }]);
  }
  const reRecord = () => confirm("Record again?", "Your current recording will be replaced.", "Record again", () => { onChange(null); void start(); });
  const discard = () => confirm("Discard recording?", "This recording will be deleted from your phone.", "Discard", () => onChange(null));

  const elapsed = state.durationMillis / 1000;
  const level = state.metering === undefined ? 0.3 : Math.max(0, Math.min(1, (state.metering + 55) / 55));
  const remaining = MAX_RECORDING_SECONDS - elapsed;
  const active = phase === "recording" || phase === "starting" || phase === "stopping";

  return <View style={[cardStyle, styles.card, active && styles.cardActive]}>
    <View style={styles.headerRow}>
      <View style={styles.iconBadge}><Icon name="mic" size={16} color={colors.primaryText} /></View>
      <View style={styles.fill}>
        <Text style={type.heading}>Voice note</Text>
        <Text style={type.small}>Talk through the shift — up to 10 minutes.</Text>
      </View>
    </View>

    {denied ? <Banner tone="warning" title="Microphone access is off" message="Turn on microphone access for VivaWorkbench in Settings to record voice notes. You can keep typing your note below.">
      <View style={styles.inlineActions}>
        <Button label="Open Settings" size="sm" variant="secondary" icon="settings-outline" onPress={() => { void Linking.openSettings(); }} />
        <Button label="Keep typing" size="sm" variant="ghost" onPress={() => setDenied(false)} />
      </View>
    </Banner> : null}
    {error ? <Banner tone="danger" message={error} /> : null}

    {active ? <View style={styles.recording} accessibilityLiveRegion="polite">
      <RecordingPulse level={level} />
      <View style={styles.timerRow}>
        <View style={styles.recDot} />
        <Text style={styles.timer} accessibilityLabel={`Recording, ${formatClock(elapsed)}`}>{formatClock(elapsed)}</Text>
        <LevelBars level={phase === "recording" ? level : 0} />
      </View>
      <Text style={[type.small, remaining <= 60 && styles.warn]}>{phase === "starting" ? "Starting microphone…" : remaining <= 60 ? `${Math.ceil(Math.max(0, remaining))}s left` : "Recording — tap stop when you're done"}</Text>
      <Pressy accessibilityRole="button" accessibilityLabel="Stop recording" onPress={finish} disabled={phase !== "recording"} style={styles.stop} scaleTo={0.92}>
        <View style={styles.stopSquare} />
        <Text style={styles.stopLabel}>Stop</Text>
      </Pressy>
    </View> : recording ? <View style={styles.recorded}>
      <AudioPlaybackBar source={{ uri: recording.uri }} durationSeconds={recording.durationSeconds} label={`New recording · ${formatClock(recording.durationSeconds)}`} />
      {onTranscribe ? <Button label={transcribing ? "Transcribing…" : "Transcribe into note"} icon="sparkles" variant="secondary" size="md" loading={transcribing} disabled={disabled} onPress={onTranscribe} /> : null}
      <View style={styles.inlineActions}>
        <Button label="Re-record" icon="refresh" variant="ghost" size="sm" disabled={disabled || transcribing} onPress={reRecord} />
        <Button label="Discard" icon="trash-outline" variant="danger" size="sm" disabled={disabled || transcribing} onPress={discard} />
      </View>
    </View> : <View style={styles.recorded}>
      {existing ? <AudioPlaybackBar source={existing.source} durationSeconds={existing.durationSeconds} label="Attached recording" /> : null}
      <Pressy accessibilityRole="button" accessibilityLabel={existing ? "Record a new voice note to replace the attached one" : "Start recording"} onPress={start} disabled={disabled} style={[styles.start, disabled && styles.disabled]}>
        <View style={styles.startMic}><Icon name="mic" size={22} color={colors.white} /></View>
        <View style={styles.fill}>
          <Text style={styles.startTitle}>{existing ? "Record a replacement" : "Tap to record"}</Text>
          <Text style={type.small}>Your supervisor can listen to it with the note.</Text>
        </View>
      </Pressy>
    </View>}
  </View>;
}

const styles = StyleSheet.create({
  card: { gap: space.md },
  cardActive: { borderColor: colors.brand, borderWidth: 1.5 },
  headerRow: { flexDirection: "row", alignItems: "center", gap: space.md },
  iconBadge: { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center" },
  fill: { flex: 1, gap: 2 },
  inlineActions: { flexDirection: "row", gap: space.sm, flexWrap: "wrap", marginTop: 4 },
  recording: { alignItems: "center", gap: space.md, paddingVertical: space.sm },
  pulseWrap: { width: 120, height: 120, alignItems: "center", justifyContent: "center" },
  ring: { position: "absolute", width: 76, height: 76, borderRadius: 38, backgroundColor: colors.brand },
  core: { width: 76, height: 76, borderRadius: 38, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center" },
  timerRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  recDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.danger },
  timer: { fontSize: 30, fontWeight: "800", color: colors.ink, fontVariant: ["tabular-nums"], letterSpacing: -0.5 },
  bars: { flexDirection: "row", alignItems: "center", gap: 3, height: 30 },
  bar: { width: 4, borderRadius: 2, backgroundColor: colors.brand },
  warn: { color: colors.warning, fontWeight: "700" },
  stop: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: colors.ink, paddingHorizontal: 26, minHeight: 50, borderRadius: radius.pill },
  stopSquare: { width: 14, height: 14, borderRadius: 3, backgroundColor: colors.white },
  stopLabel: { color: colors.white, fontSize: 16, fontWeight: "700" },
  recorded: { gap: space.md },
  start: { flexDirection: "row", alignItems: "center", gap: space.md, padding: space.md, borderRadius: radius.md, borderWidth: 1.5, borderStyle: "dashed", borderColor: colors.primaryTint, backgroundColor: colors.primarySoft },
  startMic: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center" },
  startTitle: { fontSize: 16, fontWeight: "800", color: colors.ink },
  disabled: { opacity: 0.5 },
});
