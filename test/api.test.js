// src/api.js — soxta fetch bilan: sarlavhalar, 401 / 403, qayta urinish. Tarmoqqa chiqmaydi.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  ApiError,
  MY_TG,
  addMySource,
  chatVoiceSource,
  chatVoiceUpload,
  configureApi,
  getDirectChat,
  getDirectChats,
  getLoads,
  getMe,
  getMySources,
  getPlans,
  removePushToken,
  request,
  requestLoginCode,
  savePushToken,
  searchChatUsers,
  sendDirectMessage,
  verifyLoginCode,
} from "../src/api.js";

const reply = (status, json) => ({ ok: status >= 200 && status < 300, status, json: async () => json });

function setup(responses, { token = "TOK" } = {}) {
  const calls = [];
  const events = { authLost: 0, blocked: [] };
  const queue = [...responses];
  configureApi({
    baseUrl: "https://example.test",
    getToken: () => token,
    onAuthLost: () => events.authLost++,
    onBlocked: (message) => events.blocked.push(message),
    sleep: async () => {},
    fetch: async (url, options) => {
      calls.push({ url, ...options });
      const next = queue.shift();
      if (next instanceof Error) throw next;
      return next;
    },
  });
  return { calls, events };
}

test("token Bearer sarlavhada, JSON javob qaytadi", async () => {
  const { calls } = setup([reply(200, { chatId: 5 })]);
  assert.deepEqual(await getMe(), { chatId: 5 });
  assert.equal(calls[0].url, "https://example.test/pub/me");
  assert.equal(calls[0].headers.authorization, "Bearer TOK");
});

test("kod bilan kirish so'rovlari tokensiz, POST, tanasi JSON", async () => {
  const { calls } = setup([reply(200, { requestId: "r" }), reply(200, { token: "T" })]);
  await requestLoginCode("@ali_99");
  assert.equal(calls[0].url, "https://example.test/pub/auth/code");
  assert.equal(calls[0].method, "POST");
  assert.equal(calls[0].headers.authorization, undefined);
  assert.deepEqual(JSON.parse(calls[0].body), { login: "@ali_99" });
  await verifyLoginCode("r", "123456");
  assert.equal(calls[1].url, "https://example.test/pub/auth/code/verify");
  assert.deepEqual(JSON.parse(calls[1].body), { requestId: "r", code: "123456" });
});

test("xato javobning qo'shimcha maydonlari ApiError.data da; kirish so'rovi qayta yuborilmaydi", async () => {
  const { calls } = setup([reply(400, { error: "Kod noto'g'ri", code: "wrong", attemptsLeft: 2 }), reply(502, null)]);
  await assert.rejects(verifyLoginCode("r", "1"), (e) => e instanceof ApiError && e.code === "wrong" && e.data.attemptsLeft === 2);
  await assert.rejects(requestLoginCode("@a"), (e) => e.code === "offline");
  assert.equal(calls.length, 2);
});

test("401 token bilan — onAuthLost; tokensiz — yo'q", async () => {
  const { events } = setup([reply(401, { error: "Kirish kerak", code: "auth" })]);
  await assert.rejects(getMe(), (e) => e.code === "auth");
  assert.equal(events.authLost, 1);

  const second = setup([reply(401, { error: "x", code: "auth" })], { token: null });
  await assert.rejects(getMe());
  assert.equal(second.events.authLost, 0);
});

test("403 blocked — onBlocked matn bilan", async () => {
  const { events } = setup([reply(403, { error: "Uzr, sizga xizmat ko'rsata olmaymiz!", code: "blocked" })]);
  await assert.rejects(getMe(), (e) => e.code === "blocked");
  assert.deepEqual(events.blocked, ["Uzr, sizga xizmat ko'rsata olmaymiz!"]);
});

test("502 — qayta uradi (so'rov serverga yetmagan), keyin javob", async () => {
  const { calls } = setup([reply(502, null), reply(503, null), reply(200, { items: [], total: 0 })]);
  assert.deepEqual(await getLoads({ view: "all", hours: 24, from: "" }), { items: [], total: 0 });
  assert.equal(calls.length, 3);
  assert.equal(calls[2].url, "https://example.test/pub/loads?view=all&hours=24"); // bo'sh from tashlandi
});

test("internet uzilishi: GET qayta uriladi, POST — yo'q (ikki marta bajarilmasin)", async () => {
  const net = new TypeError("Network request failed");
  const get = setup([net, reply(200, { ok: true })]);
  assert.deepEqual(await request("GET", "/pub/me"), { ok: true });
  assert.equal(get.calls.length, 2);

  const post = setup([net, reply(200, { ok: true })]);
  await assert.rejects(request("POST", "/pub/me/logout"), (e) => e.code === "offline");
  assert.equal(post.calls.length, 1);
});

test("JSON emas (nginx sahifasi) — «Server hozir ishlamayapti»", async () => {
  setup([{ ok: false, status: 404, json: async () => { throw new SyntaxError("html"); } }]);
  await assert.rejects(request("GET", "/pub/me", { retry: false }), (e) => e.code === "offline" && e.status === 404);
});

test("getMySources, addMySource va MY_TG so'rovlari to'g'ri endpoint va tanaga ketadi", async () => {
  const { calls } = setup([
    reply(200, { sources: [] }),
    reply(201, { ok: true, kind: "probe" }),
    reply(200, { accounts: [] }),
    reply(201, { login: { id: "1" } }),
    reply(201, { login: { id: "2", step: "qr" } }),
    reply(200, { login: { id: "2", step: "password" } }),
    reply(200, { login: { id: "2", step: "done" } }),
    reply(200, { login: { id: "1", step: "code" } }),
    reply(200, { ok: true }),
    reply(200, { scan: { running: true } }),
    reply(200, { token: "dtok", ttl: 3600 }),
  ]);
  await getMySources();
  await addMySource("@yangi_yuk");
  await MY_TG.get();
  await MY_TG.start(null, "+998901234567");
  await MY_TG.startQr(null);
  await MY_TG.code("2", "12345");
  await MY_TG.password("2", "secret-2fa");
  await MY_TG.resend("1");
  await MY_TG.cancel("1");
  await MY_TG.scan("user_1");
  await MY_TG.desktopLink();

  assert.deepEqual(
    calls.map((c) => `${c.method} ${c.url.replace("https://example.test", "")}`),
    [
      "GET /pub/me/sources",
      "POST /pub/me/sources",
      "GET /pub/me/tg-accounts",
      "POST /pub/me/tg-accounts/login",
      "POST /pub/me/tg-accounts/login",
      "POST /pub/me/tg-accounts/login/2/code",
      "POST /pub/me/tg-accounts/login/2/password",
      "POST /pub/me/tg-accounts/login/1/resend",
      "DELETE /pub/me/tg-accounts/login/1",
      "POST /pub/me/tg-accounts/user_1/scan",
      "POST /pub/me/tg-accounts/desktop-link",
    ],
  );
  assert.deepEqual(JSON.parse(calls[1].body), { link: "@yangi_yuk" });
  assert.deepEqual(JSON.parse(calls[3].body), { name: null, phone: "+998901234567" });
  assert.deepEqual(JSON.parse(calls[4].body), { name: null, qr: true });
  assert.deepEqual(JSON.parse(calls[5].body), { code: "12345" });
  assert.deepEqual(JSON.parse(calls[6].body), { password: "secret-2fa" });
});

test("savePushToken va removePushToken so'rovlari to'g'ri endpointga ketadi", async () => {
  const { calls } = setup([reply(200, { ok: true }), reply(200, { ok: true })]);
  await savePushToken("fcm-abc-123");
  await removePushToken("fcm-abc-123");
  assert.deepEqual(
    calls.map((c) => `${c.method} ${c.url.replace("https://example.test", "")}`),
    ["POST /pub/me/push", "DELETE /pub/me/push"],
  );
  assert.deepEqual(JSON.parse(calls[0].body), { token: "fcm-abc-123", platform: "android" });
  assert.deepEqual(JSON.parse(calls[1].body), { token: "fcm-abc-123" });
});

test("getPlans: /pub/plans ga so'rov yuboradi", async () => {
  const { calls } = setup([reply(200, { days: 30, prices: { pro: 50000, max: 120000 }, week: { pro: 15000, max: 35000 } })]);
  const res = await getPlans();
  assert.equal(calls[0].url, "https://example.test/pub/plans");
  assert.equal(res.prices.pro, 50000);
});

test("shaxsiy chat endpointlari to'g'ri manzil va tanaga ketadi", async () => {
  const { calls } = setup([
    reply(200, { items: [] }),
    reply(200, { chats: [], unreadTotal: 0 }),
    reply(200, { peer: { chatId: 7 }, messages: [], peerReadId: 0 }),
    reply(201, { message: { id: 1 } }),
  ]);
  await searchChatUsers("ali");
  await getDirectChats();
  await getDirectChat(7, 15);
  await sendDirectMessage(7, "Salom");
  assert.deepEqual(
    calls.map((c) => `${c.method} ${c.url.replace("https://example.test", "")}`),
    ["GET /pub/me/chats/search?q=ali", "GET /pub/me/chats", "GET /pub/me/chats/7?after=15", "POST /pub/me/chats/7"],
  );
  assert.deepEqual(JSON.parse(calls[3].body), { text: "Salom" });
  const up = chatVoiceUpload(7, 4200);
  assert.equal(up.url, "https://example.test/pub/me/chats/7/voice");
  assert.equal(up.headers["x-duration-ms"], "4200");
  assert.equal(chatVoiceSource(99).uri, "https://example.test/pub/me/chats/audio/99");
});

test("tokensiz so'rovdagi blocked (kirish ekrani) — onBlocked chaqirilmaydi, xato matni qaytadi", async () => {
  const { events } = setup([reply(403, { error: "Uzr, sizga xizmat ko'rsata olmaymiz!", code: "blocked" })]);
  await assert.rejects(requestLoginCode("@a"), (e) => e.code === "blocked" && /Uzr/.test(e.message));
  assert.deepEqual(events.blocked, []);
});

test("javob vaqtida kelmasa (timeout) — qayta urinilmaydi", async () => {
  const calls = [];
  configureApi({
    baseUrl: "https://example.test",
    getToken: () => "TOK",
    sleep: async () => {},
    fetch: (url, options) => {
      calls.push(url);
      return new Promise((_resolve, reject) => options.signal.addEventListener("abort", () => reject(new Error("aborted"))));
    },
  });
  await assert.rejects(request("GET", "/pub/me", { timeout: 20 }), (e) => e.code === "offline" && e.timedOut === true);
  assert.equal(calls.length, 1);
});
