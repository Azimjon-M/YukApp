// Shaxsiy chat xonasi — ko'rinishi va ishlashi «📝 E'lon berish» (LoadChat.js) kabi:
//   • Teskari (inverted) FlatList — eng yangi xabar pastda, klaviatura ochilganda sakramaydi
//   • Agent (Sarvar) suhbatida: tepada «So'rovlar bo'lsa agentga murojaat qiling» ma'lumoti + obunaga qarab kunlik limit
//   • Ovozli xabar (🎤): Pro va Max obunalarda ishlaydi (Free'da qulf + Obuna sahifasiga yo'l)
//   • Telegram samolyotcha yuborish tugmasi (ChatUi.js SendIcon)
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  Animated,
  AppState,
  FlatList,
  KeyboardAvoidingView,
  Linking,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  Vibration,
  View,
} from "react-native";
import {
  getRecordingPermissionsAsync,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioPlayer,
  useAudioPlayerStatus,
  useAudioRecorder,
  useAudioRecorderState,
} from "expo-audio";
import { File, UploadType } from "expo-file-system";
import { router, useFocusEffect } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { PLANS, VOICE_CHAT_PLAN_ERROR, agentLimitText, canSendVoiceChat } from "@yuk/shared";
import { chatVoiceSource, chatVoiceUpload, getDirectChat, readUpload, sendDirectMessage } from "../api.js";
import { formatChatTime, mergeDirectMessages, peerTitle } from "../directChats.js";
import { useDirectChats } from "../directChatsContext.js";
import { useSession } from "../session.js";
import { toast } from "../toast.js";
import { colors, radius, space, themed } from "../theme.js";
import { Button, Spinner } from "../ui.js";
import { CANCEL_DX, LOCK_DY, MicIcon, SendIcon, VOICE_MAX_MS, VOICE_MIN_MS, VOICE_OPTIONS, VoiceBubble, clock } from "./ChatUi.js";

const POLL_MS = 2_500;
let localSeq = 0;

function makeVoicePan({ drag, setMode }) {
  let latest = { mode: "idle", start: null, finish: null };
  const setLatest = (next) => {
    latest = { ...latest, ...next };
  };
  const setBoth = (next) => {
    latest.mode = next;
    setMode(next);
  };
  const pan = PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderGrant: () => {
      setBoth("hold");
      latest.start?.();
    },
    onPanResponderMove: (_, g) => {
      if (latest.mode !== "hold" && latest.mode !== "cancel") return;
      drag.setValue({ x: Math.min(0, g.dx), y: Math.min(0, g.dy) });
      let next = g.dx < CANCEL_DX ? "cancel" : "hold";
      if (g.dy < LOCK_DY) {
        next = "locked";
        drag.setValue({ x: 0, y: 0 });
        Vibration.vibrate(20);
      }
      if (next !== latest.mode) setBoth(next);
    },
    onPanResponderRelease: () => {
      if (latest.mode === "locked") return;
      latest.finish?.(latest.mode === "hold");
    },
    onPanResponderTerminate: () => {
      if (latest.mode !== "locked") latest.finish?.(false);
    },
  });
  return { pan, setLatest };
}

export function DirectChat({ peerId, initialPeer = null, onPeer }) {
  const { me } = useSession();
  const canVoice = canSendVoiceChat(me);
  const insets = useSafeAreaInsets();
  const { clearPeerUnread, refresh: refreshList } = useDirectChats();
  const [peer, setPeer] = useState(initialPeer);
  const [isAgent, setIsAgent] = useState(false);
  const [agentInfo, setAgentInfo] = useState("");
  const [quota, setQuota] = useState(null);
  const [messages, setMessages] = useState([]);
  const [pending, setPending] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorText, setErrorText] = useState("");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const alive = useRef(true);
  const polling = useRef(0); // ketayotgan jim so'rov boshlangan vaqt (0 — yo'q)
  const peerSign = useRef(""); // oxirgi suhbatdosh ma'lumoti (o'zgarganini bilish uchun)
  const busyRef = useRef(false); // ikki marta tez bosilsa ham bitta xabar ketadi
  const lastId = useMemo(() => messages.filter((m) => !m.local).reduce((max, m) => Math.max(max, m.id), 0), [messages]);
  const lastIdRef = useRef(0);
  useEffect(() => {
    lastIdRef.current = lastId;
  }, [lastId]);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const sync = useCallback(
    async ({ incremental = false } = {}) => {
      if (!peerId) {
        // noto'g'ri manzil — abadiy aylanma belgi emas, tushunarli xabar
        setLoading(false);
        setErrorText("Chat topilmadi");
        return;
      }
      // Jim so'rov: oldingisi hali javob bermagan bo'lsa yangisi yuborilmaydi va ichkarida qayta urinilmaydi —
      // sekin internetda yoki server qayta ishga tushayotganda so'rovlar ustma-ust yig'ilib qolmasin
      if (incremental && polling.current && Date.now() - polling.current < 15_000) return;
      if (incremental) polling.current = Date.now();
      try {
        const data = await getDirectChat(peerId, incremental ? lastIdRef.current : 0, incremental ? { retry: false, timeout: 10_000 } : undefined);
        if (!alive.current || !data) return;
        setErrorText("");
        // O'zgarmagan bo'lsa holat tegilmaydi — har 2.5 soniyada ekran (va sarlavha) bekorga qayta chizilmasin
        if (data.peer) {
          const sign = JSON.stringify(data.peer);
          if (sign !== peerSign.current) {
            peerSign.current = sign;
            setPeer(data.peer);
            onPeer?.(data.peer);
          }
        }
        if (data.isAgent) setIsAgent(true);
        if (data.agentInfo) setAgentInfo(data.agentInfo);
        if (data.quota) setQuota((prev) => (JSON.stringify(prev) === JSON.stringify(data.quota) ? prev : data.quota));
        setMessages((prev) => {
          const next = mergeDirectMessages(incremental ? prev : [], data.messages ?? [], Number(data.peerReadId || 0));
          return next.length === prev.length && next.every((m, i) => m === prev[i]) ? prev : next;
        });
        clearPeerUnread(peerId);
      } catch (err) {
        if (!incremental && alive.current) setErrorText(err?.message || "Chat yuklanmadi");
      } finally {
        if (incremental) polling.current = 0;
        if (!incremental && alive.current) setLoading(false);
      }
    },
    [peerId, onPeer, clearPeerUnread],
  );

  // --- ▶️ Ovozli xabarni tinglash ---
  const player = useAudioPlayer(null);
  const playing = useAudioPlayerStatus(player);
  const [playingId, setPlayingId] = useState(null);
  // Pleer holati har soniyada bir necha marta o'zgaradi — togglePlay o'zgarmas bo'lsin (aks holda tinglash paytida
  // ekrandagi BARCHA xabarlar qayta chizilardi): oxirgi holat ref orqali o'qiladi
  const playRef = useRef({ playingId: null, playing });
  useEffect(() => {
    playRef.current = { playingId, playing };
  });
  const togglePlay = useCallback(
    (m) => {
      const { playingId: nowId, playing: now } = playRef.current;
      if (nowId === m.id) {
        if (now.playing) player.pause();
        else {
          if (now.didJustFinish || (now.duration && now.currentTime >= now.duration - 0.1)) player.seekTo(0);
          player.play();
        }
        return;
      }
      setPlayingId(m.id);
      player.replace(m.localUri ? { uri: m.localUri } : chatVoiceSource(m.id));
      player.play();
    },
    [player],
  );

  // --- 🎤 Ovoz yozish (Pro / Max) ---
  const recorder = useAudioRecorder(VOICE_OPTIONS);
  const rec = useAudioRecorderState(recorder, 150);
  const [mode, setMode] = useState("idle");
  const [drag] = useState(() => new Animated.ValueXY());
  const startedAt = useRef(0);
  const starting = useRef(false);
  const recRun = useRef(0); // yozishga urinish raqami: tayyorlanguncha qo'yib yuborilsa — yozish boshlanmaydi
  const finishRef = useRef(null);
  const [{ pan, setLatest }] = useState(() => makeVoicePan({ drag, setMode }));

  const transmit = async (mine, job) => {
    if (busyRef.current) return false;
    busyRef.current = true;
    const temp = { id: `p${++localSeq}`, from: "me", pending: true, at: Date.now(), local: true, ...mine };
    setPending((list) => [...list, temp]);
    setBusy(true);
    try {
      const data = await job();
      if (alive.current) {
        if (data?.quota) setQuota(data.quota);
        if (data?.message) {
          const msg = temp.localUri && data.message.audio ? { ...data.message, localUri: temp.localUri } : data.message;
          setMessages((prev) => mergeDirectMessages(prev, [msg]));
        }
      }
      return true;
    } catch (err) {
      if (alive.current) {
        if (err?.data?.quota) setQuota(err.data.quota);
        setMessages((prev) => [
          ...prev,
          { id: `e${++localSeq}`, from: "them", text: `⚠️ ${err?.message || "Yuborib bo'lmadi"}`, at: Date.now(), local: true },
        ]);
      }
      return false;
    } finally {
      busyRef.current = false;
      if (alive.current) {
        setPending((list) => list.filter((m) => m.id !== temp.id));
        setBusy(false);
      }
    }
  };

  const stopRec = async () => {
    try {
      await recorder.stop();
    } catch {
      // yozilmayotgan edi yoki yozgich yopilgan
    }
    await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => {});
    try {
      return recorder.uri;
    } catch {
      return null;
    }
  };

  const startRec = async () => {
    if (starting.current) return;
    starting.current = true;
    const run = ++recRun.current;
    try {
      const has = await getRecordingPermissionsAsync();
      if (!has.granted) {
        const perm = await requestRecordingPermissionsAsync();
        if (perm.granted) toast("✅ Endi 🎤 ni bosib turib gapiring");
        else if (!perm.canAskAgain) {
          toast("Mikrofonga ruxsat yo'q — sozlamalardan yoqing");
          Linking.openSettings().catch(() => {});
        }
        setLatest({ mode: "idle" });
        setMode("idle");
        return;
      }
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      // Tayyorlanguncha barmoq qo'yib yuborilgan (qisqa bosish) — yozish boshlanmaydi. Aks holda mikrofon yashirincha
      // yonib qolib, 2 daqiqadan keyin ovoz o'zi yuborilardi
      if (recRun.current !== run) {
        await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => {});
        return;
      }
      if (playing.playing) player.pause();
      recorder.record();
      startedAt.current = Date.now();
      Vibration.vibrate(30);
    } catch {
      toast("Ovoz yozib bo'lmadi — matn yozib yuboring");
      setLatest({ mode: "idle" });
      setMode("idle");
    } finally {
      starting.current = false;
    }
  };

  const finishVoice = async (keep) => {
    const ms = startedAt.current ? Date.now() - startedAt.current : 0;
    startedAt.current = 0;
    recRun.current++;
    setLatest({ mode: "idle" });
    setMode("idle");
    drag.setValue({ x: 0, y: 0 });
    const uri = await stopRec();
    if (!keep) return;
    if (!ms || !uri || ms < VOICE_MIN_MS) {
      toast("Kamida 3 soniya gapiring — mikrofonni bosib turing");
      return;
    }
    await transmit({ text: "", audio: true, durationMs: ms, localUri: uri }, async () => {
      const { url, headers } = chatVoiceUpload(peerId, ms);
      return readUpload(await new File(uri).upload(url, { httpMethod: "POST", uploadType: UploadType.BINARY_CONTENT, headers }));
    });
  };

  useEffect(() => {
    setLatest({ mode, start: startRec, finish: finishVoice });
    finishRef.current = finishVoice;
  });

  // 2 daqiqadan oshsa — avtomatik yuboriladi
  useEffect(() => {
    if (!rec.isRecording || rec.durationMillis < VOICE_MAX_MS) return undefined;
    const timer = setTimeout(() => finishRef.current?.(true), 0);
    return () => clearTimeout(timer);
  }, [rec.isRecording, rec.durationMillis]);

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      sync({ incremental: false });
      const timer = setInterval(() => {
        if (AppState.currentState === "active") sync({ incremental: true });
      }, POLL_MS);
      const sub = AppState.addEventListener("change", (next) => {
        if (next === "active") sync({ incremental: true });
      });
      return () => {
        clearInterval(timer);
        sub.remove();
        refreshList();
        try {
          player.pause();
        } catch {
          // pleer yopilgan
        }
        // faqat yozish ketayotgan yoki boshlanayotgan bo'lsa (bo'sh holatda yozgichga tegilmaydi)
        if (startedAt.current || starting.current) finishRef.current?.(false);
      };
    }, [sync, refreshList, player]),
  );

  const send = () => {
    const value = text.trim();
    if (!value || busy) return;
    setText("");
    transmit({ text: value }, () => sendDirectMessage(peerId, value)).then((ok) => {
      if (!ok && alive.current) setText((cur) => cur || value);
    });
  };

  const askUpgradeForVoice = () => {
    Alert.alert("Ovozli xabar (Pro / Max)", `${VOICE_CHAT_PLAN_ERROR}.`, [
      { text: "Yopish", style: "cancel" },
      { text: "⭐ Obuna olish", onPress: () => router.push("/obuna") },
    ]);
  };

  const renderItem = useCallback(
    ({ item }) => <Bubble item={item} onPlay={togglePlay} playback={playingId === item.id ? playing : null} />,
    [togglePlay, playingId, playing],
  );
  const all = useMemo(() => [...messages, ...pending].reverse(), [messages, pending]);
  const handle = peer?.username ? `@${String(peer.username).replace(/^@+/, "")}` : peerTitle(peer);
  const canSend = peer?.canSend !== false;
  const limitReached = isAgent && quota && quota.remaining <= 0;
  const recording = mode !== "idle";
  const plan = quota ? (PLANS[quota.plan] ?? PLANS.free) : null;
  const waitingAgent = isAgent && messages.length > 0 && messages[messages.length - 1]?.from === "me";

  return (
    <KeyboardAvoidingView style={styles.page} behavior="padding" keyboardVerticalOffset={insets.top + 56}>
      <View style={styles.headShadow} pointerEvents="none" />
      {isAgent ? (
        <View style={[styles.agentBar, limitReached && styles.agentBarWarn]}>
          <Text style={[styles.agentBarInfo, limitReached && styles.agentBarWarnText]} numberOfLines={2}>
            {waitingAgent && !limitReached ? "⏳ Agent javobi tayyorlanmoqda…" : `📌 ${agentInfo || "So'rovlar bo'lsa agentga murojaat qiling"}`}
          </Text>
          {quota && plan ? (
            <View style={[styles.quotaPill, limitReached && styles.quotaPillWarn]}>
              <Text style={[styles.quotaPillText, limitReached && styles.quotaPillWarnText]}>
                {[plan.icon, plan.name].filter(Boolean).join(" ")}: {quota.used}/{quota.limit}
              </Text>
            </View>
          ) : null}
        </View>
      ) : null}

      {loading && !messages.length ? (
        <View style={styles.center}>
          <Spinner />
        </View>
      ) : errorText && !messages.length ? (
        <View style={styles.center}>
          <Text style={styles.emptyText}>{errorText}</Text>
        </View>
      ) : (
        <FlatList
          style={styles.page}
          contentContainerStyle={styles.list}
          data={all}
          inverted
          keyExtractor={(item) => String(item.id)}
          renderItem={renderItem}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <Text style={styles.emptyTitle}>💬 {peerTitle(peer)}</Text>
              <Text style={styles.emptyText}>
                {isAgent
                  ? `${agentInfo || "So'rovlar bo'lsa agentga murojaat qiling"}.\nSavolingizni yozing — agent ilova ichida javob beradi.`
                  : `${handle} bilan shaxsiy chat.\nBirinchi xabaringizni yozing — suhbat shu yerda saqlanadi.`}
              </Text>
            </View>
          }
        />
      )}

      {!canSend ? (
        <View style={[styles.closedBar, { paddingBottom: Math.max(insets.bottom, space.md) }]}>
          <Text style={styles.closedText}>Bu foydalanuvchiga xabar yuborib bo‘lmaydi</Text>
        </View>
      ) : limitReached ? (
        <View style={[styles.limitBox, { paddingBottom: Math.max(insets.bottom, space.md) }]}>
          <Text style={styles.limitText}>{agentLimitText(quota.plan)}</Text>
          {quota.plan !== "max" ? (
            <Button title="⭐ Obunani oshirish" onPress={() => router.push("/obuna")} />
          ) : null}
        </View>
      ) : (
        <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, space.sm) }]}>
          {recording ? (
            <View style={styles.recBox}>
              {mode === "locked" ? (
                <Pressable role="button" aria-label="Bekor qilish" onPress={() => finishVoice(false)} hitSlop={10}>
                  <Text style={styles.recTrash}>🗑</Text>
                </Pressable>
              ) : null}
              <View style={styles.recDot} />
              <Text style={styles.recTime}>{clock(rec.durationMillis)}</Text>
              <Text style={[styles.recHint, mode === "cancel" && styles.recHintCancel]} numberOfLines={1}>
                {mode === "cancel" ? "Qo'yib yuboring — bekor bo'ladi" : mode === "locked" ? "Gapiring… tugatgach yuboring" : "◀ Bekor qilish uchun suring"}
              </Text>
            </View>
          ) : (
            <TextInput
              style={styles.input}
              value={text}
              onChangeText={setText}
              placeholder={isAgent ? "Agentga xabar yozing…" : "Xabar yozing…"}
              placeholderTextColor={colors.hint}
              multiline
              maxLength={2000}
            />
          )}

          {mode === "locked" ? (
            <Pressable role="button" aria-label="Ovozni yuborish" onPress={() => finishVoice(true)} style={({ pressed }) => [styles.roundBtn, pressed && styles.pressed]}>
              <SendIcon />
            </Pressable>
          ) : text.trim() && !recording ? (
            <Pressable role="button" aria-label="Yuborish" onPress={send} disabled={busy} style={({ pressed }) => [styles.roundBtn, busy && styles.off, pressed && styles.pressed]}>
              <SendIcon />
            </Pressable>
          ) : canVoice ? (
            <View>
              {mode === "hold" || mode === "cancel" ? (
                <View style={styles.lockHint} pointerEvents="none">
                  <Text style={styles.lockText}>🔒</Text>
                  <Text style={styles.lockArrow}>▲</Text>
                </View>
              ) : null}
              <Animated.View
                {...(busy ? {} : pan.panHandlers)}
                style={[styles.roundBtn, recording && styles.micActive, busy && styles.off, { transform: drag.getTranslateTransform() }]}
                accessibilityRole="button"
                accessibilityLabel="Ovozli xabar: bosib turing"
              >
                <MicIcon />
              </Animated.View>
            </View>
          ) : (
            <Pressable
              role="button"
              aria-label="Ovozli xabar (Pro va Max uchun)"
              onPress={askUpgradeForVoice}
              style={({ pressed }) => [styles.roundBtn, styles.micLockedBtn, pressed && styles.pressed]}
            >
              <MicIcon />
              <View style={styles.micLockTag}>
                <Text style={styles.micLockTagText}>🔒</Text>
              </View>
            </Pressable>
          )}
        </View>
      )}
    </KeyboardAvoidingView>
  );
}

const Bubble = memo(function Bubble({ item, onPlay, playback }) {
  const mine = item.from === "me";
  const tick = mine ? (item.read ? " ✓✓" : " ✓") : "";
  return (
    <View style={[styles.bubble, mine ? styles.me : styles.them]}>
      {item.audio ? <VoiceBubble item={item} mine={mine} onPlay={onPlay} playback={playback} /> : null}
      {item.text ? (
        <Text style={[styles.text, mine && styles.meText]} selectable>
          {item.text}
        </Text>
      ) : null}
      <Text style={[styles.time, mine && styles.meSoft]}>{item.pending ? "🕓" : `${formatChatTime(item.at)}${tick}`}</Text>
    </View>
  );
});

const styles = themed(() =>
  StyleSheet.create({
    page: { flex: 1, backgroundColor: colors.bg },
    headShadow: {
      height: 1,
      backgroundColor: colors.line,
      zIndex: 2,
      elevation: 6,
      shadowColor: colors.shadow,
      shadowOpacity: 0.18,
      shadowRadius: 6,
      shadowOffset: { width: 0, height: 3 },
    },
    agentBar: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: space.sm,
      paddingHorizontal: space.md,
      paddingVertical: space.sm,
      backgroundColor: colors.barBg,
      borderBottomWidth: 1,
      borderBottomColor: colors.barBorder,
    },
    agentBarWarn: {
      backgroundColor: colors.warnBg,
      borderBottomColor: colors.warnBorder,
    },
    agentBarInfo: { flex: 1, fontSize: 12.5, fontWeight: "600", color: colors.barText },
    agentBarWarnText: { color: colors.warnText },
    quotaPill: {
      backgroundColor: colors.card,
      borderWidth: 1,
      borderColor: colors.barBorder,
      borderRadius: 10,
      paddingHorizontal: 8,
      paddingVertical: 3,
    },
    quotaPillWarn: { borderColor: colors.warnBorder },
    quotaPillText: { fontSize: 12, fontWeight: "700", color: colors.accent },
    quotaPillWarnText: { color: colors.warnText },
    center: { flex: 1, alignItems: "center", justifyContent: "center", padding: space.xl },
    list: { padding: space.md, gap: space.sm, flexGrow: 1 },
    emptyBox: {
      backgroundColor: colors.card,
      borderRadius: radius + 2,
      padding: space.lg,
      gap: 6,
      marginVertical: space.md,
      borderWidth: 1,
      borderColor: colors.line,
      alignItems: "center",
    },
    emptyTitle: { fontSize: 16, fontWeight: "700", color: colors.text },
    emptyText: { fontSize: 14, lineHeight: 20, color: colors.hint, textAlign: "center" },
    bubble: {
      maxWidth: "84%",
      borderRadius: radius + 4,
      paddingTop: space.sm,
      paddingBottom: 6,
      paddingHorizontal: space.md,
      gap: 4,
    },
    them: { alignSelf: "flex-start", backgroundColor: colors.card, borderBottomLeftRadius: 4 },
    me: { alignSelf: "flex-end", backgroundColor: colors.accent, borderBottomRightRadius: 4 },
    text: { fontSize: 15, lineHeight: 21, color: colors.text },
    meText: { color: colors.accentText },
    meSoft: { color: "rgba(255,255,255,0.8)" },
    time: { fontSize: 11, color: colors.hint, alignSelf: "flex-end" },
    bar: {
      flexDirection: "row",
      alignItems: "flex-end",
      gap: space.sm,
      paddingHorizontal: space.md,
      paddingTop: space.sm,
      backgroundColor: colors.card,
      borderTopWidth: 1,
      borderTopColor: colors.line,
    },
    input: {
      flex: 1,
      minHeight: 48,
      maxHeight: 140,
      borderRadius: 24,
      paddingHorizontal: space.lg,
      paddingTop: 13,
      paddingBottom: 13,
      textAlignVertical: "center",
      fontSize: 15,
      color: colors.text,
      backgroundColor: colors.bg,
    },
    roundBtn: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.accent, alignItems: "center", justifyContent: "center" },
    micActive: { backgroundColor: colors.error },
    micLockedBtn: { opacity: 0.65 },
    micLockTag: {
      position: "absolute",
      right: -2,
      bottom: -2,
      width: 20,
      height: 20,
      borderRadius: 10,
      backgroundColor: colors.card,
      borderWidth: 1,
      borderColor: colors.line,
      alignItems: "center",
      justifyContent: "center",
    },
    micLockTagText: { fontSize: 10 },
    off: { opacity: 0.4 },
    pressed: { opacity: 0.7 },
    recBox: { flex: 1, minHeight: 48, flexDirection: "row", alignItems: "center", gap: space.sm, paddingHorizontal: space.md, borderRadius: 24, backgroundColor: colors.bg },
    recTrash: { fontSize: 20 },
    recDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.error },
    recTime: { fontSize: 15, fontWeight: "700", color: colors.text, minWidth: 40 },
    recHint: { flex: 1, fontSize: 13, color: colors.hint },
    recHintCancel: { color: colors.error, fontWeight: "700" },
    lockHint: { position: "absolute", bottom: 58, alignSelf: "center", alignItems: "center", backgroundColor: colors.card, borderRadius: 16, paddingVertical: 6, paddingHorizontal: 8, elevation: 4 },
    lockText: { fontSize: 16 },
    lockArrow: { fontSize: 10, color: colors.hint },
    closedBar: {
      backgroundColor: colors.card,
      borderTopWidth: 1,
      borderTopColor: colors.line,
      paddingHorizontal: space.lg,
      paddingTop: space.md,
      alignItems: "center",
    },
    closedText: { fontSize: 14, color: colors.hint },
    limitBox: {
      backgroundColor: colors.warnBg,
      borderTopWidth: 1,
      borderTopColor: colors.warnBorder,
      paddingHorizontal: space.lg,
      paddingTop: space.md,
      gap: space.sm,
    },
    limitText: { fontSize: 13.5, lineHeight: 19, color: colors.warnText, textAlign: "center", fontWeight: "600" },
  }),
);
