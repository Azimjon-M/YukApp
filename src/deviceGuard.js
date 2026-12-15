// Qurilma nazorati — sof mantiq (tarmoq, xotira va vaqt tashqaridan beriladi, shuning uchun node --test bilan sinaladi).
// Server: apps.gtpro.uz (egasining «Meduza» dashboardi). Ilova o'rnatilgan qurilmalar u yerda ko'rinadi; egasi qurilmaga
// ban bersa, ilova shu qurilmada to'xtaydi.
//
// Asosiy qoida — «offline-first, fail-open»: server o'chiq, sekin yoki javobi buzuq bo'lsa HECH NARSA o'zgarmaydi,
// ilova odatdagidek ishlaydi. Ilovani faqat server kaliti bilan TO'G'RI IMZOLANGAN «banned» javobi to'xtatadi
// (soxta server bandan chiqara olmasin — imzo shuning uchun). Ban holati telefonda saqlanadi: internet bo'lmasa ham turadi.
//
// Statistika (necha marta ochilgan, necha soniya ishlatilgan) — «muzlatilgan paket» bilan: javob yo'lda yo'qolsa aynan
// o'sha paket qayta yuboriladi (server seq bo'yicha ikki marta sanamaydi), yangi hisob keyingi paketga yig'iladi.

export const GUARD_DEFAULTS = { nextSyncSec: 300, backgroundSyncSec: 21600 };
const MIN_GAP_MS = 60_000; // serverga daqiqada bir martadan ko'p chiqmaymiz («Qayta tekshirish» tugmasidan tashqari)
const FULL_EVERY_MS = 12 * 3_600_000; // to'liq ma'lumot (model, ekran...) — ochilishda va 12 soatda bir
const SLOW_MS = 3000;
const MAX_INTERVAL_MS = 30 * 60_000;
const clamp = (n, lo, hi, fallback) => (Number.isFinite(Number(n)) ? Math.min(hi, Math.max(lo, Math.round(Number(n)))) : fallback);
const zero = () => ({ sessions: 0, activeSec: 0, taps: 0 });

export const freshGuardState = () => ({
  installId: null, fallbackId: null, banned: false, reason: null, lastSyncAt: 0, lastFullAt: 0,
  nextSyncSec: GUARD_DEFAULTS.nextSyncSec, backgroundSyncSec: GUARD_DEFAULTS.backgroundSyncSec,
  live: zero(), ackedSeq: 0, batch: null, configVersion: 0, configJson: "{}",
});

// Saqlangan holatni o'qish: buzilgan yoki eski ko'rinishdagi fayl ilovani yiqitmasin
export function reviveGuardState(saved) {
  const base = freshGuardState();
  if (!saved || typeof saved !== "object") return base;
  const num = (v, d = 0) => (Number.isFinite(Number(v)) && Number(v) >= 0 ? Math.floor(Number(v)) : d);
  const counters = (c) => ({ sessions: num(c?.sessions), activeSec: num(c?.activeSec), taps: num(c?.taps) });
  return {
    installId: typeof saved.installId === "string" ? saved.installId : null,
    fallbackId: typeof saved.fallbackId === "string" ? saved.fallbackId : null,
    banned: saved.banned === true,
    reason: typeof saved.reason === "string" ? saved.reason : null,
    lastSyncAt: num(saved.lastSyncAt), lastFullAt: num(saved.lastFullAt),
    nextSyncSec: clamp(saved.nextSyncSec, 60, 86400, base.nextSyncSec),
    backgroundSyncSec: clamp(saved.backgroundSyncSec, 900, 604800, base.backgroundSyncSec),
    live: counters(saved.live), ackedSeq: num(saved.ackedSeq),
    batch: saved.batch && num(saved.batch.seq) > 0 ? { seq: num(saved.batch.seq), ...counters(saved.batch) } : null,
    configVersion: num(saved.configVersion),
    configJson: typeof saved.configJson === "string" ? saved.configJson : "{}",
  };
}

export const mainSignedText = (appId, deviceId, nonce, status, serverTime) => `v1\n${appId}\n${deviceId}\n${nonce}\n${status}\n${serverTime}`;
export const configSignedText = (appId, deviceId, nonce, version, json) => `cfg1\n${appId}\n${deviceId}\n${nonce}\n${version}\n${json}`;

// Masofadan sozlash: har o'qishda standart qiymat beriladi — kalit yo'q yoki turi boshqa bo'lsa o'sha qaytadi
export function configReader(json) {
  let values = {};
  try {
    const parsed = JSON.parse(json);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) values = parsed;
  } catch {
    // buzilgan — hammasi standart
  }
  const pick = (type) => (key, fallback) => (typeof values[key] === type && (type !== "number" || Number.isFinite(values[key])) ? values[key] : fallback);
  return { bool: pick("boolean"), number: pick("number"), string: pick("string") };
}

// Xato hisobotining bitta yozuvi (matn uzunligi cheklangan — so'rov 30 KB dan oshmasin)
export function crashEntry(error, { now, state }) {
  const cut = (v, n) => String(v ?? "").slice(0, n);
  return {
    time: now,
    type: cut(error?.name || "Error", 160),
    message: cut(error?.message, 300),
    stack: cut(error?.stack || error?.message || String(error), 5000),
    state: state ?? "open",
  };
}
export const pushCrash = (list, entry, max = 5) => [...(Array.isArray(list) ? list : []), entry].slice(-max);

/**
 * deps:
 *   config   {appId, appKey, publicKey, baseUrl}
 *   saved    oldin saqlangan holat (yoki null);  save(state) — xotiraga yozish
 *   request  async (body) → { status, json }   (tarmoq xatosida throw)
 *   verify   (text, signatureBase64) → boolean  (ECDSA P-256 + SHA-256)
 *   now(), nonce(), uuid()
 *   deviceId(state) → string;  brief() → heartbeat uchun {app, device};  full() → to'liq {app, device}
 */
export function createGuard({ config, saved, save, request, verify, now, nonce, uuid, deviceId, brief, full, onChange = () => {} }) {
  const st = reviveGuardState(saved);
  if (!st.installId) st.installId = uuid();
  if (!st.fallbackId) st.fallbackId = uuid().replace(/-/g, "");
  let inFlight = false;
  let lastAttemptAt = 0;
  let slowFactor = 1; // 1 → 2 → 4: aloqa sust bo'lsa oraliq uzayadi
  const persist = () => {
    try {
      save({ ...st, live: { ...st.live }, batch: st.batch ? { ...st.batch } : null });
    } catch {
      // yozilmadi — xotiradagi holat bilan davom etamiz
    }
  };
  const id = () => deviceId(st);

  function count(delta) {
    for (const key of ["sessions", "activeSec", "taps"]) {
      const add = Math.floor(Number(delta?.[key]) || 0);
      if (add > 0) st.live[key] += add;
    }
  }

  // state: "running" (ilova ochiq, ishlatilmoqda) | "open" | "background" | "stopped" (hozir yopildi)
  async function sync({ state = "open", manual = false, wantFull = false } = {}) {
    const started = now();
    if (inFlight) return "skip";
    if (!manual && started - lastAttemptAt < MIN_GAP_MS) return "skip";
    inFlight = true;
    lastAttemptAt = started;
    try {
      if (!st.batch) {
        st.batch = { seq: st.ackedSeq + 1, ...st.live };
        st.live = zero();
        persist();
      }
      const sendFull = wantFull || started - st.lastFullAt > FULL_EVERY_MS;
      const devId = id();
      const n = nonce();
      let info = {};
      try {
        info = (sendFull ? full() : brief()) ?? {};
      } catch {
        // ma'lumot yig'ilmadi — usiz yuboramiz
      }
      const body = { deviceId: devId, installId: st.installId, nonce: n, state, configVersion: st.configVersion, ...info, stats: { ...st.batch } };
      let answer;
      try {
        answer = await request(body);
      } catch {
        return fail();
      }
      const json = answer?.json;
      if (answer?.status !== 200 || !json || (json.status !== "active" && json.status !== "banned") || !Number.isFinite(json.serverTime)) return fail();

      // Imzo: holat O'ZGARADIGAN bo'lsagina tekshiriladi (ban berish, bandan chiqarish, ban sababi). O'zgarmaydigan javob
      // baribir hech narsani o'zgartirmaydi, shuning uchun har 5 daqiqada telefon protsessorini band qilmaymiz.
      const banned = json.status === "banned";
      const reason = banned && typeof json.reason === "string" ? json.reason.slice(0, 500) : null;
      const changes = banned !== st.banned || (banned && reason !== st.reason);
      if (changes) {
        let ok = false;
        try {
          ok = typeof json.sig === "string" && verify(mainSignedText(config.appId, devId, n, json.status, json.serverTime), json.sig) === true;
        } catch {
          ok = false;
        }
        if (!ok) return fail(); // imzosiz/soxta javob = aloqa yo'q
        st.banned = banned;
        st.reason = reason;
      }
      // Masofadan sozlash — o'z imzosi bilan
      if (typeof json.configJson === "string" && Number.isFinite(json.configVersion) && json.configVersion !== st.configVersion) {
        try {
          if (typeof json.configSig === "string" && verify(configSignedText(config.appId, devId, n, json.configVersion, json.configJson), json.configSig) === true) {
            JSON.parse(json.configJson);
            st.configJson = json.configJson;
            st.configVersion = json.configVersion;
          }
        } catch {
          // imzo yoki JSON noto'g'ri — eskisi qoladi
        }
      }
      if (json.statsAccepted === true) {
        st.ackedSeq = st.batch.seq;
        st.batch = null;
      }
      st.nextSyncSec = clamp(json.nextSyncSec, 60, 86400, st.nextSyncSec);
      st.backgroundSyncSec = clamp(json.backgroundSyncSec, 900, 604800, st.backgroundSyncSec);
      st.lastSyncAt = now();
      if (sendFull) st.lastFullAt = st.lastSyncAt;
      slowFactor = st.lastSyncAt - started > SLOW_MS ? Math.min(slowFactor * 2, 4) : 1;
      persist();
      if (changes) onChange();
      return "ok";
    } finally {
      inFlight = false;
    }
  }
  function fail() {
    slowFactor = Math.min(slowFactor * 2, 4);
    return "fail";
  }

  return {
    sync,
    count,
    persist,
    deviceId: id,
    isBanned: () => st.banned,
    reason: () => st.reason,
    intervalMs: () => Math.min(st.nextSyncSec * 1000 * slowFactor, Math.max(MAX_INTERVAL_MS, st.nextSyncSec * 1000)),
    config: () => configReader(st.configJson),
    snapshot: () => ({ ...st, live: { ...st.live }, batch: st.batch ? { ...st.batch } : null }),
  };
}
