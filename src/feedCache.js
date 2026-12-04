// 24 soatlik lenta oynasi, uzilishsiz kesh bilan birlashtirish va aqlli so'rov oralig'i (LoadsFeed.js)
export const FEED_HOURS = 24;
export const FEED_MINUTES = FEED_HOURS * 60; // 1440 daqiqa
export const FEED_WINDOW_MS = FEED_HOURS * 60 * 60_000;
export const MAX_FEED_ITEMS = 500;

export const timeOf = (item) => item?.post?.postedAt ?? item?.createdAt ?? 0;

// Faqat oxirgi 24 soat ichidagi, takrorsiz, eng yangisi birinchi ro'yxat
export function pruneFeed(items, now = Date.now()) {
  if (!Array.isArray(items) || !items.length) return [];
  const seen = new Set();
  const out = [];
  for (const item of items) {
    if (!item || item.id == null) continue;
    const key = String(item.id);
    if (seen.has(key)) continue;
    if (now - timeOf(item) > FEED_WINDOW_MS) continue;
    seen.add(key);
    out.push(item);
  }
  return out.sort((a, b) => Number(b.id) - Number(a.id)).slice(0, MAX_FEED_ITEMS);
}

// Serverdan kelgan yangi e'lonlarni keshdagi 24 soatlik e'lonlar bilan birlashtirish:
// eski e'lonlar server restart / qisqa oyna / tarmoq uzilishida yo'qolib qolmaydi, yangilanganlari yangilanadi.
export function mergeFeed(prev = [], next = [], now = Date.now()) {
  const byId = new Map();
  for (const item of prev) {
    if (item && item.id != null) byId.set(String(item.id), item);
  }
  for (const item of next) {
    if (item && item.id != null) byId.set(String(item.id), item);
  }
  return pruneFeed([...byId.values()], now);
}

// Birinchi / to'liq yuklashda 24 soat so'raladi; jonli 3 soniyali yangilashda oxirgi muvaffaqiyatli so'rovdan
// keyingi qisqa oyna (+5 daqiqa zaxira) so'raladi — mobil internetda yengil va uzilishsiz ishlaydi.
export function feedPollMinutes(lastOk, fullSynced, now = Date.now()) {
  if (!fullSynced || !(lastOk > 0)) return FEED_MINUTES;
  const elapsedMin = Math.ceil(Math.max(0, now - lastOk) / 60_000) + 5;
  return Math.min(FEED_MINUTES, Math.max(10, elapsedMin));
}
