// «📌 Qaysi guruh va kanallardan?» ro'yxatining toza qismi (GroupPicker.js; node --test bilan tekshiriladi).
// Botdagi «🎛 Filtr» (apps/web feedGroups.js) bilan bir xil mantiq va ko'rinish.
import { foldText } from "@yuk/shared";

const perDayText = (n) => (n > 0 ? `${n} ta/kun` : "kam");

// A'zolar soni qisqa: 950 → «950», 1 340 → «1.3K», 12 500 → «12.5K», 245 000 → «245K», 1 700 000 → «1.7M»
export function membersText(n) {
  if (!(n > 0)) return null;
  const short = (value, unit) => `${String(Math.floor(value * 10) / 10).replace(/\.0$/, "")}${unit}`;
  if (n < 1000) return String(n);
  if (n < 100_000) return short(n / 1000, "K");
  if (n < 1_000_000) return `${Math.floor(n / 1000)}K`;
  return short(n / 1_000_000, "M");
}

// list — serverdagi ro'yxat; chosen — tanlanganlar (ro'yxatda yo'q bo'lsa ham ko'rinsin)
export function groupOptions(list, chosen) {
  const known = new Set(list.map((s) => s.name.toLowerCase()));
  const extra = chosen
    .filter((name) => !known.has(name.toLowerCase()))
    .map((name) => ({ name, title: null, perDay: null, mine: false, own: false, closed: !name.startsWith("@"), locked: false }));
  return [...extra, ...list].map((s) => ({
    id: s.name,
    label: s.title ?? s.name,
    // Nom ostida — @username (yopiq guruhning raqamli id'si ko'rsatilmaydi; kim qo'shgani yozilmaydi)
    note: [s.title && !s.closed ? s.name : null, s.locked ? "⭐ Pro uchun" : null].filter(Boolean).join(" · ") || null,
    sub: s.perDay == null ? null : perDayText(s.perDay),
    sub2: membersText(s.members) ? `👥 ${membersText(s.members)}` : null,
    search: foldText(`${s.title ?? ""} ${s.name}`),
    closed: Boolean(s.closed),
    disabled: Boolean(s.locked),
    own: Boolean(s.own),
  }));
}

export const GROUP_SCOPES = [
  { id: "all", label: "🌍 Global" },
  { id: "own", label: "👤 Akkauntimdagi" },
];
export const scopeOptions = (options, scope) => (scope === "own" ? options.filter((o) => o.own) : options);

export const OWN_NO_ACCOUNT_HINT = "Ushbu rejim Telegram akkauntingizni ulaganingizdan so'ng ochiladi.";

// «👤 Akkauntimdagi» bosilganda: Telegram akkaunti bog'lanmagan bo'lsa — rejimga kirmaydi, ogohlantirish chiqadi
export function selectGroupScope(nextScope, hasAccount) {
  if (nextScope === "own" && hasAccount === false) {
    return { scope: "all", needsAccount: true, message: OWN_NO_ACCOUNT_HINT };
  }
  return { scope: nextScope, needsAccount: false, message: null };
}

export const OWN_EMPTY_HINT =
  "Akkauntingiz a'zo bo'lgan guruh va kanallar «🔎 Auto scan» tekshiruvidan o'tgach shu yerda chiqadi. «📡 Telegram akkaunt bog'lash» da Auto scan'ni bosing.";

export const OWN_CLOSED_EMPTY_HINT =
  "Akkauntingiz a'zo bo'lgan yopiq yuk guruhlari «🔎 Auto scan» tekshiruvidan o'tgach shu yerda chiqadi. Yangi guruhga qo'shilgan bo'lsangiz — «📡 Telegram akkaunt bog'lash» da Auto scan'ni qayta bosing.";

export const CLOSED_PRO_HINT =
  "🔒 Yopiq guruhlaringizdagi e'lonlar ⭐ Pro obunada keladi (ovozli e'lonlar ham). Obuna olish: @YukExperti ga yozing.";

export function closedHint(plan, hidden = 0) {
  if (plan === "max") return "💎 Max: hamma yopiq guruhlardagi e'lonlar sizga keladi.";
  const more = hidden > 0 ? ` Yana ${hidden} ta yopiq guruh — 💎 Max obunada.` : "";
  if (plan === "pro") return `⭐ Pro: o'z akkauntingiz a'zo bo'lgan yopiq guruhlardagi e'lonlar sizga keladi.${more}`;
  return `${CLOSED_PRO_HINT}${more}`;
}

export const GROUPS_PAGE_SIZE = 20;

// items — ro'yxat, page — 0 dan → { items, page, pages, first, last, total }
export function pageOf(items, page, size = GROUPS_PAGE_SIZE) {
  const total = items.length;
  const pages = Math.max(1, Math.ceil(total / size));
  const current = Math.min(Math.max(0, page), pages - 1);
  const from = current * size;
  return { items: items.slice(from, from + size), page: current, pages, first: total ? from + 1 : 0, last: Math.min(total, from + size), total };
}

// Raqamli sahifa tugmalari: [0, 1, 2, 3, 4, "gap", 25] kabi ("gap" — «…»)
export function pageButtons(page, pages, slots = 7) {
  if (pages <= slots) return Array.from({ length: pages }, (_, i) => i);
  const side = slots - 2;
  const current = Math.min(Math.max(0, page), pages - 1);
  if (current < side - 1) return [...Array.from({ length: side }, (_, i) => i), "gap", pages - 1];
  if (current > pages - side) return [0, "gap", ...Array.from({ length: side }, (_, i) => pages - side + i)];
  const around = Math.floor((side - 2) / 2);
  return [0, "gap", ...Array.from({ length: side - 2 }, (_, i) => current - around + i), "gap", pages - 1];
}

// «🌐 Hamma guruhlar» ostidagi turlar (ScopePicker) soni. data — GET /pub/me/feed-sources; hiddenClosed — obunada
// ko'rinmaydigan boshqa yopiq guruhlar
export function scopeCounts({ sources = [], hiddenClosed = 0 } = {}) {
  const count = (test) => sources.filter(test).length;
  return {
    ochiq: count((s) => !s.closed),
    yopiq_ozim: count((s) => s.closed && s.own),
    yopiq: count((s) => s.closed && !s.own) + (hiddenClosed ?? 0),
  };
}

const SCOPE_SUBS = {
  ochiq: "Hammaga ochiq guruh va kanallar",
  yopiq_ozim: "O'z akkauntingiz a'zo bo'lgan yopiq guruhlar",
  yopiq: "Biz kuzatadigan qolgan yopiq guruhlar",
};
export function scopeSub(id, { locked = false, count = null } = {}) {
  if (locked) return id === "yopiq" ? "💎 Max obunada ochiladi" : "⭐ Pro obunada ochiladi";
  if (id === "yopiq_ozim" && count === 0) return "Hozircha yo'q — Sozlamalarda Telegram akkauntingizni ulang";
  return SCOPE_SUBS[id];
}
