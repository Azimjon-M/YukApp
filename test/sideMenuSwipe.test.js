import { test } from "node:test";
import assert from "node:assert/strict";
import {
  closeProgress,
  openProgress,
  shouldFinishClose,
  shouldFinishOpen,
  shouldStartCloseSwipe,
  shouldStartOpenSwipe,
} from "../src/sideMenuSwipe.js";

test("shouldStartOpenSwipe: faqat chap 50% dan o'ngga gorizontal surilganda", () => {
  const w = 400;
  assert.equal(shouldStartOpenSwipe({ visible: false, x0: 120, dx: 25, dy: 4, width: w }), true);
  assert.equal(shouldStartOpenSwipe({ visible: false, x0: 200, dx: 25, dy: 4, width: w }), true);
  assert.equal(shouldStartOpenSwipe({ visible: false, x0: 240, dx: 25, dy: 4, width: w }), false, "o'ng 50% dan ochilmaydi");
  assert.equal(shouldStartOpenSwipe({ visible: false, x0: 120, dx: 10, dy: 2, width: w }), false, "juda qisqa harakat");
  assert.equal(shouldStartOpenSwipe({ visible: false, x0: 120, dx: 25, dy: 30, width: w }), false, "vertikal scroll");
  assert.equal(shouldStartOpenSwipe({ visible: true, x0: 120, dx: 25, dy: 4, width: w }), false);
});

test("shouldStartCloseSwipe: faqat o'ng 50% dan chapga gorizontal surilganda", () => {
  const w = 400;
  assert.equal(shouldStartCloseSwipe({ visible: true, x0: 200, dx: -25, dy: 4, width: w }), true);
  assert.equal(shouldStartCloseSwipe({ visible: true, x0: 320, dx: -25, dy: 4, width: w }), true);
  assert.equal(shouldStartCloseSwipe({ visible: true, x0: 140, dx: -25, dy: 4, width: w }), false, "chap 50% dan emas");
  assert.equal(shouldStartCloseSwipe({ visible: false, x0: 320, dx: -25, dy: 4, width: w }), false);
});

test("openProgress / closeProgress / shouldFinishOpen / shouldFinishClose", () => {
  assert.equal(openProgress(160, 320), 0.5);
  assert.equal(openProgress(-20, 320), 0);
  assert.equal(closeProgress(-160, 320), 0.5);
  assert.equal(closeProgress(20, 320), 1);

  assert.equal(shouldFinishOpen(100, 0.1, 320), true);
  assert.equal(shouldFinishOpen(40, 0.5, 320), true);
  assert.equal(shouldFinishOpen(40, 0.1, 320), false);

  assert.equal(shouldFinishClose(-90, -0.1, 320), true);
  assert.equal(shouldFinishClose(-30, -0.5, 320), true);
  assert.equal(shouldFinishClose(-30, -0.1, 320), false);
});
