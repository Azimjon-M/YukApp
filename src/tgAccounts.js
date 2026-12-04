// «📡 Telegram akkaunt bog'lash» ekranining sof funksiyalari (tg-akkaunt.js; node --test bilan tekshiriladi).
import QRCode from "qrcode/lib/core/qrcode.js";

export const ACTIVE_STEPS = new Set(["sending", "code", "qr", "checking", "password"]);
export const RESEND_TO = { sms: "SMS orqali", call: "qo'ng'iroq orqali", fragment: "Fragment orqali" };

// tg://login?token=… → { size, rows: boolean[][] } | null (React Native da tashqi so'rovsiz chizish uchun)
export function qrMatrix(text) {
  if (!text) return null;
  const { modules } = QRCode.create(String(text), { errorCorrectionLevel: "M" });
  const rows = [];
  for (let y = 0; y < modules.size; y++) {
    const row = [];
    for (let x = 0; x < modules.size; x++) row.push(Boolean(modules.get(y, x)));
    rows.push(row);
  }
  return { size: modules.size, rows };
}

export const accountWho = (a) => [a?.firstName, a?.username ? `@${a.username}` : null].filter(Boolean).join(" ");

export function accountStatus(account) {
  switch (account?.status) {
    case "ok":
      return { icon: "✅", label: "Bog'landi", problem: false, relogin: false };
    case "error":
      return { icon: "⚠️", label: "ulanib bo'lmadi", problem: true, relogin: false, hint: "Collector o'zi qayta urinadi (1 … 30 daqiqada)." };
    case "logged_out":
      return { icon: "✖", label: "sessiya yo'q", problem: true, relogin: true };
    case "duplicate":
      return { icon: "⚠️", label: "takror", problem: true, relogin: false, hint: "Bu boshqa nom bilan ulangan akkauntning o'zi — ishlatilmaydi." };
    default:
      return { icon: "…", label: "ulanmoqda", problem: false, relogin: false };
  }
}

export function accountError(account) {
  return String(account?.error ?? "")
    .replace(/\s*\(npm run tg:log(in|out)[^)]*\)/g, "")
    .replace(/[.;]?\s*(Qayta kiring|egasi qayta kirmaguncha ulanmaydi)[^]*$/, "")
    .replace(/\s*—\s*$/, "")
    .trim();
}

const VIA = {
  app: "Telegram ilovasiga — «Telegram» nomli rasmiy chatga (ko'k belgili)",
  sms: "SMS orqali",
  call: "qo'ng'iroq orqali",
  email: "akkauntga bog'langan pochtaga",
  fragment: "Fragment orqali",
};

export function codeWhere(login) {
  if (login?.via === "setup_email") {
    return "Telegram bu akkaunt uchun avval pochta bog'lashni so'rayapti — buni Telegram ilovasida qiling, keyin qaytadan boshlang.";
  }
  const where = VIA[login?.via] ?? "Telegram ilovasiga";
  return `Telegram kodni ${login?.phone ?? ""} akkauntiga yubordi: ${where}.`;
}

export const scanFound = (scan) => (scan?.trial ?? 0) + (scan?.ok ?? 0);
export const scanMinutesLeft = (scan) => Math.max(1, Math.ceil(((scan?.pending ?? 0) * 30) / 60));

export function myScanView(scan) {
  if (!scan) return null;
  const found = scanFound(scan);
  if (scan.running) {
    return {
      running: true,
      lines: [
        `🔎 Guruhlaringiz tekshirilyapti — taxminan ${scanMinutesLeft(scan)} daqiqa qoldi.`,
        found ? `📥 Hozircha ${found} ta yuk guruhi topildi — ulardagi e'lonlar sizga keladi.` : "Hozircha yuk guruhi topilmadi.",
      ],
    };
  }
  if (!scan.checked) return { running: false, lines: [] };
  return {
    running: false,
    lines: [found ? `✅ Tekshiruv tugadi: ${found} ta yuk guruhi topildi — ulardagi e'lonlar sizga keladi.` : "✅ Tekshiruv tugadi: yuk guruhi topilmadi."],
  };
}
