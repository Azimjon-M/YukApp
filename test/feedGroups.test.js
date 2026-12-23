import { test } from "node:test";
import assert from "node:assert/strict";
import {
  CLOSED_PRO_HINT,
  GROUPS_PAGE_SIZE,
  GROUP_SCOPES,
  OWN_CLOSED_EMPTY_HINT,
  OWN_EMPTY_HINT,
  OWN_NO_ACCOUNT_HINT,
  closedHint,
  groupOptions,
  membersText,
  pageButtons,
  pageOf,
  scopeCounts,
  scopeOptions,
  scopeSub,
  selectGroupScope,
} from "../src/feedGroups.js";

test("groupOptions: qulflangan guruh qoladi, raqamli id va kim qo'shgani yo'q, kirill/lotin qidiruv", () => {
  const list = [
    { name: "@yuk_uz", title: "O'zbekiston Yuk", perDay: 14, members: 1340, mine: true, own: true, closed: false, locked: false },
    { name: "-100123456", title: "Yopiq guruh", perDay: 0, members: 420, mine: false, own: false, closed: true, locked: true },
  ];
  const opts = groupOptions(list, ["@Qolda"]);
  assert.equal(opts.length, 3);
  assert.equal(opts[0].id, "@Qolda");
  assert.deepEqual(
    { label: opts[1].label, note: opts[1].note, sub: opts[1].sub, sub2: opts[1].sub2, disabled: opts[1].disabled },
    { label: "O'zbekiston Yuk", note: "@yuk_uz", sub: "14 ta/kun", sub2: "👥 1.3K", disabled: false },
  );
  assert.deepEqual(
    { note: opts[2].note, sub: opts[2].sub, sub2: opts[2].sub2, closed: opts[2].closed, disabled: opts[2].disabled },
    { note: "⭐ Pro uchun", sub: "kam", sub2: "👥 420", closed: true, disabled: true },
  );
  assert.ok(!opts[1].note?.includes("qo'shgansiz") && !opts[2].note?.includes("-100123456"));
  assert.ok(opts[1].search.includes("ozbekiston"));
});

test("membersText va scopeOptions", () => {
  assert.deepEqual(
    [membersText(950), membersText(1340), membersText(12_500), membersText(245_000), membersText(1_700_000), membersText(0)],
    ["950", "1.3K", "12.5K", "245K", "1.7M", null],
  );
  const all = [
    { id: "a", own: true },
    { id: "b", own: false },
  ];
  assert.equal(GROUP_SCOPES.length, 2);
  assert.deepEqual(scopeOptions(all, "all").length, 2);
  assert.deepEqual(scopeOptions(all, "own").map((x) => x.id), ["a"]);
});

test("pageOf va pageButtons: 20 tadan sahifalash va … qisqartirish", () => {
  assert.equal(GROUPS_PAGE_SIZE, 20);
  const items = Array.from({ length: 45 }, (_, i) => i + 1);
  assert.deepEqual(pageOf(items, 1), { items: items.slice(20, 40), page: 1, pages: 3, first: 21, last: 40, total: 45 });
  assert.deepEqual(pageOf(items, 99), { items: items.slice(40, 45), page: 2, pages: 3, first: 41, last: 45, total: 45 });
  assert.deepEqual(pageButtons(0, 5), [0, 1, 2, 3, 4]);
  assert.deepEqual(pageButtons(0, 26), [0, 1, 2, 3, 4, "gap", 25]);
  assert.deepEqual(pageButtons(10, 26), [0, "gap", 9, 10, 11, "gap", 25]);
  assert.deepEqual(pageButtons(25, 26), [0, "gap", 21, 22, 23, 24, 25]);
});

test("closedHint va bo'sh matnlar", () => {
  assert.match(closedHint("free", 5), /Pro obunada[\s\S]*Yana 5 ta yopiq guruh — 💎 Max obunada/);
  assert.match(closedHint("pro", 3), /⭐ Pro:[\s\S]*Yana 3 ta/);
  assert.match(closedHint("max", 0), /💎 Max:/);
  assert.ok(CLOSED_PRO_HINT && OWN_EMPTY_HINT && OWN_CLOSED_EMPTY_HINT);
});

test("selectGroupScope: Telegram akkaunti bog'lanmagan bo'lsa «Akkauntimdagi» ochilmaydi", () => {
  assert.deepEqual(selectGroupScope("own", false), { scope: "all", needsAccount: true, message: OWN_NO_ACCOUNT_HINT });
  assert.deepEqual(selectGroupScope("own", true), { scope: "own", needsAccount: false, message: null });
  assert.deepEqual(selectGroupScope("all", false), { scope: "all", needsAccount: false, message: null });
});

test("scopeCounts / scopeSub: turlar bo'yicha soni va qulf matni", () => {
  const sources = [{ closed: false }, { closed: false, own: true }, { closed: true, own: true }, { closed: true, own: false }];
  assert.deepEqual(scopeCounts({ sources, hiddenClosed: 5 }), { ochiq: 2, yopiq_ozim: 1, yopiq: 6 });
  assert.match(scopeSub("yopiq", { locked: true }), /Max/);
  assert.match(scopeSub("yopiq_ozim", { locked: true }), /Pro/);
  assert.match(scopeSub("yopiq_ozim", { count: 0 }), /ulang/);
});
