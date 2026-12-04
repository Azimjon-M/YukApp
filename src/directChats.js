// Shaxsiy chatlar uchun sof mantiq (React Native importlarisiz — testlar Node'da ishlaydi).

export const cleanUsernameQuery = (value) => String(value ?? "").trim().replace(/^@+/, "").toLowerCase();

export function peerTitle(peer) {
  const name = String(peer?.name ?? "").trim();
  if (name) return name;
  return peer?.username ? `@${String(peer.username).replace(/^@+/, "")}` : "Foydalanuvchi";
}

export function peerInitial(peer) {
  const source = String(peer?.name || peer?.username || "?").trim().replace(/^@+/, "");
  return Array.from(source)[0]?.toUpperCase() || "?";
}

export function formatChatTime(at) {
  return at ? new Date(at).toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" }) : "";
}

export function formatChatListTime(at, now = Date.now()) {
  if (!at) return "";
  const d = new Date(at);
  const cur = new Date(now);
  const sameDay = d.getFullYear() === cur.getFullYear() && d.getMonth() === cur.getMonth() && d.getDate() === cur.getDate();
  if (sameDay) return formatChatTime(at);
  return `${String(d.getDate()).padStart(2, "0")}.${String(d.getMonth() + 1).padStart(2, "0")}`;
}

// Xabarlar ro'yxatini birlashtirish: id bo'yicha takrorlanmaydi, mahalliy xabarlar oxirida qoladi,
// peerReadId gacha bo'lgan o'zimning xabarlarim ✓✓ (read: true) bo'ladi.
export function mergeDirectMessages(existing, incoming, peerReadId = 0) {
  const byId = new Map();
  for (const m of existing ?? []) byId.set(m.id, m);
  for (const m of incoming ?? []) byId.set(m.id, m);
  const sorted = [...byId.values()].sort((a, b) => (a.local || b.local ? (a.at ?? 0) - (b.at ?? 0) : a.id - b.id));
  if (!(peerReadId > 0)) return sorted;
  return sorted.map((m) => (m.from === "me" && !m.local && m.id <= peerReadId && !m.read ? { ...m, read: true } : m));
}
