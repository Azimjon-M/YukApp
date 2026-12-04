// Saidbar surish ishoralari (SideMenu.js):
//   • Yopiq holatda: ekranning chap 50% qismidan o'ngga surilsa ochiladi
//   • Ochiq holatda: ekranning o'ng 50% qismidan chapga surilsa yopiladi

const MIN_DX = 14;
const HORIZONTAL_RATIO = 1.4;
const clamp01 = (value) => Math.min(1, Math.max(0, value));

export function shouldStartOpenSwipe({ visible, x0, dx, dy, width }) {
  if (visible || !(width > 0)) return false;
  if (x0 > width * 0.5) return false;
  return dx > MIN_DX && dx > Math.abs(dy) * HORIZONTAL_RATIO;
}

export function shouldStartCloseSwipe({ visible, x0, dx, dy, width }) {
  if (!visible || !(width > 0)) return false;
  if (x0 < width * 0.5) return false;
  return dx < -MIN_DX && Math.abs(dx) > Math.abs(dy) * HORIZONTAL_RATIO;
}

export const openProgress = (dx, panelWidth) => (panelWidth > 0 ? clamp01(dx / panelWidth) : 0);
export const closeProgress = (dx, panelWidth) => (panelWidth > 0 ? clamp01(1 + dx / panelWidth) : 1);

export function shouldFinishOpen(dx, vx, panelWidth) {
  return dx >= panelWidth * 0.28 || (dx >= 18 && vx >= 0.35);
}

export function shouldFinishClose(dx, vx, panelWidth) {
  return dx <= -panelWidth * 0.25 || (dx <= -18 && vx <= -0.35);
}
