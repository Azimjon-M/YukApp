import { test } from "node:test";
import assert from "node:assert/strict";
import { FEED_HOURS, FEED_MINUTES, FEED_WINDOW_MS, feedPollMinutes, mergeFeed, pruneFeed } from "../src/feedCache.js";

test("pruneFeed: 24 soatdan eskisi chiqariladi, takrorlar olinadi va id bo'yicha tartiblanadi", () => {
  const now = Date.UTC(2026, 11, 1, 20, 0);
  const HOUR = 3_600_000;
  const items = [
    { id: 1, post: { postedAt: now - 25 * HOUR } },
    { id: 2, post: { postedAt: now - 23 * HOUR } },
    { id: 3, post: { postedAt: now - 10 * 60_000 } },
    { id: 3, post: { postedAt: now - 10 * 60_000 } },
  ];
  assert.equal(FEED_HOURS, 24);
  assert.equal(FEED_WINDOW_MS, 24 * HOUR);
  assert.deepEqual(
    pruneFeed(items, now).map((x) => x.id),
    [3, 2],
  );
});

test("mergeFeed: server restart / qisqa oynada ham keshdagi 24 soatlik e'lonlar saqlanadi", () => {
  const now = Date.UTC(2026, 11, 1, 20, 0);
  const HOUR = 3_600_000;
  const cached = [
    { id: 20, post: { postedAt: now - 12 * HOUR, text: "Eski kesh" } },
    { id: 25, post: { postedAt: now - 2 * HOUR, text: "Avvalgi matn" } },
  ];
  const fresh = [
    { id: 25, post: { postedAt: now - 2 * HOUR, text: "Yangilangan matn" } },
    { id: 30, post: { postedAt: now - 1000, text: "Yangi" } },
  ];
  const merged = mergeFeed(cached, fresh, now);
  assert.deepEqual(
    merged.map((x) => x.id),
    [30, 25, 20],
  );
  assert.equal(merged[1].post.text, "Yangilangan matn");
});

test("feedPollMinutes: boshida 24 soat, jonli pollingda qisqa oyna, uzilishdan keyin oraliqni qoplaydi", () => {
  const now = Date.UTC(2026, 11, 1, 20, 0);
  assert.equal(feedPollMinutes(0, false, now), FEED_MINUTES);
  assert.equal(feedPollMinutes(now - 3000, false, now), FEED_MINUTES);
  assert.equal(feedPollMinutes(now - 3000, true, now), 10);
  assert.equal(feedPollMinutes(now - 90 * 60_000, true, now), 95);
  assert.equal(feedPollMinutes(now - 30 * 3_600_000, true, now), FEED_MINUTES);
});
