// «🎛 Filtr» formasining toza qismi (React'siz — node --test bilan tekshiriladi). Botdagi «🎛 Filtr» oynasi bilan bir xil:
//   manba — 🌐 Hamma guruhlar (tezkor) yoki 📌 Faqat tanlangan guruhlar (guruhlarim);
//   🚚 Mashina turi (fura / isuzu / bongo / labo) va 📍 Qayerdan (viloyatlar) — kamida bittasi SHART (Azimjon, 2026-11-26:
//   «tanlamasam ham ishlamoqda… validatsiya kerak»), «✓ Hammasi» bilan hammasini birdan. Serverga hammasi tanlangani
//   bo'sh ro'yxat bo'lib boradi (bo'sh = hammasi, joyi yozilmagan e'lonlar ham) — bot va eski profillar shu ma'noda.
// Qoidalar @yuk/shared feed.js da (bot va server ham shu bilan tekshiradi).
import { FEED_MODES, FEED_SOURCES_MAX, PLANS, sourcesLimitText, REGION_IDS, TRUCK_FILTER_IDS, choiceMode, emptyProfile, feedOf, feedPartOn, feedPickMode, feedScopes, sanitizeFeed, toggleFeedPart } from "@yuk/shared";

export const PICK_ONE = "Iltimos, kamida 1 ta tanlang";
export const PICK_GROUP = "Kamida bitta guruh yoki kanalni tanlang";
// «📣 Tanlangan guruhlardagi hamma xabarlar» (2026-12-04): o'sha guruhlarda nima yozilsa — hammasi; mashina va joy filtri yo'q,
// guruhlar soni kichik (Free 3, Pro 10, Max 20)
export const takesAll = (form) => FEED_MODES[form.mode]?.all === true;
// Guruhlar ro'yxati qaysi ma'noda: 📌 guruhlarim | 📣 guruh_hammasi | null («Hamma guruhlar» bilan birga ham — form.extra)
export const pickModeOf = (form) => feedPickMode(form);
export const usesGroups = (form) => pickModeOf(form) != null;
export const partOn = (form, part) => feedPartOn(form, part);

// Profil → forma. Eski «🎯 Saralangan» rejim tanlovda yo'q — «Hamma guruhlar» deb ko'rsatiladi (bot ham shunday).
// Saqlangan profilda bo'sh ro'yxat = hammasi (hammasi belgilangan ko'rinadi); profil hali yo'q — hech narsa belgilanmagan,
// odam o'zi tanlaydi
export function filterFromProfile(profile) {
  const feed = feedOf(profile);
  const all = (list, ids) => (list.length || !profile ? [...list] : [...ids]);
  return {
    mode: choiceMode(feed.mode),
    extra: feed.extra ?? null,
    sources: [...feed.sources],
    regions: all(feed.regions, REGION_IDS),
    trucks: all(feed.trucks, TRUCK_FILTER_IDS),
    scopes: feedScopes(profile), // «Hamma guruhlar» ichidagi turlar ([] — obunadagi hammasi; @yuk/shared toggleScope)
  };
}

export const allTrucks = (form) => TRUCK_FILTER_IDS.every((id) => form.trucks.includes(id));
export const allRegions = (form) => REGION_IDS.every((id) => form.regions.includes(id));
// «✓ Hammasi»: hammasi belgilangan bo'lsa — hammasi olinadi, bo'lmasa — hammasi belgilanadi
export const toggleAllTrucks = (form) => ({ ...form, trucks: allTrucks(form) ? [] : [...TRUCK_FILTER_IDS] });
export const toggleAllRegions = (form) => ({ ...form, regions: allRegions(form) ? [] : [...REGION_IDS] });

// Qaysi bo'limda hech narsa tanlanmagan: { trucks?: PICK_ONE, regions?: PICK_ONE } (bo'sh — hammasi joyida)
export function filterErrors(form) {
  const errors = {};
  if (takesAll(form)) return form.sources.length ? errors : { groups: PICK_GROUP }; // filtr yo'q, lekin guruh shart
  if (form.extra === "guruh_hammasi" && !form.sources.length) errors.groups = PICK_GROUP;
  if (!form.trucks.length) errors.trucks = PICK_ONE;
  if (!form.regions.length) errors.regions = PICK_ONE;
  return errors;
}

const toggled = (list, id) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
const sameKey = (a, b) => a.toLowerCase() === b.toLowerCase();

export const toggleTruck = (form, id) => ({ ...form, trucks: toggled(form.trucks, id) });
export const toggleRegion = (form, id) => ({ ...form, regions: toggled(form.regions, id) });
// Rejim almashdi. Yangi rejimning guruhlar chegarasi kichik bo'lsa (hamma xabarlar) — ro'yxatning boshidagilari qoladi
export const setMode = (form, mode, plan = null) => fitted({ ...form, mode, extra: null }, plan);
const fitted = (form, plan) => (usesGroups(form) ? { ...form, sources: form.sources.slice(0, sourcesMax(plan, pickModeOf(form))) } : form);
// Uchala qator ham belgi — birga tanlanadi (2026-12-23). → yangi forma yoki null (oxirgi belgini olib bo'lmaydi)
export function togglePart(form, part, plan = null) {
  const next = toggleFeedPart(form, part);
  return next && fitted({ ...form, ...next }, plan);
}

export const hasSource = (form, name) => form.sources.some((n) => sameKey(n, name));

// Obuna bo'yicha nechta guruh tanlash mumkin (2026-11-27: Free 30, Pro 100, Max 300 — @yuk/shared roles.js); noma'lum — eng kattasi
// «📣 hamma xabarlar» rejimida — Free 3, Pro 10, Max 20
export function sourcesMax(plan, mode = null) {
  if (FEED_MODES[mode]?.all) return (PLANS[plan] ?? PLANS.max).maxAllSources;
  return PLANS[plan]?.maxSources ?? FEED_SOURCES_MAX;
}

// Guruhni belgilash / olib tashlash → { form } yoki { error }. plan — me.plan (free | pro | max)
export function toggleSource(form, name, plan = null) {
  if (hasSource(form, name)) return { form: { ...form, sources: form.sources.filter((n) => !sameKey(n, name)) } };
  const max = sourcesMax(plan, pickModeOf(form));
  if (form.sources.length >= max) return { error: PLANS[plan] ? sourcesLimitText(plan, pickModeOf(form)) : `Ko'pi bilan ${max} ta guruh tanlash mumkin` };
  return { form: { ...form, sources: [...form.sources, name] } };
}

// «☑️ Hammasini tanlash» / «▫️ Hammasini olib tashlash»: names — ro'yxatdagi tanlasa bo'ladigan guruhlar
export function toggleAllSources(form, names, plan = null) {
  const all = names.length > 0 && names.every((name) => hasSource(form, name));
  if (all) return { ...form, sources: form.sources.filter((n) => !names.some((name) => sameKey(n, name))) };
  const extra = names.filter((name) => !hasSource(form, name));
  return { ...form, sources: [...form.sources, ...extra].slice(0, sourcesMax(plan, pickModeOf(form))) };
}

// Forma → serverga yuboriladigan profil: { profile, note? } yoki { error, errors } (errors — filterErrors).
// Mashina va hudud eskisicha qoladi (server tekshiradi: mashinasiz rejimda mashina bo'lmasa ham bo'ladi), faqat feed o'zgaradi.
// Bot qoidasi: «📌 Tanlangan guruhlar» da birorta guruh belgilanmasa — «🌐 Hamma guruhlar» deb saqlanadi
export function profileFromFilter(form, profile) {
  const errors = filterErrors(form);
  if (Object.keys(errors).length) return { error: errors.groups ?? PICK_ONE, errors };
  const extra = form.mode === "tezkor" && form.sources.length ? form.extra : null; // guruh belgilanmagan 📌 — yozilmaydi
  let mode = form.mode;
  let note = null;
  if (mode === "guruhlarim" && form.sources.length === 0) {
    mode = "tezkor";
    note = "Guruh tanlanmadi — 🌐 hamma guruhlardan keladi";
  }
  const result = sanitizeFeed({
    mode,
    sources: form.sources,
    regions: allRegions(form) || takesAll(form) ? [] : form.regions,
    trucks: allTrucks(form) || takesAll(form) ? [] : form.trucks,
    scopes: form.mode === "tezkor" ? form.scopes : [],
    extra,
  });
  if (result.error) return { error: result.error };
  const base = profile ?? emptyProfile();
  return { profile: { ...base, feed: result.feed }, note };
}

// Saqlanmagan o'zgarish bormi (tartib farqi hisobga olinmaydi)
export function filterChanged(form, profile) {
  const a = filterFromProfile(profile);
  const same = (x, y) => x.length === y.length && x.every((v) => y.some((w) => sameKey(v, w)));
  // «hamma xabarlar» rejimida mashina va joy ishlatilmaydi — ulardagi farq o'zgarish emas
  const filters = takesAll(form) || (same(a.trucks, form.trucks) && same(a.regions, form.regions));
  const scopes = form.mode !== "tezkor" || same(a.scopes, form.scopes ?? []);
  const groups = !usesGroups(form) || same(a.sources, form.sources);
  return a.mode !== form.mode || a.extra !== (form.extra ?? null) || !filters || !scopes || !groups;
}
