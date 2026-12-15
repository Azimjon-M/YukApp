// Server imzosini tekshirish: ECDSA P-256 + SHA-256 (serverda Node `crypto.sign("sha256", …)`, DER ko'rinishida).
// React Native'da tayyor kripto yo'q, shuning uchun sof JavaScript kutubxona (@noble/curves) ishlatiladi.
// Kutubxona tashqaridan beriladi (lib = { p256, sha256 }): guard.js uni try/catch ichida yuklaydi — yuklanmasa ilova
// yiqilmaydi, faqat imzo tekshirilmaydi (ya'ni ban qo'llanmaydi), testlar esa to'g'ridan-to'g'ri import qiladi.

const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
export function base64ToBytes(text) {
  const clean = String(text).replace(/[^A-Za-z0-9+/]/g, "");
  const out = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let bits = 0;
  let acc = 0;
  let at = 0;
  for (const ch of clean) {
    acc = (acc << 6) | B64.indexOf(ch);
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out[at++] = (acc >> bits) & 0xff;
    }
  }
  return out.subarray(0, at);
}
export function utf8(text) {
  const out = [];
  for (const ch of String(text)) {
    const c = ch.codePointAt(0);
    if (c < 0x80) out.push(c);
    else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
    else if (c < 0x10000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    else out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
  }
  return Uint8Array.from(out);
}
export const toHex = (bytes) => Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
export const sha256Hex = (text, lib) => toHex(lib.sha256(utf8(text)));

// publicKey — X.509 SPKI (base64); P-256 uchun oxirgi 65 bayt = ochiq nuqta (04 | X | Y)
export function makeVerifier(publicKeyBase64, lib) {
  const spki = base64ToBytes(publicKeyBase64);
  const point = spki.subarray(spki.length - 65);
  return (text, signatureBase64) => {
    try {
      if (point.length !== 65 || point[0] !== 4) return false;
      return lib.p256.verify(base64ToBytes(signatureBase64), lib.sha256(utf8(text)), point, { lowS: false, format: "der" }) === true;
    } catch {
      return false;
    }
  };
}
