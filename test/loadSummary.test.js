import { test } from "node:test";
import assert from "node:assert/strict";
import { collapsedLoadView, compactText, shortTimeText } from "../src/loadSummary.js";

test("compactText va shortTimeText", () => {
  assert.equal(compactText("  Fura kerak\n\n  22 tonna  un  \n  3 500 000 "), "Fura kerak · 22 tonna un · 3 500 000");
  assert.equal(shortTimeText(null), "");
  assert.match(shortTimeText(Date.UTC(2026, 11, 1, 9, 5)), /^\d{2}:\d{2}$/);
});

test("collapsedLoadView: yo'nalishli asl matnli e'lon va qo'shimcha raqamlar", () => {
  const view = collapsedLoadView({
    load: { fromCity: "Toshkent", toCity: "Samarqand", phones: ["+998901112233", "+998904445566"] },
    post: { text: "Un 20 tonna\nFura tent", source: "@yuklar_uz", postedAt: Date.UTC(2026, 11, 1, 12, 30) },
  });
  assert.equal(view.routeKnown, true);
  assert.equal(view.routeFrom, "Toshkent");
  assert.equal(view.routeTo, "Samarqand");
  assert.equal(view.preview, "Un 20 tonna · Fura tent");
  assert.equal(view.primaryPhone, "+998901112233");
  assert.equal(view.extraPhones, 1);
  assert.equal(view.source, "@yuklar_uz");
});

test("collapsedLoadView: yo'nalishsiz bir qatorli uzun matn va strukturali mashina kartasi", () => {
  const noRoute = collapsedLoadView({
    load: {},
    post: { text: "Samarqanddan Toshkentga 10 tonna meva bor tezda bog'laning", media: "voice" },
  });
  assert.equal(noRoute.routeKnown, false);
  assert.equal(noRoute.fallbackTitle, "🎤 Yuk e'loni");
  assert.match(noRoute.preview, /Samarqanddan Toshkentga/);

  const truck = collapsedLoadView(
    {
      load: { fromCity: "Andijon", truckClass: "isuzu", weightT: 5 },
      post: {},
    },
    { isTruck: true },
  );
  assert.equal(truck.routeFrom, "Andijon");
  assert.equal(truck.routeTo, "istalgan joyga");
  assert.match(truck.preview, /5 tonna/);
});
