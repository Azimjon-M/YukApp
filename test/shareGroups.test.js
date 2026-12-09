import { test } from "node:test";
import assert from "node:assert/strict";
import { formChanged, formOf, membersText, prefsOf, shareLine, toggleName, totalOf } from "../src/shareGroups.js";

const SHARE = {
  active: true,
  delaySec: 120,
  maxTargets: 2,
  eligibleCount: 2,
  targets: [{ name: "@bir" }, { name: "@ikki" }, { name: "@uch" }],
  selected: null,
  own: { enabled: true, linked: true, consent: false, maxTargets: 3, targets: [{ name: "-1001" }], selected: [] },
};

test("shareLine: guruhlar soni va kechikish; eski server yoki o'chiq — yozuv yo'q", () => {
  assert.equal(shareLine(SHARE), "📣 2 ta guruhga · 2 daqiqadan keyin");
  assert.equal(shareLine({ ...SHARE, delaySec: 0, eligibleCount: 5 }), "📣 5 ta guruhga · darhol");
  assert.equal(shareLine({ ...SHARE, delaySec: 30 }), "📣 2 ta guruhga · 30 soniyadan keyin");
  assert.equal(shareLine({ ...SHARE, eligibleCount: 0 }), "📣 Guruh tanlanmagan");
  assert.equal(shareLine(null), null);
  assert.equal(shareLine({ active: true, eligibleCount: 3, delaySec: 0 }), null, "eski server — own yo'q");
  assert.equal(shareLine({ ...SHARE, active: false, targets: [], own: { ...SHARE.own, linked: false } }), null);
});

test("forma: boshlang'ich holat, belgilash chegarasi, serverga ko'rinishi, o'zgarish", () => {
  const form = formOf(SHARE);
  assert.deepEqual(form, { all: true, picked: [], own: false, ownPicked: [] });
  assert.equal(formChanged(form, SHARE), false);
  assert.equal(totalOf(form, SHARE), 2, "hammasi — obuna chegarasigacha");

  let step = toggleName([], "@bir", 2);
  step = toggleName(step.list, "@ikki", 2);
  assert.deepEqual(step, { list: ["@bir", "@ikki"], full: false });
  assert.deepEqual(toggleName(step.list, "@uch", 2), { list: ["@bir", "@ikki"], full: true });
  assert.deepEqual(toggleName(step.list, "@bir", 2).list, ["@ikki"]);
  assert.equal(toggleName(["a"], "b", null).full, false);

  const next = { all: false, picked: ["@uch"], own: true, ownPicked: ["-1001"] };
  assert.deepEqual(prefsOf(next), { targets: ["@uch"], own: true, ownTargets: ["-1001"] });
  assert.equal(formChanged(next, SHARE), true);
  assert.equal(totalOf(next, SHARE), 2);
  // Rozilik o'chiq — o'z guruhlari yuborilmaydi
  assert.deepEqual(prefsOf({ ...next, own: false }).ownTargets, []);
});

test("membersText", () => {
  assert.deepEqual([membersText(null), membersText(950), membersText(1300), membersText(25000)], ["", "👥 950", "👥 1.3K", "👥 25K"]);
});
