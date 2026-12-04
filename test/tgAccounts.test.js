import { test } from "node:test";
import assert from "node:assert/strict";
import { accountError, accountStatus, accountWho, codeWhere, myScanView, qrMatrix } from "../src/tgAccounts.js";

test("accountStatus va accountError: ok, error, logged_out va terminal maslahatini tozalash", () => {
  assert.deepEqual(accountStatus({ status: "ok" }), { icon: "✅", label: "Bog'landi", problem: false, relogin: false });
  assert.equal(accountStatus({ status: "logged_out" }).relogin, true);
  assert.equal(
    accountError({ error: "Sessiya tugagan (npm run tg:login user_1). Qayta kiring: npm run tg:login user_1" }),
    "Sessiya tugagan",
  );
  assert.equal(accountWho({ firstName: "Ali", username: "ali_uz" }), "Ali @ali_uz");
});

test("codeWhere va myScanView: kod qayerga ketgani va Auto scan natijasi", () => {
  assert.match(codeWhere({ phone: "+998 90 ••• •• 67", via: "app" }), /rasmiy chatga/);
  assert.match(codeWhere({ phone: "+998 90 ••• •• 67", via: "sms" }), /SMS orqali/);
  assert.equal(myScanView({ running: true, pending: 4, trial: 1, ok: 2 }).lines[1], "📥 Hozircha 3 ta yuk guruhi topildi — ulardagi e'lonlar sizga keladi.");
  assert.match(myScanView({ running: false, checked: 10, trial: 0, ok: 0 }).lines[0], /yuk guruhi topilmadi/);
});

test("qrMatrix: tg://login havolasidan kvadrat matritsa yasaladi", () => {
  assert.equal(qrMatrix(null), null);
  const qr = qrMatrix("tg://login?token=AQIDBA");
  assert.ok(qr.size >= 21);
  assert.equal(qr.rows.length, qr.size);
  assert.equal(qr.rows[0].length, qr.size);
});
