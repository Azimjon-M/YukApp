// Qurilma nazoratining telefon tomoni: deviceGuard.js (sof mantiq) ga haqiqiy tarmoq, xotira va qurilma ma'lumotini ulaydi.
//   • kalitlar — keys/guard.json → app.config.js → Constants.expoConfig.extra.guard. Fayl yo'q bo'lsa nazorat O'CHIQ
//     (ilova odatdagidek ishlaydi) — masalan, kalitsiz kompyuterda yig'ilganda.
//   • ilova ochilganda to'liq aloqa, ochiq turganda har nextSyncSec (server beradi, odatda 5 daqiqa) da yengil aloqa,
//     fonga o'tganda bitta «stopped». Ilova yopiq paytda fon ishi yo'q — ban ilova keyingi ochilganda yetib boradi.
//   • ilova yiqilsa (JS xatosi) — sababi faylga yoziladi va keyingi ochilishda serverga ketadi (dashboard → «Xatolar»).
// Hamma narsa try/catch ichida: nazoratdagi xato ilovaning o'zini hech qachon to'xtatmasligi kerak.
import { useSyncExternalStore } from "react";
import { AppState, Dimensions, PixelRatio, Platform } from "react-native";
import * as Application from "expo-application";
import Constants from "expo-constants";
import { File, Paths } from "expo-file-system";
import { crashEntry, createGuard, pushCrash } from "./deviceGuard.js";
import { makeVerifier, sha256Hex } from "./guardCrypto.js";

const cfg = Constants.expoConfig?.extra?.guard ?? null;
const ENABLED = Platform.OS === "android" && Boolean(cfg?.appId && cfg?.appKey && cfg?.publicKey && cfg?.baseUrl);
const STATE_FILE = "yuk-guard.json";
const CRASH_FILE = "yuk-guard-crashes.json";
const TIMEOUT_MS = 8000;

const fileOf = (name) => new File(Paths.document, name);
function readJson(name) {
  try {
    const file = fileOf(name);
    return file.exists ? JSON.parse(file.textSync()) : null;
  } catch {
    return null;
  }
}
function writeJson(name, value) {
  try {
    const file = fileOf(name);
    if (value == null) {
      if (file.exists) file.delete();
    } else {
      file.write(JSON.stringify(value)); // sinxron — ilova yiqilayotganda ham ulgursin
    }
  } catch {
    // yozilmadi
  }
}

const random = (n) => Array.from({ length: n }, () => "abcdefghijklmnopqrstuvwxyz0123456789"[Math.floor(Math.random() * 36)]).join("");
const uuid = () => `${random(8)}-${random(4)}-${random(4)}-${random(4)}-${random(12)}`;

async function post(path, body) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`${cfg.baseUrl}${path}`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-app-key": cfg.appKey },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const json = await res.json().catch(() => null);
    return { status: res.status, json };
  } finally {
    clearTimeout(timer);
  }
}

const appInfo = () => ({ version: Constants.expoConfig?.version ?? null, versionCode: Number(Constants.expoConfig?.android?.versionCode) || null });
let installTimes = {}; // asinxron olinadi — tayyor bo'lsa to'liq aloqaga qo'shiladi
function fullInfo() {
  const c = Platform.constants ?? {};
  const screen = Dimensions.get("screen");
  const ratio = PixelRatio.get();
  const px = [Math.round(screen.width * ratio), Math.round(screen.height * ratio)].sort((a, b) => a - b);
  let locale = null;
  let timezone = null;
  try {
    ({ locale, timeZone: timezone } = Intl.DateTimeFormat().resolvedOptions());
  } catch {
    // Intl yo'q — usiz
  }
  return {
    app: { ...appInfo(), ...installTimes },
    device: {
      manufacturer: c.Manufacturer ?? null, brand: c.Brand ?? null, model: c.Model ?? null, androidVersion: c.Release ?? null,
      sdk: Number(c.Version) || null, locale, timezone, screen: `${px[0]}x${px[1]}`, densityDpi: Math.round(ratio * 160),
      emulator: /generic|emulator|sdk_gphone/i.test(String(c.Fingerprint ?? "")),
    },
  };
}

let guard = null;
let phase = "open"; // serverga aytiladigan holat: running (ilova ko'z oldida) | stopped
let activeSince = 0;
let timer = null;
const listeners = new Set();
const emit = () => listeners.forEach((fn) => fn());

// Kripto kutubxona (sof JS, BigInt ishlatadi) shu yerda yuklanadi: biror telefonda yuklanmasa — ilova yiqilmasin
function loadCrypto() {
  try {
    return { p256: require("@noble/curves/p256").p256, sha256: require("@noble/hashes/sha2").sha256 };
  } catch {
    return null;
  }
}

function start() {
  if (!ENABLED || guard) return;
  const lib = loadCrypto();
  let androidId = null;
  try {
    androidId = Application.getAndroidId();
  } catch {
    // olinmadi — tasodifiy ID (xotirada saqlanadi)
  }
  const usable = androidId && androidId !== "9774d56d682e549c";
  let deviceId = null;
  try {
    if (usable && lib) deviceId = sha256Hex(`${cfg.appId}:${androidId}`, lib).slice(0, 32);
  } catch {
    // hisoblanmadi — tasodifiy ID
  }
  guard = createGuard({
    config: cfg,
    saved: readJson(STATE_FILE),
    save: (state) => writeJson(STATE_FILE, state),
    request: (body) => post("/api/v1/sync", body),
    verify: makeVerifier(cfg.publicKey, lib),
    now: () => Date.now(),
    nonce: () => random(20),
    uuid,
    deviceId: (state) => deviceId ?? state.fallbackId,
    brief: () => ({ app: appInfo() }),
    full: fullInfo,
    onChange: emit,
  });
  guard.persist();
  Promise.all([Application.getInstallationTimeAsync(), Application.getLastUpdateTimeAsync()])
    .then(([first, last]) => {
      installTimes = { firstInstallTime: first?.getTime?.() || undefined, lastUpdateTime: last?.getTime?.() || undefined };
    })
    .catch(() => {});
  installCrashHandler();
  AppState.addEventListener("change", (next) => (next === "active" ? foreground() : background()));
  if (AppState.currentState !== "background") foreground(true);
}

function flushActive() {
  if (!activeSince) return;
  const now = Date.now();
  guard.count({ activeSec: Math.round((now - activeSince) / 1000) });
  activeSince = now;
}
function schedule() {
  clearTimeout(timer);
  timer = setTimeout(() => {
    if (phase !== "running") return;
    flushActive();
    guard.sync({ state: "running" }).catch(() => {}).finally(schedule);
  }, guard.intervalMs());
}
function foreground(first = false) {
  if (phase === "running" && !first) return;
  phase = "running";
  activeSince = Date.now();
  guard.count({ sessions: 1 });
  guard
    .sync({ state: "running", wantFull: first })
    .catch(() => {})
    .finally(() => {
      if (first) sendCrashes();
      schedule();
    });
}
function background() {
  if (phase !== "running") return;
  flushActive();
  activeSince = 0;
  phase = "stopped";
  clearTimeout(timer);
  guard.persist();
  guard.sync({ state: "stopped" }).catch(() => {}); // bir urinish; bo'lmasa keyingi ochilishda
}

// --- xato hisobotlari ---
function remember(error) {
  try {
    writeJson(CRASH_FILE, pushCrash(readJson(CRASH_FILE), crashEntry(error, { now: Date.now(), state: phase })));
  } catch {
    // yozilmadi
  }
}
function installCrashHandler() {
  try {
    const utils = globalThis.ErrorUtils;
    if (!utils?.setGlobalHandler) return;
    const previous = utils.getGlobalHandler?.();
    utils.setGlobalHandler((error, isFatal) => {
      if (isFatal) remember(error);
      previous?.(error, isFatal);
    });
  } catch {
    // o'rnatilmadi — hisobotsiz
  }
}
async function sendCrashes() {
  try {
    const list = (readJson(CRASH_FILE) ?? []).filter((c) => Date.now() - c.time < 14 * 86_400_000);
    if (!list.length) return writeJson(CRASH_FILE, null);
    const c = Platform.constants ?? {};
    const answer = await post("/api/v1/crash", {
      deviceId: guard.deviceId(), app: appInfo(),
      device: { manufacturer: c.Manufacturer ?? null, model: c.Model ?? null, androidVersion: c.Release ?? null },
      crashes: list,
    });
    if (answer.status === 200) writeJson(CRASH_FILE, null);
  } catch {
    // ketmadi — keyingi ochilishda
  }
}
/** Ushlangan, lekin jiddiy xatoni dashboardga yuborish (keyingi ochilishda ketadi). */
export function reportError(error) {
  if (ENABLED) remember(error);
}

// --- ilova uchun ---
const subscribe = (fn) => (listeners.add(fn), () => listeners.delete(fn));
const banInfo = { banned: false, reason: null, deviceId: null };
let banView = banInfo;
function view() {
  if (!guard) return banInfo;
  const banned = guard.isBanned();
  const reason = guard.reason();
  if (banView.banned !== banned || banView.reason !== reason) banView = { banned, reason, deviceId: guard.deviceId() };
  return banView;
}
/** Ban holati (ekran uchun): { banned, reason, deviceId }. Nazorat o'chiq bo'lsa doim banned: false. */
export function useGuardBan() {
  return useSyncExternalStore(subscribe, view, view);
}
/** «Qayta tekshirish»: hozir serverdan so'rash → "ok" | "fail" | "skip". */
export const recheckGuard = () => (guard ? guard.sync({ state: "running", manual: true }).catch(() => "fail") : Promise.resolve("skip"));
/** Masofadan sozlash (dashboard → «Masofadan sozlash»): remoteConfig().string("kalit", "standart") — bool / number ham bor. */
export const remoteConfig = () => (guard ? guard.config() : { bool: (_k, d) => d, number: (_k, d) => d, string: (_k, d) => d });

try {
  start();
} catch {
  // nazorat ishga tushmadi — ilova usiz ishlaydi
}
