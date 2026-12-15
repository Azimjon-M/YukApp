import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { Buffer } from "node:buffer";
import { configReader, crashEntry, createGuard, pushCrash, reviveGuardState } from "../src/deviceGuard.js";
import { p256 } from "@noble/curves/p256";
import { sha256 } from "@noble/hashes/sha2";
import { makeVerifier, sha256Hex } from "../src/guardCrypto.js";

const lib = { p256, sha256 };

// Soxta server: haqiqiy server (AppsServer/server.js) bilan bir xil imzo — Node crypto, DER, base64
const keys = crypto.generateKeyPairSync("ec", { namedCurve: "P-256" });
const PUBLIC = keys.publicKey.export({ type: "spki", format: "der" }).toString("base64");
const sign = (text, key = keys.privateKey) => crypto.sign("sha256", Buffer.from(text), key).toString("base64");
const APP = "yuk-ekspert";

function setup({ saved = null, answer } = {}) {
  let time = 1_800_000_000_000;
  let n = 0;
  const sent = [];
  const stored = [];
  const server = { status: "active", reason: null, config: { version: 0, json: "{}" }, fail: false, tamper: null, key: keys.privateKey };
  const request = async (body) => {
    sent.push(body);
    if (server.fail) throw new Error("tarmoq yo'q");
    if (answer) return answer(body);
    const json = {
      app: APP, status: server.status, reason: server.reason, serverTime: time, nextSyncSec: 300, backgroundSyncSec: 21600, statsAccepted: true,
      sig: sign(`v1\n${APP}\n${body.deviceId}\n${body.nonce}\n${server.status}\n${time}`, server.key),
      configVersion: server.config.version,
    };
    if (body.configVersion !== server.config.version) {
      json.configJson = server.config.json;
      json.configSig = sign(`cfg1\n${APP}\n${body.deviceId}\n${body.nonce}\n${server.config.version}\n${server.config.json}`, server.key);
    }
    if (server.tamper) server.tamper(json);
    return { status: 200, json };
  };
  let changed = 0;
  const guard = createGuard({
    config: { appId: APP, publicKey: PUBLIC }, saved, save: (s) => stored.push(JSON.parse(JSON.stringify(s))), request, verify: makeVerifier(PUBLIC, lib),
    now: () => time, nonce: () => `nonce-${String(++n).padStart(8, "0")}`, uuid: () => crypto.randomUUID(),
    deviceId: () => "a".repeat(32), brief: () => ({ app: { version: "1.4.0" } }), full: () => ({ app: { version: "1.4.0" }, device: { model: "X" } }),
    onChange: () => changed++,
  });
  return { guard, server, sent, stored, changes: () => changed, tick: (ms) => (time += ms) };
}
const MIN = 60_000;

test("imzo tekshiruvi: Node imzosi o'tadi, o'zgartirilgan matn va begona kalit o'tmaydi", () => {
  const verify = makeVerifier(PUBLIC, lib);
  for (let i = 0; i < 20; i++) assert.equal(verify(`v1\nsalom ${i}\no'zbek`, sign(`v1\nsalom ${i}\no'zbek`)), true); // yuqori-S imzolar ham
  assert.equal(verify("v1\nboshqa", sign("v1\nsalom")), false);
  const other = crypto.generateKeyPairSync("ec", { namedCurve: "P-256" });
  assert.equal(verify("v1\nsalom", sign("v1\nsalom", other.privateKey)), false);
  assert.equal(verify("v1\nsalom", "buzuq"), false);
  assert.equal(sha256Hex("yuk-ekspert:abc", lib), crypto.createHash("sha256").update("yuk-ekspert:abc").digest("hex"));
});

test("yangi o'rnatish faol; xato va imzosiz javob hech narsani o'zgartirmaydi", async () => {
  const t = setup();
  assert.equal(t.guard.isBanned(), false);
  t.server.fail = true;
  assert.equal(await t.guard.sync({ wantFull: true }), "fail");
  assert.equal(t.guard.isBanned(), false);
  // soxta server: «banned» deydi, lekin imzo begona kalitda
  t.server.fail = false;
  t.server.status = "banned";
  t.server.key = crypto.generateKeyPairSync("ec", { namedCurve: "P-256" }).privateKey;
  t.tick(2 * MIN);
  assert.equal(await t.guard.sync(), "fail");
  assert.equal(t.guard.isBanned(), false);
  // status almashtirilgan (imzo «active» uchun)
  t.server.key = keys.privateKey;
  t.server.status = "active";
  t.server.tamper = (json) => (json.status = "banned");
  t.tick(2 * MIN);
  assert.equal(await t.guard.sync(), "fail");
  assert.equal(t.guard.isBanned(), false);
});

test("imzolangan ban to'xtatadi, saqlanadi; soxta server bandan chiqara olmaydi; haqiqiysi chiqaradi", async () => {
  const t = setup();
  t.server.status = "banned";
  t.server.reason = "Qoidabuzarlik";
  assert.equal(await t.guard.sync(), "ok");
  assert.deepEqual([t.guard.isBanned(), t.guard.reason(), t.changes()], [true, "Qoidabuzarlik", 1]);
  // qayta ishga tushdi: holat xotiradan
  const again = setup({ saved: t.stored.at(-1) });
  assert.equal(again.guard.isBanned(), true);
  // soxta «active»
  again.server.key = crypto.generateKeyPairSync("ec", { namedCurve: "P-256" }).privateKey;
  assert.equal(await again.guard.sync({ manual: true }), "fail");
  assert.equal(again.guard.isBanned(), true);
  // tarmoq xatosi
  again.server.fail = true;
  assert.equal(await again.guard.sync({ manual: true }), "fail");
  assert.equal(again.guard.isBanned(), true);
  // haqiqiy bandan chiqarish
  again.server.fail = false;
  again.server.key = keys.privateKey;
  assert.equal(await again.guard.sync({ manual: true }), "ok");
  assert.equal(again.guard.isBanned(), false);
});

test("statistika: javob yo'qolsa aynan o'sha paket qayta ketadi, yangi hisob keyingisiga", async () => {
  const t = setup();
  t.guard.count({ sessions: 1, activeSec: 40 });
  t.server.fail = true;
  await t.guard.sync();
  t.guard.count({ activeSec: 25 });
  t.tick(2 * MIN);
  await t.guard.sync();
  assert.deepEqual(t.sent.map((b) => b.stats), [{ seq: 1, sessions: 1, activeSec: 40, taps: 0 }, { seq: 1, sessions: 1, activeSec: 40, taps: 0 }]);
  t.server.fail = false;
  t.tick(2 * MIN);
  await t.guard.sync();
  t.tick(2 * MIN);
  await t.guard.sync();
  assert.deepEqual(t.sent.slice(2).map((b) => b.stats), [{ seq: 1, sessions: 1, activeSec: 40, taps: 0 }, { seq: 2, sessions: 0, activeSec: 25, taps: 0 }]);
  assert.equal(t.guard.snapshot().ackedSeq, 2);
});

test("daqiqada bir martadan ko'p emas; to'liq ma'lumot faqat birinchi safar; sust aloqada oraliq uzayadi", async () => {
  const t = setup();
  assert.equal(await t.guard.sync({ wantFull: true }), "ok");
  assert.equal(await t.guard.sync(), "skip");
  assert.equal(await t.guard.sync({ manual: true }), "ok");
  assert.equal(t.sent[0].device.model, "X");
  assert.equal(t.sent[1].device, undefined);
  assert.equal(t.guard.intervalMs(), 300_000);
  t.server.fail = true;
  await t.guard.sync({ manual: true });
  assert.equal(t.guard.intervalMs(), 600_000);
  await t.guard.sync({ manual: true });
  await t.guard.sync({ manual: true });
  assert.equal(t.guard.intervalMs(), 1_200_000);
  t.server.fail = false;
  await t.guard.sync({ manual: true });
  assert.equal(t.guard.intervalMs(), 300_000);
});

test("masofadan sozlash: imzolangani saqlanadi, buzilgani yo'q; o'qishda standart qiymat", async () => {
  const t = setup();
  t.server.config = { version: 2, json: '{"notice":"Salom","limit":5,"on":true}' };
  await t.guard.sync();
  assert.equal(t.sent[0].configVersion, 0);
  const cfg = t.guard.config();
  assert.deepEqual([cfg.string("notice", ""), cfg.number("limit", 1), cfg.bool("on", false), cfg.number("notice", 7), cfg.bool("yoq", true)], ["Salom", 5, true, 7, true]);
  t.server.config = { version: 3, json: '{"notice":"Yangi"}' };
  t.server.tamper = (json) => (json.configJson = '{"notice":"Soxta"}');
  t.tick(2 * MIN);
  await t.guard.sync();
  assert.equal(t.sent[1].configVersion, 2);
  assert.equal(t.guard.config().string("notice", ""), "Salom");
  assert.deepEqual(configReader("buzuq").string("a", "x"), "x");
});

test("buzilgan saqlangan holat va xato navbati", () => {
  assert.equal(reviveGuardState("axlat").banned, false);
  assert.deepEqual(reviveGuardState({ banned: true, nextSyncSec: 5, batch: { seq: 0 } }).nextSyncSec, 60);
  assert.equal(reviveGuardState({ batch: { seq: 0 } }).batch, null);
  const entry = crashEntry(new TypeError("x".repeat(900)), { now: 5, state: "running" });
  assert.deepEqual([entry.type, entry.message.length, entry.state], ["TypeError", 300, "running"]);
  let list = [];
  for (let i = 0; i < 8; i++) list = pushCrash(list, { time: i });
  assert.deepEqual(list.map((c) => c.time), [3, 4, 5, 6, 7]);
});

test("kripto kutubxona yuklanmasa: hech narsa yiqilmaydi, ban qo'llanmaydi", () => {
  const verify = makeVerifier(PUBLIC, null);
  assert.equal(verify("v1\nsalom", sign("v1\nsalom")), false);
});
