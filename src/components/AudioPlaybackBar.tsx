import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus, type AudioSource } from "expo-audio";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { formatClock } from "../format";
import { colors, radius, space } from "../theme";
import { Icon } from "./Icon";
import { Pressy } from "./Pressy";

/**
 * Play / pause with a progress track. The source is only loaded on first play, so opening a
 * note doesn't download its recording until the person asks for it.
 */
export function AudioPlaybackBar({ source, durationSeconds, label = "Voice note" }: { source: AudioSource; durationSeconds?: number; label?: string }) {
  const player = useAudioPlayer(null, { updateInterval: 200 });
  const status = useAudioPlayerStatus(player);
  const loadedKey = useRef<string | null>(null);
  const [requested, setRequested] = useState(false);
  const [failed, setFailed] = useState(false);
  const key = JSON.stringify(source);

  // A new recording replaces the old one: reset so the next play loads it.
  useEffect(() => { loadedKey.current = null; setRequested(false); setFailed(false); try { player.pause(); } catch { /* released */ } }, [key, player]);

  useEffect(() => {
    if (status.didJustFinish) { player.pause(); player.seekTo(0).catch(() => undefined); }
  }, [status.didJustFinish, player]);

  // Start playing once a freshly replaced source has loaded.
  useEffect(() => {
    if (requested && status.isLoaded && !status.playing) { player.play(); setRequested(false); }
  }, [requested, status.isLoaded, status.playing, player]);

  async function toggle() {
    setFailed(false);
    if (status.playing) { player.pause(); return; }
    try {
      // Recording mode routes iOS playback to the earpiece; switch back to the speaker.
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
      if (loadedKey.current !== key) {
        loadedKey.current = key;
        player.replace(source);
        setRequested(true);
        return;
      }
      if (status.duration > 0 && status.currentTime >= status.duration - 0.2) await player.seekTo(0);
      player.play();
    } catch {
      setFailed(true);
    }
  }

  const total = status.duration > 0 ? status.duration : durationSeconds ?? 0;
  const progress = total > 0 ? Math.min(1, status.currentTime / total) : 0;
  const loading = requested || (loadedKey.current === key && status.isBuffering && !status.playing);
  return <View style={styles.wrap}>
    <Pressy accessibilityRole="button" accessibilityLabel={status.playing ? `Pause ${label}` : `Play ${label}`} onPress={toggle} style={styles.play} scaleTo={0.9}>
      {loading ? <ActivityIndicator color={colors.white} size="small" /> : <Icon name={status.playing ? "pause" : "play"} size={20} color={colors.white} />}
    </Pressy>
    <View style={styles.fill}>
      <Text style={styles.label} numberOfLines={1}>{failed ? "Couldn't play this recording" : label}</Text>
      <View style={styles.track}><View style={[styles.progress, { width: `${progress * 100}%` }]} /></View>
    </View>
    <Text style={styles.time}>{formatClock(status.currentTime > 0 ? status.currentTime : total)}</Text>
  </View>;
}

const styles = StyleSheet.create({
  wrap: { flexDirection: "row", alignItems: "center", gap: space.md, backgroundColor: colors.primarySoft, borderRadius: radius.md, padding: space.sm + 2, borderWidth: 1, borderColor: colors.primaryTint },
  play: { width: 42, height: 42, borderRadius: 21, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center" },
  fill: { flex: 1, gap: 7 },
  label: { fontSize: 13, fontWeight: "700", color: colors.ink },
  track: { height: 5, borderRadius: 3, backgroundColor: colors.primaryTint, overflow: "hidden" },
  progress: { height: 5, borderRadius: 3, backgroundColor: colors.brand },
  time: { fontSize: 13, fontWeight: "700", color: colors.primaryText, fontVariant: ["tabular-nums"], minWidth: 40, textAlign: "right" },
});
