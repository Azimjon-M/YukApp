import { test } from "node:test";
import assert from "node:assert/strict";
import { sourceStatusView, validateSourceInput } from "../src/userSources.js";

test("validateSourceInput: ochiq havola, bot, noto'g'ri havola va yopiq guruh tekshiruvi", () => {
  assert.equal(validateSourceInput("").ok, false);
  assert.equal(validateSourceInput("oddiy matn").ok, false);
  assert.match(validateSourceInput("@yuk_bot").error, /bot/i);

  const open = validateSourceInput("https://t.me/yangi_yuk", false);
  assert.equal(open.ok, true);
  assert.equal(open.parsed.username, "yangi_yuk");

  const privNoAcc = validateSourceInput("https://t.me/+AbCdEf12345", false);
  assert.deepEqual([privNoAcc.ok, privNoAcc.needsAccount], [false, true]);

  const privWithAcc = validateSourceInput("https://t.me/+AbCdEf12345", true);
  assert.equal(privWithAcc.ok, true);
  assert.equal(privWithAcc.parsed.invite, "AbCdEf12345");
});

test("sourceStatusView: probe, trial, ok, paused va failed holatlari", () => {
  assert.equal(sourceStatusView({ checkState: "probe" }).icon, "🔎");
  const trial = sourceStatusView({ checkState: "trial", loads: 3, checkUntil: Date.UTC(2026, 11, 1, 10, 0) }, 5);
  assert.equal(trial.label, "Sinovda (3/5)");
  assert.match(trial.detail, /kamida 5 ta/);
  assert.equal(sourceStatusView({ checkState: "ok", enabled: true }).icon, "✅");
  assert.equal(sourceStatusView({ checkState: "ok", enabled: false }).icon, "⏸");
  assert.match(sourceStatusView({ checkState: "failed", checkNote: "Yuk e'loni kam" }).detail, /Yuk e'loni kam/);
});
