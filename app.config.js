// app.json ustiga ikki ixtiyoriy fayl ulanadi — ikkalasi ham git'ga kirmaydi (.gitignore), fayl yo'q bo'lsa ilova baribir yig'iladi:
//   google-services.json — Firebase (bildirishnoma tokeni); yo'q bo'lsa bildirishnoma bo'lmaydi
//   keys/guard.json      — qurilmalar serveri (apps.gtpro.uz) kalitlari {appId, appKey, publicKey, baseUrl};
//                          yo'q bo'lsa qurilma nazorati (src/guard.js) o'chiq turadi
const fs = require("node:fs");
const path = require("node:path");

module.exports = ({ config }) => {
  let out = config;
  const firebase = path.resolve("google-services.json"); // expo loyiha ildizidan ishga tushadi
  if (fs.existsSync(firebase)) out = { ...out, android: { ...out.android, googleServicesFile: "./google-services.json" } };
  const guard = path.resolve("keys", "guard.json");
  if (fs.existsSync(guard)) {
    try {
      out = { ...out, extra: { ...out.extra, guard: JSON.parse(fs.readFileSync(guard, "utf8")) } };
    } catch {
      // buzilgan fayl — nazoratsiz yig'iladi
    }
  }
  return out;
};
