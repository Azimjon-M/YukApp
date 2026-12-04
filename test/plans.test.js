import { test } from "node:test";
import assert from "node:assert/strict";
import { PLAN_FEATURES, agentBuyUrl, formatPlanUntil, formatSum, parseLandingPlans, planStatus } from "../src/plans.js";

test("formatSum va formatPlanUntil", () => {
  assert.equal(formatSum(50000), "50 000 so'm");
  assert.equal(formatSum(0), null);
  assert.equal(formatPlanUntil(Date.UTC(2026, 11, 27)), "27.12.2026 gacha");
  assert.equal(formatPlanUntil(null), "Cheksiz");
  assert.equal(formatPlanUntil(undefined), null);
});

test("planStatus: Free, cheksiz, haftalik va oylik obuna holatlari", () => {
  const now = Date.UTC(2026, 11, 1, 12, 0);
  const DAY = 86_400_000;

  const free = planStatus({ plan: "free", planUntil: null }, now);
  assert.deepEqual([free.paid, free.unlimited, free.periodShort, free.remainingShort], [false, true, "Cheksiz", "Cheksiz"]);

  const unlim = planStatus({ plan: "max", planUntil: null }, now);
  assert.deepEqual([unlim.paid, unlim.unlimited, unlim.typeLabel, unlim.periodShort, unlim.untilText], [true, true, "💎 Max", "Cheksiz", "Cheksiz"]);

  const week = planStatus({ plan: "pro", planUntil: now + 5 * DAY, planDays: 7 }, now);
  assert.deepEqual([week.unlimited, week.periodKind, week.periodLabel, week.daysLeft, week.remainingShort, week.untilText], [false, "week", "Haftalik (7 kun)", 5, "5 kun qoldi", "06.12.2026 gacha"]);

  // planDays 30 bo'lsa, 3 kun qolganida ham "Oylik" saqlanadi
  const monthLate = planStatus({ plan: "max", planUntil: now + 3 * DAY, planDays: 30 }, now);
  assert.deepEqual([monthLate.periodKind, monthLate.periodLabel, monthLate.remainingShort], ["month", "Oylik (30 kun)", "3 kun qoldi"]);

  // Eski server fallback (planDays yo'q)
  const legacyMonth = planStatus({ plan: "pro", planUntil: now + 20 * DAY }, now);
  assert.deepEqual([legacyMonth.periodShort, legacyMonth.remainingShort], ["Oylik", "20 kun qoldi"]);
});

test("agentBuyUrl: oylik va haftalik xabar bilan @YukExperti ga havola", () => {
  assert.match(agentBuyUrl("YukExperti", "pro", "month"), /^https:\/\/t\.me\/YukExperti\?text=.*Pro.*oylik/);
  assert.match(agentBuyUrl("@YukExperti", "max", "week"), /^https:\/\/t\.me\/YukExperti\?text=.*Max.*haftalik/);
  assert.ok(PLAN_FEATURES.free.length >= 4 && PLAN_FEATURES.pro.length >= 4 && PLAN_FEATURES.max.length >= 4);
});

test("parseLandingPlans: bosh sahifa HTML idan narx, muddat va agentni oladi", () => {
  const html = `
    <article class="plan is-main"><h3>⭐ Pro</h3><p class="price">50 000 so&#39;m <small>30 kunga</small></p><p class="alt">yoki 7 kunga — <b>15 000 so&#39;m</b></p><a class="btn" href="https://t.me/YukExperti?text=hi">Pro olish</a></article>
    <article class="plan"><h3>💎 Max</h3><p class="price">120 000 so&#39;m <small>30 kunga</small></p><p class="alt">yoki 7 kunga — <b>35 000 so&#39;m</b></p></article>
    <div class="pay"><b>To'lov rekvizitlari</b>Click: 8600 1234</div>
  `;
  const parsed = parseLandingPlans(html);
  assert.deepEqual(parsed.prices, { pro: 50000, max: 120000 });
  assert.deepEqual(parsed.week, { pro: 15000, max: 35000 });
  assert.equal(parsed.days, 30);
  assert.equal(parsed.support, "YukExperti");
  assert.equal(parsed.payInfo, "Click: 8600 1234");
});
