// «➕ Guruh qo'shish» ekranining sof funksiyalari (guruh-qoshish.js; node --test bilan tekshiriladi).
import { SOURCE_RULES, parseSourceLink } from "@yuk/shared";

const timeText = (time) => new Date(time).toLocaleTimeString("ru-RU", { timeZone: "Asia/Tashkent", hour: "2-digit", minute: "2-digit" });
const dateText = (time) => new Date(time).toLocaleDateString("ru-RU", { timeZone: "Asia/Tashkent", day: "2-digit", month: "2-digit" });

// Yuborishdan oldingi tekshiruv: xato bo'lsa serverni kutmasdan tushunarli javob beradi
export function validateSourceInput(rawLink, hasAccount = false) {
  const trimmed = String(rawLink ?? "").trim();
  if (!trimmed) return { ok: false, error: "Guruh yoki kanal havolasini kiriting." };
  const parsed = parseSourceLink(trimmed);
  if (!parsed || parsed.error === "invalid") {
    return { ok: false, error: "Havola tushunarsiz. Masalan: https://t.me/guruh_nomi yoki @guruh_nomi" };
  }
  if (parsed.error === "bot") {
    return { ok: false, error: "Bu botning manzili. Yuk e'lonlari chiqadigan guruh yoki kanal havolasini kiriting." };
  }
  if ((parsed.peerId || parsed.invite) && !hasAccount) {
    return {
      ok: false,
      needsAccount: true,
      error: "Bu yopiq guruh havolasi. Yopiq guruhni qo'shish uchun avval Telegram akkauntingizni bog'lang.",
    };
  }
  return { ok: true, link: trimmed, parsed };
}

// Qo'shilgan guruh holati matni va rangi (tone: "info" | "warn" | "ok" | "error" | "muted")
export function sourceStatusView(source, minLoads = SOURCE_RULES.minLoads) {
  switch (source?.checkState) {
    case "probe":
      return { icon: "🔎", label: "Tekshirilyapti", detail: "Oxirgi xabarlari ko'rib chiqilyapti (1–2 daqiqa).", tone: "info" };
    case "trial": {
      const until = source.checkUntil ? `${dateText(source.checkUntil)} ${timeText(source.checkUntil)} gacha · ` : "";
      return {
        icon: "🧪",
        label: `Sinovda (${source.loads ?? 0}/${minLoads})`,
        detail: `${until}kamida ${minLoads} ta yuk e'loni chiqsa doimiy qo'shiladi.`,
        tone: "warn",
      };
    }
    case "ok":
      return source.enabled
        ? { icon: "✅", label: "Qo'shilgan", detail: "Undagi yuk e'lonlari tizimga tushadi.", tone: "ok" }
        : { icon: "⏸", label: "O'chirilgan", detail: "Kuzatuv vaqtincha to'xtatilgan.", tone: "muted" };
    case "failed":
      return {
        icon: "❌",
        label: "Qo'shilmadi",
        detail: source.checkNote || "Faqat yuk e'lonlari chiqadigan guruh/kanal qo'shiladi.",
        tone: "error",
      };
    default:
      return { icon: "•", label: "Kuzatuvda", detail: null, tone: "muted" };
  }
}
