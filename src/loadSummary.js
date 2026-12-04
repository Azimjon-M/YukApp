// Ixcham akkordeon e'lon kartochkasi uchun sarlavha, qisqa matn va vaqt (LoadCard.js)
import { cargoText, phoneText, placeText, priceText, truckPlaceText, truckVehicleText, vehicleText } from "@yuk/shared";

const pad = (n) => String(n).padStart(2, "0");

export function shortTimeText(ts) {
  if (ts == null) return "";
  const d = new Date(ts);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function compactText(text) {
  return String(text ?? "")
    .split(/\r?\n/)
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .join(" · ");
}

const hasPlace = (load, side) => Boolean(load?.[`${side}City`] || load?.[`${side}Region`] || load?.[`${side}Country`]);

export function collapsedLoadView(item, { isTruck = false } = {}) {
  const load = item?.load ?? {};
  const post = item?.post ?? {};
  const phones = (load.phones ?? []).map(phoneText);
  const source = post.source?.startsWith("@") ? post.source : null;
  const mediaPrefix = post.media === "round" ? "📹 " : post.media ? "🎤 " : "";

  const routeKnown = isTruck || hasPlace(load, "from") || hasPlace(load, "to");
  let routeFrom = null;
  let routeTo = null;
  let fallbackTitle = null;
  let preview = null;

  if (routeKnown) {
    routeFrom = isTruck ? truckPlaceText(load, "from") : placeText(load, "from");
    routeTo = isTruck ? truckPlaceText(load, "to") : placeText(load, "to");
    if (post.text) {
      preview = `${mediaPrefix}${compactText(post.text)}`;
    } else if (isTruck) {
      preview = [
        truckVehicleText(load),
        load.price != null || load.negotiable ? priceText(load) : null,
        load.when,
        load.note,
      ]
        .filter(Boolean)
        .join(" · ");
    } else {
      preview = [cargoText(load), vehicleText(load), priceText(load), load.when, load.note].filter(Boolean).join(" · ");
    }
  } else {
    const lines = String(post.text ?? "")
      .split(/\r?\n/)
      .map((line) => line.replace(/\s+/g, " ").trim())
      .filter(Boolean);
    if (lines.length === 1 && lines[0].length > 40) {
      fallbackTitle = `${mediaPrefix}${isTruck ? "Bo'sh mashina" : "Yuk e'loni"}`;
      preview = lines[0];
    } else if (lines.length > 1) {
      fallbackTitle = `${mediaPrefix}${lines[0]}`;
      preview = lines.slice(1).join(" · ");
    } else {
      fallbackTitle = `${mediaPrefix}${lines[0] || (isTruck ? "Bo'sh mashina" : "Yuk e'loni")}`;
      preview = null;
    }
  }

  return {
    routeKnown,
    routeFrom,
    routeTo,
    fallbackTitle,
    preview: preview || null,
    phones,
    primaryPhone: phones[0] ?? null,
    extraPhones: Math.max(0, phones.length - 1),
    source,
    time: shortTimeText(post.postedAt),
  };
}
