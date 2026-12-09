// «⭐ Obuna olish» ekrani uchun sof funksiyalar (obuna.js; node --test bilan tekshiriladi).
import { OWNER_CONTACT, PLANS, planOf } from "@yuk/shared";

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

export const DEFAULT_SUPPORT = "YukExperti";
export const SITE_PLANS_URL = "https://yuk.gtpro.uz/#obunalar";

export const DEFAULT_PLANS_DATA = {
  days: 30,
  weekDays: 7,
  prices: { pro: 0, max: 0 },
  week: { pro: 0, max: 0 },
  payInfo: "",
  support: DEFAULT_SUPPORT,
  owner: OWNER_CONTACT,
};

export const PLAN_FEATURES = {
  free: [
    "Ochiq guruhlardagi yuk e'lonlari — darhol",
    "Filtr: transport turi va viloyatlar",
    `${PLANS.free.maxSources} tagacha guruh tanlash`,
    `Yuk berish: kuniga ${PLANS.free.shipperDaily} ta · ${PLANS.free.shareMaxTargets} guruhga 2 daq keyin`,
    "Xarita, Android ilova va yordamchiga kuniga 3 ta savol",
  ],
  pro: [
    "Free'dagi hammasi",
    "Ovozli e'lonlar va o'z yopiq guruhlaringiz",
    `${PLANS.pro.maxSources} tagacha guruh · Free'dan 10 soniya oldin`,
    `Yuk berish: kuniga ${PLANS.pro.shipperDaily} ta · ${PLANS.pro.shareMaxTargets} guruhga (yopiq ham) 30 s da`,
    "Yordamchi 24/7: kuniga 20 ta xabar, shaxsiy chatda audio",
  ],
  max: [
    "Pro'dagi hammasi",
    "Hamma yopiq guruhlardagi e'lonlar — 10 s ichida",
    `${PLANS.max.maxSources} tagacha guruh tanlash`,
    `Yuk berish: kuniga ${PLANS.max.shipperDaily} ta · barcha/tanlangan guruhlarga darhol`,
    "Yordamchi navbatsiz: kuniga 50 ta xabar, shaxsiy chatda audio",
  ],
};

// 50000 → "50 000 so'm", 0 → null
export function formatSum(amount) {
  const n = Math.round(Number(amount));
  if (!(n > 0)) return null;
  return `${String(n).replace(/\B(?=(\d{3})+(?!\d))/g, " ")} so'm`;
}

const untilDateText = (planUntil) =>
  new Intl.DateTimeFormat("ru-RU", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "Asia/Tashkent",
  }).format(planUntil);

// Muddat ko'rinishi: ms > 0 → "27.12.2026 gacha", null → "Cheksiz", undefined → null
export function formatPlanUntil(planUntil) {
  if (typeof planUntil === "number" && Number.isFinite(planUntil) && planUntil > 0) {
    return `${untilDateText(planUntil)} gacha`;
  }
  if (planUntil === null) return "Cheksiz";
  return null;
}

// Foydalanuvchi obuna holati (Sozlamalar > Hisob, Saidbar, Obuna olish)
export function planStatus(me, now = Date.now()) {
  const plan = planOf(me);
  const meta = PLANS[plan];
  const paid = plan !== "free";
  const typeLabel = `${meta.icon || "🆓"} ${meta.name}`;

  if (!paid) {
    return {
      plan,
      meta,
      paid: false,
      unlimited: true,
      typeLabel,
      periodKind: "free",
      periodShort: "Cheksiz",
      periodLabel: "Cheksiz",
      daysLeft: null,
      remainingShort: "Cheksiz",
      untilDate: null,
      untilText: "Cheksiz",
    };
  }

  const until = typeof me?.planUntil === "number" && Number.isFinite(me.planUntil) && me.planUntil > 0 ? me.planUntil : null;
  if (until == null) {
    return {
      plan,
      meta,
      paid: true,
      unlimited: true,
      typeLabel,
      periodKind: "unlimited",
      periodShort: "Cheksiz",
      periodLabel: "Cheksiz",
      daysLeft: null,
      remainingShort: "Cheksiz",
      untilDate: null,
      untilText: "Cheksiz",
    };
  }

  const leftMs = until - now;
  const daysLeft = leftMs <= 0 ? 0 : Math.ceil(leftMs / DAY);
  const hoursLeft = leftMs <= 0 ? 0 : Math.ceil(leftMs / HOUR);
  const untilDate = untilDateText(until);
  const untilText = `${untilDate} gacha`;
  const remainingShort =
    leftMs <= 0 ? "Muddati tugagan" : leftMs < DAY ? `${hoursLeft} soat qoldi` : `${daysLeft} kun qoldi`;

  const knownDays = Number(me?.planDays) > 0 ? Math.round(Number(me.planDays)) : null;
  const spanDays = knownDays ?? daysLeft;
  let periodKind = "month";
  let periodShort = "Oylik";
  let periodLabel = "Oylik";
  if (spanDays > 0 && spanDays <= 7) {
    periodKind = "week";
    periodShort = "Haftalik";
    periodLabel = knownDays ? `Haftalik (${knownDays} kun)` : "Haftalik";
  } else if (knownDays != null && knownDays >= 28 && knownDays <= 31) {
    periodLabel = `Oylik (${knownDays} kun)`;
  } else if (knownDays != null) {
    periodKind = knownDays > 31 ? "month" : "custom";
    periodShort = knownDays > 31 ? "Oylik" : `${knownDays} kunlik`;
    periodLabel = `${knownDays} kunlik`;
  }

  return {
    plan,
    meta,
    paid: true,
    unlimited: false,
    typeLabel,
    periodKind,
    periodShort,
    periodLabel,
    daysLeft,
    remainingShort,
    untilDate,
    untilText,
  };
}

// Agent (@YukExperti) ga tayyor xabar bilan havola (period: "month" | "week" | null)
export function agentBuyUrl(support = DEFAULT_SUPPORT, plan = "pro", period = null) {
  const user = String(support || DEFAULT_SUPPORT).replace(/^@/, "");
  const name = PLANS[plan]?.name ?? "Pro";
  const span = period === "week" ? " (haftalik)" : period === "month" ? " (oylik)" : "";
  const text = `Assalomu alaykum! ${name}${span} obunasini olmoqchiman.`;
  return `https://t.me/${user}?text=${encodeURIComponent(text)}`;
}

const decodeHtml = (s) =>
  String(s ?? "")
    .replace(/&#(?:39|x27);|&apos;/gi, "'")
    .replace(/&quot;/gi, '"')
    .replace(/&amp;/gi, "&")
    .replace(/&nbsp;/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const parsePriceDigits = (text) => {
  const digits = decodeHtml(text).replace(/\D/g, "");
  const n = Number(digits);
  return Number.isFinite(n) && n > 0 ? n : 0;
};

// Serverda /pub/plans hali bo'lmasa — yuk.gtpro.uz bosh sahifasidan jonli narx va agentni olish
export function parseLandingPlans(html) {
  if (!html) return null;
  const out = { ...DEFAULT_PLANS_DATA, prices: { pro: 0, max: 0 }, week: { pro: 0, max: 0 } };
  const daysMatch = /<small>(\d+)\s*kunga<\/small>/i.exec(html);
  if (daysMatch) out.days = Number(daysMatch[1]) || 30;
  const supportMatch = /t\.me\/([A-Za-z0-9_]+)\?text=/i.exec(html);
  if (supportMatch) out.support = supportMatch[1];
  const payMatch = /<div class="pay"><b>To'lov rekvizitlari<\/b>([\s\S]*?)<\/div>/i.exec(html);
  if (payMatch) out.payInfo = decodeHtml(payMatch[1]);

  for (const plan of ["pro", "max"]) {
    const label = plan === "pro" ? "Pro" : "Max";
    const block = new RegExp(`<h3>[^<]*${label}</h3>([\\s\\S]*?)</article>`, "i").exec(html)?.[1] ?? "";
    const monthText = /<p class="price">([\s\S]*?)(?:<small|<\/p>)/i.exec(block)?.[1] ?? "";
    const weekText = /<p class="alt">[\s\S]*?<b>([\s\S]*?)<\/b>/i.exec(block)?.[1] ?? "";
    out.prices[plan] = parsePriceDigits(monthText);
    out.week[plan] = parsePriceDigits(weekText);
  }
  return out;
}
