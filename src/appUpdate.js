// Ilova yangilanishi (appUpdate.js + UpdateGate.js): yangi versiya chiqqach 24 soatlik o'tish davri (tog'li/aloqa past
// hududdagi haydovchilar uchun). 24 soat ichida ekran tepasida to'laqonli bildirishnoma ko'rsatilib ilova ishlayveradi
// (server deadlineAt va lokal birinchi ko'rilgan vaqt hisoblanadi); 24 soatdan keyin yoki server 426 bersa — majburiy.
// Bu faylda react-native yo'q (testlar Node'da).
import { useSyncExternalStore } from "react";

export const UPDATE_GRACE_MS = 24 * 60 * 60 * 1000;

// own — o'rnatilgan versionCode, latest — /pub/app javobidagi android ({ version, versionCode, size, url, deadlineAt, ... })
export const isOutdated = (own, latest) => Boolean(own && latest && Number(latest.versionCode) > Number(own));

// X-App-Update sarlavhasi: "20;2.0.0;1800086400000;79200000"
export function parseUpdateHeader(header) {
  if (!header || typeof header !== "string") return null;
  const [codeRaw, versionRaw, deadlineRaw, remainingRaw] = header.split(";");
  const versionCode = Number(codeRaw);
  if (!Number.isFinite(versionCode) || versionCode <= 0) return null;
  const deadlineAt = Number(deadlineRaw);
  const remainingMs = Number(remainingRaw);
  return {
    versionCode,
    version: versionRaw || String(versionCode),
    deadlineAt: Number.isFinite(deadlineAt) && deadlineAt > 0 ? deadlineAt : null,
    remainingMs: Number.isFinite(remainingMs) && remainingMs >= 0 ? remainingMs : null,
  };
}

// Server va lokal birinchi ko'rilgan vaqtga ko'ra yangilash holati: "none" | "grace" | "mandatory"
export function resolveUpdateState({ own, latest, seen = null, stale = 0, now = Date.now() }) {
  if (!isOutdated(own, latest)) {
    return { mode: "none", outdated: false, mandatory: false, remainingMs: 0, deadlineAt: null };
  }
  if (stale > 0 || latest.mandatory === true) {
    return { mode: "mandatory", outdated: true, mandatory: true, remainingMs: 0, deadlineAt: Number(latest.deadlineAt) || now };
  }

  const targetCode = Number(latest.versionCode);
  const deadlines = [];

  // 1. Server muddati (qurilma soati farq qilsa ham, fetch vaqtidagi remainingMs lokal vaqtga bog'lanadi)
  if (Number.isFinite(Number(latest.remainingMs)) && Number.isFinite(Number(latest.fetchedAt))) {
    deadlines.push(Number(latest.fetchedAt) + Math.max(0, Number(latest.remainingMs)));
  } else if (Number.isFinite(Number(latest.deadlineAt)) && Number(latest.deadlineAt) > 0) {
    deadlines.push(Number(latest.deadlineAt));
  }

  // 2. Lokal hisob: foydalanuvchi yangi versiyani birinchi marta ko'rgan vaqtdan + 24 soat (oflayn uchun)
  if (seen && Number(seen.versionCode) === targetCode && Number.isFinite(Number(seen.firstSeenAt))) {
    deadlines.push(Number(seen.firstSeenAt) + UPDATE_GRACE_MS);
  }

  const deadlineAt = deadlines.length ? Math.min(...deadlines) : now + UPDATE_GRACE_MS;
  const remainingMs = Math.max(0, deadlineAt - now);
  const mandatory = remainingMs === 0;
  return {
    mode: mandatory ? "mandatory" : "grace",
    outdated: true,
    mandatory,
    remainingMs,
    deadlineAt,
  };
}

export function formatCountdown(remainingMs) {
  const ms = Math.max(0, Number(remainingMs) || 0);
  if (ms === 0) return "vaqt tugadi";
  const totalMin = Math.ceil(ms / 60_000);
  if (totalMin < 1) return "1 daqiqadan kam";
  const hours = Math.floor(totalMin / 60);
  const mins = totalMin % 60;
  if (hours >= 1) return mins > 0 ? `${hours} soat ${mins} daq` : `${hours} soat`;
  return `${mins} daqiqa`;
}

export function shortCountdown(remainingMs) {
  const ms = Math.max(0, Number(remainingMs) || 0);
  if (ms === 0) return "0d";
  const totalMin = Math.ceil(ms / 60_000);
  const hours = Math.floor(totalMin / 60);
  const mins = totalMin % 60;
  if (hours >= 1) return mins > 0 ? `${hours}s ${mins}d` : `${hours}s`;
  return `${mins}d`;
}

let current = null; // eng so'nggi versiya (server aytgan yoki kesh) yoki null
let seen = null; // { versionCode, firstSeenAt } — lokal birinchi ko'rilgan vaqt
let stale = 0; // server 426 qaytargan marta — majburiy rejim
let hintSeq = 0; // X-App-Update sarlavhasi keldi — /pub/app ni qayta so'rash uchun
let ownVersion = null;
let persist = () => {};
const listeners = new Set();
const emit = () => listeners.forEach((listener) => listener());

export function configureAppUpdate({ own, save } = {}) {
  if (own !== undefined) ownVersion = own;
  if (typeof save === "function") persist = save;
}

export function hydrateAppUpdate(cached) {
  if (!cached || typeof cached !== "object") return;
  if (cached.seen && Number(cached.seen.versionCode) && Number.isFinite(Number(cached.seen.firstSeenAt))) {
    seen = { versionCode: Number(cached.seen.versionCode), firstSeenAt: Number(cached.seen.firstSeenAt) };
  }
  if (cached.latest && typeof cached.latest === "object" && Number(cached.latest.versionCode)) {
    current = cached.latest;
  }
  emit();
}

function syncPersistence() {
  if (!ownVersion || !current) return;
  if (isOutdated(ownVersion, current)) {
    const code = Number(current.versionCode);
    if (!seen || seen.versionCode !== code) seen = { versionCode: code, firstSeenAt: Date.now() };
    persist({ latest: current, seen });
  } else {
    seen = null;
    persist(null);
  }
}

export function setLatest(latest) {
  current = latest && typeof latest === "object" && Number(latest.versionCode) ? latest : null;
  syncPersistence();
  emit();
}
// api.js: server «eski versiya» (426) dedi
export function markStale() {
  stale += 1;
  emit();
}
// api.js: server «X-App-Update» berdi (24 soatlik o'tish davri boshlangan)
export function hintLatest(header) {
  const parsed = parseUpdateHeader(header);
  if (!parsed) return;
  if (!current || Number(current.versionCode) !== parsed.versionCode) {
    current = {
      ...(current ?? {}),
      version: parsed.version,
      versionCode: parsed.versionCode,
      deadlineAt: parsed.deadlineAt,
      remainingMs: parsed.remainingMs,
      fetchedAt: Date.now(),
      url: current?.url ?? "/pub/app/android",
    };
    hintSeq += 1;
    syncPersistence();
    emit();
  }
}
const subscribe = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
let snapshot = { latest: null, seen: null, stale: 0, hintSeq: 0 };
const read = () => {
  if (snapshot.latest !== current || snapshot.seen !== seen || snapshot.stale !== stale || snapshot.hintSeq !== hintSeq) {
    snapshot = { latest: current, seen, stale, hintSeq };
  }
  return snapshot;
};
export const useAppUpdate = () => useSyncExternalStore(subscribe, read, read);

// «29.6 MB»
export const sizeText = (bytes) => (bytes ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : "");
