// Chatlar uchun umumiy UI bo'laklari (LoadChat.js va DirectChat.js):
//   • SendIcon — Telegram samolyotcha (paper plane) belgisi
//   • MicIcon — mikrofon belgisi
//   • VoiceBubble — ▶ / ❚❚ ovozli xabar pleyeri
//   • VOICE_OPTIONS — 16 kHz mono AAC yozuv sozlamasi
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { RecordingPresets } from "expo-audio";
import { colors, space, themed } from "../theme.js";

export const VOICE_MAX_MS = 120_000;
export const VOICE_MIN_MS = 3_000;
export const CANCEL_DX = -90;
export const LOCK_DY = -80;

export const VOICE_OPTIONS = {
  ...RecordingPresets.HIGH_QUALITY,
  extension: ".aac",
  sampleRate: 16000,
  numberOfChannels: 1,
  bitRate: 32000,
  android: { extension: ".aac", outputFormat: "aac_adts", audioEncoder: "aac", sampleRate: 16000 },
};

export const clock = (ms) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, "0")}`;

// Telegram yuborish samolyotchasi: qiyshaygan oq uchburchak + dumidagi kesik + o'rta chiziq
export function SendIcon() {
  return (
    <View style={styles.planeWrap} pointerEvents="none">
      <View style={styles.planeBody} />
      <View style={styles.planeTailCut} />
      <View style={styles.planeFold} />
    </View>
  );
}

// Mikrofon belgisi: kapsula, «U» ushlagich, oyoqcha va taglik
export function MicIcon() {
  return (
    <View style={styles.mic} pointerEvents="none">
      <View style={styles.micHead} />
      <View style={styles.micCup} />
      <View style={styles.micStem} />
      <View style={styles.micBase} />
    </View>
  );
}

// Ovozli xabar: ▶ / ❚❚, chiziq va davomiylik
export function VoiceBubble({ item, mine, onPlay, playback }) {
  const total = (playback?.duration ? playback.duration * 1000 : 0) || item.durationMs || 0;
  const at = playback ? playback.currentTime * 1000 : 0;
  const part = total ? Math.min(at / total, 1) : 0;
  const isPlaying = Boolean(playback?.playing);
  return (
    <View style={styles.voice}>
      <Pressable
        role="button"
        aria-label={isPlaying ? "To'xtatish" : "Eshitish"}
        onPress={() => !item.pending && onPlay?.(item)}
        style={[styles.playBtn, mine && styles.playBtnMine]}
        hitSlop={8}
      >
        {playback?.isBuffering && !isPlaying ? (
          <ActivityIndicator size="small" color={mine ? colors.accent : colors.accentText} />
        ) : (
          <Text style={[styles.playIcon, mine && styles.playIconMine]}>{isPlaying ? "❚❚" : "▶"}</Text>
        )}
      </Pressable>
      <View style={styles.voiceRight}>
        <View style={[styles.voiceTrack, mine && styles.voiceTrackMine]}>
          <View style={[styles.voiceFill, mine && styles.voiceFillMine, { width: `${Math.round(part * 100)}%` }]} />
        </View>
        <Text style={[styles.voiceTime, mine && styles.meSoft]}>{clock(playback && at > 0 ? at : total)}</Text>
      </View>
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    planeWrap: {
      width: 22,
      height: 20,
      alignItems: "center",
      justifyContent: "center",
      marginLeft: 2,
      marginBottom: 1,
      transform: [{ rotate: "-28deg" }],
    },
    planeBody: {
      width: 0,
      height: 0,
      borderTopWidth: 9.5,
      borderBottomWidth: 9.5,
      borderLeftWidth: 21,
      borderTopColor: "transparent",
      borderBottomColor: "transparent",
      borderLeftColor: "#fff",
    },
    planeTailCut: {
      position: "absolute",
      left: -1,
      top: 5.5,
      width: 0,
      height: 0,
      borderTopWidth: 4,
      borderBottomWidth: 4,
      borderLeftWidth: 7.5,
      borderTopColor: "transparent",
      borderBottomColor: "transparent",
      borderLeftColor: colors.accent,
    },
    planeFold: {
      position: "absolute",
      left: 5,
      top: 8.8,
      width: 12,
      height: 1.8,
      borderRadius: 1,
      backgroundColor: colors.accent,
    },
    mic: { width: 22, height: 26, alignItems: "center" },
    micHead: { width: 10, height: 15, borderRadius: 5, backgroundColor: "#fff" },
    micCup: {
      position: "absolute",
      top: 7,
      width: 18,
      height: 12,
      borderWidth: 2.2,
      borderTopWidth: 0,
      borderColor: "#fff",
      borderBottomLeftRadius: 9,
      borderBottomRightRadius: 9,
    },
    micStem: { position: "absolute", top: 19, width: 2.2, height: 4, backgroundColor: "#fff" },
    micBase: { position: "absolute", top: 22.5, width: 9, height: 2.2, borderRadius: 1.1, backgroundColor: "#fff" },
    voice: { flexDirection: "row", alignItems: "center", gap: space.sm, minWidth: 200 },
    playBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.accent, alignItems: "center", justifyContent: "center" },
    playBtnMine: { backgroundColor: "#fff" },
    playIcon: { color: colors.accentText, fontSize: 15, fontWeight: "800" },
    playIconMine: { color: colors.accent },
    voiceRight: { flex: 1, gap: 4 },
    voiceTrack: { height: 4, borderRadius: 2, backgroundColor: colors.line, overflow: "hidden" },
    voiceTrackMine: { backgroundColor: "rgba(255,255,255,0.35)" },
    voiceFill: { height: "100%", backgroundColor: colors.accent },
    voiceFillMine: { backgroundColor: "#fff" },
    voiceTime: { fontSize: 12, color: colors.hint },
    meSoft: { color: "rgba(255,255,255,0.8)" },
  }),
);
