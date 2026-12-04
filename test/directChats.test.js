import assert from "node:assert/strict";
import { test } from "node:test";
import {
  cleanUsernameQuery,
  formatChatListTime,
  mergeDirectMessages,
  peerInitial,
  peerTitle,
} from "../src/directChats.js";

test("cleanUsernameQuery va peer ko'rinishi", () => {
  assert.equal(cleanUsernameQuery("  @@Ali_99 "), "ali_99");
  assert.equal(cleanUsernameQuery("@"), "");
  assert.equal(peerTitle({ name: "Azimjon", username: "azim" }), "Azimjon");
  assert.equal(peerTitle({ name: "", username: "@azim" }), "@azim");
  assert.equal(peerInitial({ name: "bobur" }), "B");
  assert.equal(peerInitial({ name: "", username: "@ali" }), "A");
});

test("formatChatListTime: bugun soat:daqiqa, oldingi kun dd.mm", () => {
  const now = new Date(2026, 11, 2, 14, 30).getTime();
  const earlierToday = new Date(2026, 11, 2, 9, 5).getTime();
  const prevDay = new Date(2026, 10, 29, 18, 0).getTime();
  assert.match(formatChatListTime(earlierToday, now), /09:05/);
  assert.equal(formatChatListTime(prevDay, now), "29.11");
});

test("mergeDirectMessages: tartiblaydi, takrorlarni oladi va peerReadId bo'yicha o'qilgan deb belgilaydi", () => {
  const list = mergeDirectMessages(
    [
      { id: 1, from: "me", text: "Salom", read: false, at: 100 },
      { id: 2, from: "them", text: "Vaalaykum", read: true, at: 200 },
    ],
    [
      { id: 2, from: "them", text: "Vaalaykum", read: true, at: 200 },
      { id: 3, from: "me", text: "Yuk bormi?", read: false, at: 300 },
    ],
    1,
  );
  assert.deepEqual(
    list.map((m) => [m.id, m.read]),
    [
      [1, true],
      [2, true],
      [3, false],
    ],
  );
});
