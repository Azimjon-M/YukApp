// Kim kirgan — butun ilova uchun bitta joy (React Context). Har ekran useSession() bilan oladi:
//   status: "loading" — ochilyapti | "out" — kirish kerak | "in" — kirgan | "blocked" — bloklangan |
//           "offline" — server bilan aloqa yo'q (token bor, lekin tekshirib bo'lmadi)
//   me:     GET /pub/me javobi (chatId, name, role, profile, active, phone ...)
//   scope:  yo'nalish doirasi (serverdagi ROUTE_SCOPE) — sozlamalar matni shunga qarab yoziladi
// Ilova ochilganda: xotirada token bormi → bor bo'lsa GET /pub/me. Token 30 kun amal qiladi; eskirsa server 401 beradi
// va ilova kirish ekraniga qaytadi (api.js onAuthLost).
import { createContext, use, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { validRouteScope } from "@yuk/shared";
import { AppState, Platform } from "react-native";
import Constants from "expo-constants";
import { configureApi, getConfig, getMe } from "./api.js";
import { hintLatest, markStale } from "./appUpdate.js";
import { forgetPushToken } from "./notify.js";
import { readCache, writeCache } from "./cache.js";
import { loadToken, saveToken } from "./storage.js";

// api.js shu yerdan tokenni oladi va 401 / 403 haqida aytadi. Modul darajasida — har qanday ekran so'rov yuborishidan oldin
const live = { token: null, onAuthLost: () => {}, onBlocked: () => {} };
// Qurilma nomi — Sozlamalar → Hisob → «📱 Qurilmalar» da ko'rinadi
const deviceName = () => {
  const c = Platform.constants ?? {};
  const model = [c.Manufacturer && c.Manufacturer !== c.Model ? c.Manufacturer : null, c.Model].filter(Boolean).join(" ");
  return (Constants.deviceName || model || "").trim().slice(0, 60) || null;
};
configureApi({
  getToken: () => live.token,
  onAuthLost: (message) => live.onAuthLost(message),
  onBlocked: (message) => live.onBlocked(message),
  // o'rnatilgan ilova versiyasi (app.json android.versionCode, yig'ishda kodga yoziladi); web'da yo'q — tekshirilmaydi
  appVersion: Platform.OS === "android" ? Number(Constants.expoConfig?.android?.versionCode) || null : null,
  onUpdate: markStale,
  onUpdateHint: hintLatest,
  deviceName: deviceName(),
});

const SessionContext = createContext(null);

export function useSession() {
  const value = use(SessionContext);
  if (!value) throw new Error("useSession() faqat <SessionProvider> ichida ishlaydi");
  return value;
}

export function SessionProvider({ children }) {
  const [state, setState] = useState({ status: "loading", me: null, error: null });
  const [config, setConfig] = useState(null);

  // Token o'chirib, kirish ekraniga (hisobdan chiqildi, o'chirildi yoki token eskirdi)
  // reason — kirish ekranida ko'rinadigan sabab (masalan, «boshqa qurilmadan kirildi — bu qurilma chiqarildi»)
  const leave = useCallback(async (reason = null) => {
    live.token = null;
    setState({ status: "out", me: null, error: typeof reason === "string" ? reason : null });
    writeCache("me", null);
    forgetPushToken();
    await saveToken(null);
  }, []);

  useEffect(() => {
    live.onAuthLost = (message) => void leave(message);
    // Token o'chirilmaydi: blokdan chiqarilsa, keyingi ochilishda o'zi kiradi (Mini App'dagidek)
    live.onBlocked = (message) => setState({ status: "blocked", me: null, error: message ?? null });
  }, [leave]);

  // Xotiradagi token bilan kirish (ilova ochilganda — holat allaqachon "loading")
  const restore = useCallback(async () => {
    const token = await loadToken();
    live.token = token;
    if (!token) {
      setState({ status: "out", me: null, error: null });
      return;
    }
    // Tezlik: oxirgi «me» keshda bo'lsa — ilova serverni kutmasdan darhol ochiladi, server javobi kelgach yangilanadi.
    // Server «401/blok» desa — onAuthLost/onBlocked baribir chiqaradi
    const cached = readCache("me");
    if (cached?.chatId) setState({ status: "in", me: cached, error: null });
    try {
      const me = await getMe();
      if (live.token !== token) return; // javob kelguncha hisobdan chiqildi
      setState({ status: "in", me, error: null });
    } catch (error) {
      // 401 — onAuthLost allaqachon «out» qildi; 403 — onBlocked «blocked» qildi
      if (error.code === "auth" || error.code === "blocked") return;
      // Aloqa yo'q, lekin kesh bor — ilova keshdagi bilan ishlayveradi (keyingi so'rovlar o'zi qayta urinadi)
      if (cached?.chatId) return;
      setState({ status: "offline", me: null, error: error.message });
    }
  }, []);

  // Har yangi «me» — keshga (keyingi ochilish uchun)
  useEffect(() => {
    if (state.status === "in" && state.me) writeCache("me", state.me);
  }, [state.status, state.me]);

  // «Qayta urinish» (aloqa yo'q ekranida)
  const connect = useCallback(() => {
    setState({ status: "loading", me: null, error: null });
    return restore();
  }, [restore]);

  useEffect(() => {
    // restore() holatni faqat await dan keyin (xotira o'qilgach) o'zgartiradi — linter buni ko'ra olmaydi
    // eslint-disable-next-line react-hooks/set-state-in-effect
    restore();
    getConfig()
      .then(setConfig)
      .catch(() => setConfig({}));
  }, [restore]);

  // Kirish tasdiqlandi (login.js): { token, me }
  const signIn = useCallback(async ({ token, me }) => {
    live.token = token;
    await saveToken(token);
    try {
      setState({ status: "in", me: me ?? (await getMe()), error: null });
    } catch (error) {
      if (error.code === "auth" || error.code === "blocked") return;
      setState({ status: "offline", me: null, error: error.message });
    }
  }, []);

  // Server yangi me qaytardi (rol, pauza, yo'nalish ...)
  const setMe = useCallback((me) => setState((s) => (s.status === "in" ? { ...s, me } : s)), []);

  // Ilovada rol yo'q (Azimjon, 2026-11-25 / 11-26): server ilovaga foydalanuvchini doim haydovchi va haydovchi filtri bilan
  // beradi (X-App-Version bo'yicha), botning roli esa me.bot da — ilova uni o'zgartirmaydi (oldin jimgina setRole qilardi)

  // Ko'rinib turgan ma'lumotni serverdan qayta olish (masalan, botda nimadir o'zgartirgan bo'lsa)
  const refreshMe = useCallback(async () => {
    const me = await getMe();
    setMe(me);
    return me;
  }, [setMe]);

  // Ilovaga qaytganda (masalan, Telegram'da obuna to'lab kelganda) hisob holati yangilanadi — obuna, pauza, filtr
  // eskirib qolmasin. Ko'pi bilan daqiqada bir marta
  const meAt = useRef(0);
  const signedIn = state.status === "in";
  useEffect(() => {
    if (!signedIn) return undefined;
    const sub = AppState.addEventListener("change", (next) => {
      if (next !== "active" || Date.now() - meAt.current < 60_000) return;
      meAt.current = Date.now();
      refreshMe().catch(() => {});
    });
    return () => sub.remove();
  }, [signedIn, refreshMe]);

  const value = useMemo(
    () => ({
      ...state,
      config,
      scope: validRouteScope(config?.scope),
      botUsername: config?.botUsername ?? "Yuk_Ekspert_agent",
      connect,
      signIn,
      setMe,
      refreshMe,
      leave,
    }),
    [state, config, connect, signIn, setMe, refreshMe, leave],
  );
  return <SessionContext value={value}>{children}</SessionContext>;
}
