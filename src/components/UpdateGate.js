// Ilova yangilanishi (appUpdate.js):
//   • 24 soatlik o'tish davri (grace): server (builtAt + 24h) va lokal birinchi ko'rilgan vaqt (+ 24h) bo'yicha hisoblanadi.
//     Ekran bo'ylab to'la bildirishnoma chiqadi, haydovchi «Keyinroq» bosib ilovadan foydalanishda davom eta oladi (tepada
//     ixcham hisoblagich qoladi).
//   • 24 soat o'tgach yoki server 426 «update» qaytarganda: yopib bo'lmaydigan majburiy yangilash oynasi chiqadi.
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, AppState, Linking, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import Constants from "expo-constants";
import { Directory, File, Paths } from "expo-file-system";
import { getContentUriAsync } from "expo-file-system/legacy";
import * as IntentLauncher from "expo-intent-launcher";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { API_URL, getAppRelease } from "../api.js";
import {
  configureAppUpdate,
  formatCountdown,
  hydrateAppUpdate,
  isOutdated,
  resolveUpdateState,
  setLatest,
  shortCountdown,
  sizeText,
  useAppUpdate,
} from "../appUpdate.js";
import { readCache, writeCache } from "../cache.js";
import { colors, radius, space, themed } from "../theme.js";
import { Button } from "../ui.js";

const OWN = Platform.OS === "android" ? Number(Constants.expoConfig?.android?.versionCode) || null : null;
const APK_TYPE = "application/vnd.android.package-archive";
const GRANT_READ = 1; // Intent.FLAG_GRANT_READ_URI_PERMISSION — o'rnatuvchi faylni o'qiy olsin
const UPDATE_CACHE_KEY = "app_update";
// Sarlavha qatorining balandligi (holat panelisiz): navigatsiya kutubxonasining standarti — Android 64, iOS 44
const HEADER_HEIGHT = Platform.OS === "ios" ? 44 : 64;

configureAppUpdate({ own: OWN, save: (value) => writeCache(UPDATE_CACHE_KEY, value) });
if (OWN) hydrateAppUpdate(readCache(UPDATE_CACHE_KEY));

// onProgress(0..1) — yuklab olish jarayoni (chiziq uchun). Server Content-Length bermasa — /pub/app dagi hajm bo'yicha
async function install(latest, onProgress) {
  const dir = new Directory(Paths.cache, "apk");
  dir.create({ idempotent: true, intermediates: true });
  const file = new File(dir, `yuk-ekspert-${latest.version}.apk`);
  // Oldin to'liq yuklangan (o'rnatish oynasi yopib yuborilgan) — qayta yuklamaymiz
  if (file.exists && latest.size && file.size === latest.size) {
    onProgress(1, latest.size);
    await openInstaller(file.uri);
    return;
  }
  const downloaded = await File.downloadFileAsync(`${API_URL}${latest.url}`, file, {
    idempotent: true,
    onProgress: ({ bytesWritten, totalBytes }) => {
      const total = totalBytes > 0 ? totalBytes : latest.size;
      if (total > 0) onProgress(Math.min(bytesWritten / total, 1), bytesWritten);
    },
  });
  onProgress(1, latest.size);
  await openInstaller(downloaded.uri);
}

async function openInstaller(fileUri) {
  const uri = await getContentUriAsync(fileUri);
  await IntentLauncher.startActivityAsync("android.intent.action.VIEW", { data: uri, type: APK_TYPE, flags: GRANT_READ });
}

function UpdateActions({ latest, busy, progress, failed, onUpdate, onBrowser }) {
  return (
    <>
      {busy ? (
        <View style={styles.progress}>
          <View style={styles.track}>
            <View style={[styles.fill, { width: `${Math.round(progress.part * 100)}%` }]} />
          </View>
          <View style={styles.progressRow}>
            {progress.part < 1 ? <ActivityIndicator size="small" color={colors.accent} /> : null}
            <Text style={styles.progressText}>
              {progress.part < 1
                ? `Yuklanmoqda… ${Math.round(progress.part * 100)}%${latest.size ? ` · ${(progress.bytes / 1048576).toFixed(1)} MB / ${sizeText(latest.size)}` : ""}`
                : "Yuklandi — o'rnatish oynasi ochilyapti…"}
            </Text>
          </View>
        </View>
      ) : (
        <Button title="⬇️ Yangilash" onPress={onUpdate} />
      )}
      {failed ? (
        <>
          <Text style={styles.error}>Ilova ichida yuklab bo'lmadi. Brauzer orqali yuklab, faylni oching.</Text>
          <Button title="🌐 Brauzerda yuklab olish" kind="secondary" onPress={onBrowser} />
        </>
      ) : null}
    </>
  );
}

export function UpdateGate() {
  const insets = useSafeAreaInsets();
  const { latest, seen, stale, hintSeq } = useAppUpdate();
  const [now, setNow] = useState(() => Date.now());
  const [dismissedCode, setDismissedCode] = useState(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [progress, setProgress] = useState({ part: 0, bytes: 0 }); // yuklab olish: 0..1 va necha bayt

  const check = useCallback(() => {
    if (!OWN) return;
    getAppRelease()
      .then((data) => {
        const fetchedAt = Date.now();
        setNow(fetchedAt);
        setLatest(data?.android ? { ...data.android, fetchedAt } : null);
      })
      .catch(() => {}); // internet yo'q — lokal keshdagi taymer bilan davom etadi
  }, []);

  useEffect(() => {
    check();
    const sub = AppState.addEventListener("change", (next) => {
      if (next !== "active") return;
      setNow(Date.now());
      check();
    });
    return () => sub.remove();
  }, [check]);
  // Server 426 «update» yoki X-App-Update yubordi — /pub/app dan to'liq ma'lumotni olamiz
  useEffect(() => {
    if (stale || hintSeq) check();
  }, [stale, hintSeq, check]);

  const outdated = isOutdated(OWN, latest);
  const targetCode = outdated ? Number(latest.versionCode) : null;
  const dismissed = Boolean(targetCode && dismissedCode === targetCode);

  useEffect(() => {
    if (!outdated) return undefined;
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, [outdated]);

  // Ilova yangi — oldin yuklab olingan o'rnatish fayllari (har biri ~30 MB) telefon xotirasidan o'chiriladi
  const upToDate = Boolean(OWN && latest) && !outdated;
  useEffect(() => {
    if (!upToDate) return;
    try {
      const dir = new Directory(Paths.cache, "apk");
      if (dir.exists) dir.delete();
    } catch {
      // o'chirilmadi — Android keshni o'zi tozalaydi
    }
  }, [upToDate]);

  const state = resolveUpdateState({ own: OWN, latest, seen, stale, now });
  if (state.mode === "none") return null;

  const update = async () => {
    setBusy(true);
    setFailed(false);
    setProgress({ part: 0, bytes: 0 });
    let last = 0;
    try {
      await install(latest, (part, bytes) => {
        // har 1% da yangilanadi — chiziq silliq, ortiqcha chizish yo'q
        if (part - last >= 0.01 || part === 1) {
          last = part;
          setProgress({ part, bytes });
        }
      });
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };
  const browser = () => Linking.openURL(`${API_URL}${latest.url}`).catch(() => {});

  // 1. 24 soatlik o'tish davri (grace): to'liq kenglikdagi viewport bildirishnomasi + ixcham tepa tugma
  if (state.mode === "grace") {
    if (dismissed) {
      return (
        // Sarlavha qatori balandligidagi quti (holat paneli ostida): tugma uning ichida vertikal o'rtada turadi —
        // chapdagi menyu tugmasi va «Yuk Ekspert» yozuvi bilan bir chiziqda (Azimjon, 2026-12-09)
        <View pointerEvents="box-none" style={[styles.pillRow, { top: insets.top, height: HEADER_HEIGHT }]}>
          <Pressable
            onPress={() => setDismissedCode(null)}
            hitSlop={8}
            style={({ pressed }) => [styles.pill, pressed && styles.pillPressed]}
            accessibilityRole="button"
            accessibilityLabel={`Yangi versiya ${latest.version}, qolgan vaqt ${formatCountdown(state.remainingMs)}`}
          >
            <Text style={styles.pillText}>
              {busy ? `⬇️ ${Math.round(progress.part * 100)}%` : `📲 ${shortCountdown(state.remainingMs)}`}
            </Text>
          </Pressable>
        </View>
      );
    }
    return (
      <Modal transparent animationType="fade" visible onRequestClose={() => !busy && setDismissedCode(targetCode)}>
        <Pressable style={styles.backdrop} onPress={() => !busy && setDismissedCode(targetCode)}>
          <Pressable style={[styles.banner, { paddingTop: Math.max(insets.top, space.sm) + space.md }]} onPress={() => {}}>
            <ScrollView bounces={false} contentContainerStyle={styles.bannerBody}>
              <View style={styles.bannerTopRow}>
                <Text style={styles.graceBadge}>⏳ {formatCountdown(state.remainingMs)} qoldi</Text>
                <Text style={styles.versionBadge}>
                  v{latest.version}
                  {latest.size ? ` · ${sizeText(latest.size)}` : ""}
                </Text>
              </View>
              <Text style={styles.bannerTitle}>📲 Ilovaning yangi versiyasi chiqdi</Text>
              <Text style={styles.bannerText}>
                Tog'li va aloqa past hududlar uchun 24 soat vaqt berilgan — ilovadan bemalol foydalanishingiz mumkin. 24
                soatdan keyin yangilash majburiy bo'ladi.
              </Text>
              <UpdateActions latest={latest} busy={busy} progress={progress} failed={failed} onUpdate={update} onBrowser={browser} />
              {!busy ? (
                <Button title="Keyinroq davom etish" kind="secondary" onPress={() => setDismissedCode(targetCode)} />
              ) : null}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    );
  }

  // 2. 24 soat tugagan yoki server 426 «update» qaytargan — majburiy bloklovchi oyna
  return (
    <Modal transparent={false} animationType="fade" visible onRequestClose={() => {}}>
      <View style={styles.page}>
        <View style={styles.box}>
          <Text style={styles.icon}>📲</Text>
          <Text style={styles.title}>Yangi versiya shart</Text>
          <Text style={styles.text}>
            24 soatlik o'tish muddati tugadi — davom etish uchun ilovani yangilang. Yangi versiya eskisining ustidan
            o'rnatiladi, hisobingiz va sozlamalaringiz saqlanadi.
          </Text>
          <Text style={styles.version}>
            Versiya {latest.version}
            {latest.size ? ` · ${sizeText(latest.size)}` : ""}
          </Text>
          <UpdateActions latest={latest} busy={busy} progress={progress} failed={failed} onUpdate={update} onBrowser={browser} />
          <Text style={styles.hint}>Telefon «noma'lum manbadan o'rnatish» ga ruxsat so'rasa — ruxsat bering, keyin «O'rnatish» ni bosing.</Text>
        </View>
      </View>
    </Modal>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    page: { flex: 1, backgroundColor: colors.bg, justifyContent: "center", padding: space.lg },
    box: { backgroundColor: colors.card, borderRadius: radius + 4, padding: space.xl, gap: space.md, alignItems: "stretch" },
    backdrop: { flex: 1, backgroundColor: colors.backdrop, justifyContent: "flex-start" },
    banner: {
      width: "100%",
      maxHeight: "88%",
      backgroundColor: colors.card,
      borderBottomLeftRadius: radius + 8,
      borderBottomRightRadius: radius + 8,
      paddingHorizontal: space.lg,
      paddingBottom: space.lg,
      borderBottomWidth: 2,
      borderBottomColor: colors.accent,
      shadowColor: colors.shadow,
      shadowOpacity: 0.2,
      shadowRadius: 12,
      elevation: 8,
    },
    bannerBody: { gap: space.sm },
    bannerTopRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space.sm, flexWrap: "wrap" },
    graceBadge: {
      backgroundColor: colors.warnBg,
      color: colors.warnText,
      borderColor: colors.warnBorder,
      borderWidth: 1,
      borderRadius: 999,
      paddingHorizontal: 10,
      paddingVertical: 4,
      fontSize: 13,
      fontWeight: "700",
      overflow: "hidden",
    },
    versionBadge: { fontSize: 13, fontWeight: "600", color: colors.hint },
    bannerTitle: { fontSize: 18, fontWeight: "700", color: colors.text, marginTop: 2 },
    bannerText: { fontSize: 14, lineHeight: 20, color: colors.text },
    pillRow: { position: "absolute", right: 12, zIndex: 100, justifyContent: "center" },
    pill: {
      backgroundColor: colors.warnBg,
      borderColor: colors.warnBorder,
      borderWidth: 1,
      borderRadius: 999,
      paddingHorizontal: 14,
      paddingVertical: 8,
      elevation: 4,
      shadowColor: colors.shadow,
      shadowOpacity: 0.16,
      shadowRadius: 4,
    },
    pillPressed: { opacity: 0.75 },
    pillText: { fontSize: 15, fontWeight: "700", color: colors.warnText },
    icon: { fontSize: 44, textAlign: "center" },
    title: { fontSize: 20, fontWeight: "700", color: colors.text, textAlign: "center" },
    text: { fontSize: 15, lineHeight: 21, color: colors.text, textAlign: "center" },
    version: { fontSize: 14, color: colors.hint, textAlign: "center", fontWeight: "600" },
    progress: { gap: space.sm, paddingVertical: space.sm },
    track: { height: 10, borderRadius: 5, backgroundColor: colors.soft, overflow: "hidden" },
    fill: { height: "100%", borderRadius: 5, backgroundColor: colors.accent },
    progressRow: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: space.sm },
    progressText: { fontSize: 14, color: colors.text, fontWeight: "600", textAlign: "center" },
    error: { fontSize: 14, color: colors.error, textAlign: "center" },
    hint: { fontSize: 13, lineHeight: 18, color: colors.hint, textAlign: "center" },
  }),
);
