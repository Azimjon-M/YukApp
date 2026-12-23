import { test } from "node:test";
import assert from "node:assert/strict";
import { REGION_IDS, TRUCK_FILTER_IDS } from "@yuk/shared";
import {
  PICK_ONE,
  filterChanged,
  filterErrors,
  filterFromProfile,
  profileFromFilter,
  setMode,
  toggleAllRegions,
  toggleAllSources,
  toggleAllTrucks,
  toggleRegion,
  toggleSource,
  toggleTruck,
} from "../src/filterForm.js";

test("filterFromProfile: profil yo'q — hamma guruhlar, filtrsiz", () => {
  assert.deepEqual(filterFromProfile(null), { mode: "tezkor", extra: null, sources: [], regions: [], trucks: [], scopes: [] });
});

test("filterFromProfile: saqlangan profilda bo'sh ro'yxat — hammasi belgilangan", () => {
  const form = filterFromProfile({ feed: { mode: "tezkor", sources: [] } });
  assert.deepEqual(form.trucks, TRUCK_FILTER_IDS);
  assert.deepEqual(form.regions, REGION_IDS);
});

test("filterFromProfile: guruhlarim + filtrlar", () => {
  const profile = { feed: { mode: "guruhlarim", sources: ["@Birinchi"], regions: ["fargona"], trucks: ["isuzu"] } };
  assert.deepEqual(filterFromProfile(profile), { mode: "guruhlarim", extra: null, sources: ["@Birinchi"], regions: ["fargona"], trucks: ["isuzu"], scopes: [] });
});

test("toggle: mashina, viloyat, guruh (harf katta-kichikligi farqsiz)", () => {
  let form = filterFromProfile(null);
  form = toggleTruck(form, "fura");
  form = toggleRegion(toggleRegion(form, "andijon"), "andijon");
  assert.deepEqual(form.trucks, ["fura"]);
  assert.deepEqual(form.regions, []);
  form = toggleSource(form, "@Birinchi").form;
  form = toggleSource(form, "@birinchi").form;
  assert.deepEqual(form.sources, []);
});

test("toggleAllSources: hammasi tanlanadi, keyin olib tashlanadi", () => {
  const names = ["@A", "@B"];
  let form = { ...filterFromProfile(null), sources: ["@a"] };
  form = toggleAllSources(form, names);
  assert.deepEqual(form.sources, ["@a", "@B"]);
  form = toggleAllSources(form, names);
  assert.deepEqual(form.sources, []);
});

test("profileFromFilter: feed yoziladi, qolgan profil saqlanadi", () => {
  const old = { vehicle: null, domestic: true, international: false, fromAreas: ["x"], feed: { mode: "tezkor", sources: [], trucks: ["fura", "labo"], regions: ["andijon", "fargona"] } };
  const form = toggleRegion(toggleTruck(filterFromProfile(old), "fura"), "andijon");
  const { profile, note } = profileFromFilter(form, old);
  assert.equal(note, null);
  assert.deepEqual(profile.feed, { mode: "tezkor", sources: [], regions: ["fargona"], trucks: ["labo"] });
  assert.deepEqual(profile.fromAreas, ["x"]);
});

test("validatsiya: mashina va qayerdan — kamida 1 ta", () => {
  const empty = filterFromProfile(null);
  assert.deepEqual(filterErrors(empty), { trucks: PICK_ONE, regions: PICK_ONE });
  const result = profileFromFilter(toggleTruck(empty, "fura"), null);
  assert.equal(result.error, PICK_ONE);
  assert.deepEqual(result.errors, { regions: PICK_ONE });
  assert.equal(result.profile, undefined);
});

test("«Hammasi»: hammasi belgilanadi/olinadi, serverga bo'sh ro'yxat (= hammasi) boradi", () => {
  let form = toggleAllRegions(toggleAllTrucks(filterFromProfile(null)));
  assert.deepEqual(form.trucks, TRUCK_FILTER_IDS);
  const { profile } = profileFromFilter(form, null);
  assert.equal(profile.feed.trucks, undefined);
  assert.equal(profile.feed.regions, undefined);
  form = toggleAllTrucks(form);
  assert.deepEqual(form.trucks, []);
});

test("profileFromFilter: tanlangan guruhlarsiz — hamma guruhlar (bot qoidasi)", () => {
  const form = setMode(toggleAllRegions(toggleAllTrucks(filterFromProfile(null))), "guruhlarim");
  const { profile, note } = profileFromFilter(form, null);
  assert.equal(profile.feed.mode, "tezkor");
  assert.ok(note);
});

test("filterChanged", () => {
  const profile = { feed: { mode: "tezkor", sources: [], trucks: ["fura", "isuzu"] } };
  const form = filterFromProfile(profile);
  assert.equal(filterChanged({ ...form, trucks: ["isuzu", "fura"] }, profile), false);
  assert.equal(filterChanged(toggleTruck(form, "labo"), profile), true);
});

test("guruh limiti obunaga qarab (2026-11-27): Free 30, Pro 100; «hammasini tanlash» ham shu chegarada", async () => {
  const { toggleSource, toggleAllSources, sourcesMax } = await import("../src/filterForm.js");
  const names = Array.from({ length: 120 }, (_, i) => `@guruh_${i}_yuk`);
  let form = { mode: "guruhlarim", sources: names.slice(0, 30), regions: [], trucks: [] };
  assert.match(toggleSource(form, "@yana_guruh", "free").error, /Free obunada ko'pi bilan 30 ta/);
  assert.ok(toggleSource(form, "@yana_guruh", "pro").form);
  assert.equal(toggleAllSources({ ...form, sources: [] }, names, "pro").sources.length, 100);
  assert.deepEqual([sourcesMax("free"), sourcesMax("max"), sourcesMax(undefined)], [30, 300, 300]);
});

test("«📣 hamma xabarlar» rejimi: guruh shart, filtr yo'q, chegara Free 3 / Pro 10 / Max 20", async () => {
  const { filterErrors, filterFromProfile, profileFromFilter, setMode, sourcesMax, takesAll, toggleSource, filterChanged, PICK_GROUP } = await import("../src/filterForm.js");
  assert.deepEqual(["free", "pro", "max"].map((plan) => sourcesMax(plan, "guruh_hammasi")), [3, 10, 20]);
  assert.equal(sourcesMax("free", "guruhlarim"), 30);
  let form = { mode: "guruhlarim", sources: ["@aaaa1", "@bbbb2", "@cccc3", "@dddd4"], regions: [], trucks: [] };
  form = setMode(form, "guruh_hammasi", "free");
  assert.equal(takesAll(form), true);
  assert.deepEqual(form.sources, ["@aaaa1", "@bbbb2", "@cccc3"], "Free: boshidagi 3 tasi qoladi");
  assert.match(toggleSource(form, "@eeee5", "free").error, /3 ta guruh/);
  assert.deepEqual(filterErrors(form), {}, "mashina va joy tanlanmagan bo'lsa ham xato emas");
  assert.deepEqual(filterErrors({ ...form, sources: [] }), { groups: PICK_GROUP });
  assert.equal(profileFromFilter({ ...form, sources: [] }, null).error, PICK_GROUP);
  const saved = profileFromFilter({ ...form, regions: ["toshkent_sh"] }, null).profile;
  assert.deepEqual(saved.feed, { mode: "guruh_hammasi", sources: ["@aaaa1", "@bbbb2", "@cccc3"] });
  assert.equal(filterFromProfile(saved).mode, "guruh_hammasi");
  assert.equal(filterChanged({ ...filterFromProfile(saved), trucks: ["fura"] }, saved), false, "filtr farqi bu rejimda o'zgarish emas");
});

test("«Hamma guruhlar» ichidagi turlar: saqlanadi, o'zgarish seziladi, boshqa rejimda yozilmaydi", () => {
  const form = { ...toggleAllRegions(toggleAllTrucks(filterFromProfile(null))), scopes: ["yopiq_ozim"] };
  const { profile } = profileFromFilter(form, null);
  assert.deepEqual(profile.feed, { mode: "tezkor", sources: [], scopes: ["yopiq_ozim"] });
  assert.deepEqual(filterFromProfile(profile).scopes, ["yopiq_ozim"]);
  assert.equal(filterChanged(form, profile), false);
  assert.equal(filterChanged({ ...form, scopes: [] }, profile), true);
  const groups = profileFromFilter({ ...form, mode: "guruhlarim", sources: ["@Birinchi"] }, null).profile;
  assert.equal(groups.feed.scopes, undefined);
});

test("«Hamma guruhlar» + tanlangan guruhlar birga (2026-12-23)", async () => {
  const { partOn, togglePart } = await import("../src/filterForm.js");
  let form = toggleAllRegions(toggleAllTrucks(filterFromProfile(null)));
  assert.equal(togglePart(form, "tezkor"), null, "yagona belgi olinmaydi");
  form = toggleSource(togglePart(form, "guruhlarim", "max"), "@Birinchi", "max").form;
  assert.deepEqual(["tezkor", "guruhlarim", "guruh_hammasi"].map((p) => partOn(form, p)), [true, true, false]);
  const { profile } = profileFromFilter({ ...form, scopes: ["yopiq_ozim"] }, null);
  assert.deepEqual(profile.feed, { mode: "tezkor", sources: ["@Birinchi"], scopes: ["yopiq_ozim"], extra: "guruhlarim" });
  assert.equal(filterChanged(filterFromProfile(profile), profile), false);
  assert.equal(togglePart(form, "tezkor").mode, "guruhlarim", "«Hamma» olinsa — faqat tanlanganlari");
  assert.deepEqual(profileFromFilter({ ...form, extra: "guruh_hammasi", sources: [] }, null).errors, { groups: "Kamida bitta guruh yoki kanalni tanlang" });
});
