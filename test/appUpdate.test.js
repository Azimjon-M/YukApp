import { test } from "node:test";
import assert from "node:assert/strict";
import {
  UPDATE_GRACE_MS,
  formatCountdown,
  isOutdated,
  parseUpdateHeader,
  resolveUpdateState,
  shortCountdown,
  sizeText,
} from "../src/appUpdate.js";

const HOUR = 3600_000;
const BASE = 1_800_000_000_000;

test("isOutdated: serverdagi versionCode kattaroq bo'lsagina", () => {
  assert.equal(isOutdated(20, { versionCode: 21 }), true);
  assert.equal(isOutdated(21, { versionCode: 21 }), false);
  assert.equal(isOutdated(22, { versionCode: 21 }), false);
  assert.equal(isOutdated(20, null), false);
  assert.equal(isOutdated(null, { versionCode: 21 }), false); // web / versiyasi noma'lum — to'silmaydi
});

test("resolveUpdateState: 24 soatlik o'tish davri — server + lokal va 426", () => {
  assert.equal(resolveUpdateState({ own: 21, latest: { versionCode: 21 }, now: BASE }).mode, "none");

  // 1. Server 22 soat qolganini aytdi, lokal ko'rilganiga 2 soat -> grace
  const latest = { versionCode: 22, fetchedAt: BASE, remainingMs: 22 * HOUR, deadlineAt: BASE + 22 * HOUR };
  const grace = resolveUpdateState({
    own: 21,
    latest,
    seen: { versionCode: 22, firstSeenAt: BASE - 2 * HOUR },
    now: BASE + 2 * HOUR,
  });
  assert.equal(grace.mode, "grace");
  assert.equal(grace.mandatory, false);
  assert.equal(grace.remainingMs, 20 * HOUR);

  // 2. Lokal vaqt 24 soatdan oshsa (masalan oflayn) -> mandatory
  const localExpired = resolveUpdateState({
    own: 21,
    latest: { versionCode: 22 },
    seen: { versionCode: 22, firstSeenAt: BASE },
    now: BASE + UPDATE_GRACE_MS + 1000,
  });
  assert.equal(localExpired.mode, "mandatory");
  assert.equal(localExpired.remainingMs, 0);

  // 3. Server 426 qaytarsa (stale > 0) -> darhol mandatory
  const forced = resolveUpdateState({ own: 21, latest, stale: 1, now: BASE });
  assert.equal(forced.mode, "mandatory");
});

test("parseUpdateHeader va countdown matnlari", () => {
  assert.deepEqual(parseUpdateHeader("53;1.2.2;1800086400000;7200000"), {
    versionCode: 53,
    version: "1.2.2",
    deadlineAt: 1800086400000,
    remainingMs: 7200000,
  });
  assert.equal(parseUpdateHeader("xato"), null);
  assert.equal(formatCountdown(23 * HOUR + 45 * 60_000), "23 soat 45 daq");
  assert.equal(formatCountdown(12 * 60_000), "12 daqiqa");
  assert.equal(shortCountdown(23 * HOUR + 45 * 60_000), "23s 45d");
  assert.equal(formatCountdown(0), "vaqt tugadi");
});

test("sizeText", () => {
  assert.equal(sizeText(31074273), "29.6 MB");
  assert.equal(sizeText(0), "");
});
