// Telefonga bildirishnoma (expo-notifications). Ilova yopiq bo'lsa ham server FCM orqali yuboradi: «📍 Qayerdan → Qayerga»,
// matnida e'lon, pastida «📞 Qo'ng'iroq qilish» tugmasi (raqam bo'lsa). Bosilsa — ilova «📋 Yuklar» da ochiladi.
// Ruxsat qachon so'ralishi — notifyAsk.js, so'rash oynasi — components/NotifyPrompt.js.
// Android 13+: ruxsat oynasi kanal yaratilmaguncha chiqmaydi — shuning uchun avval setup().
import { useEffect } from "react";
import { Linking, Platform } from "react-native";
import * as Battery from "expo-battery";
import Constants from "expo-constants";
import * as IntentLauncher from "expo-intent-launcher";
import * as Notifications from "expo-notifications";
import { router } from "expo-router";
import { removePushToken, savePushToken } from "./api.js";
import { setOpenPost } from "./openPost.js";
import { loadValue, saveValue } from "./storage.js";

const NOTIFY_ENABLED_KEY = "yuk_notify_enabled"; // "0" — Sozlamalardan ataylab o'chirilgan; "1"/null — yoqilgan (ruxsat bo'lsa)

const native = Platform.OS === "android";
export const CHANNEL = "yuklar"; // server FCM xabarida channelId shu bo'lsin
export const CHAT_CHANNEL = "chat"; // shaxsiy chat bildirishnomalari kanali
export const CATEGORY = "yuk"; // server categoryId shu bo'lsin (tugmalar)
const CALL = "call";

// Ilova ochiq turganda tizim xabari chiqmaydi — lenta o'zi ko'rsatadi
Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: false, shouldShowList: false, shouldPlaySound: false, shouldSetBadge: false }),
});

let ready = null;
export function setup() {
  if (!native) return Promise.resolve();
  ready ??= Promise.all([
    Notifications.setNotificationChannelAsync(CHANNEL, {
      name: "Yangi yuklar",
      description: "Filtringizga mos yangi e'lonlar",
      // eslint-disable-next-line import/namespace -- enum .types faylidan «export *» bilan keladi, eslint ko'rmaydi
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 250, 150, 250],
      lightColor: "#2481cc",
    }),
    Notifications.setNotificationChannelAsync(CHAT_CHANNEL, {
      name: "Shaxsiy chatlar",
      description: "Foydalanuvchilardan kelgan xabarlar",
      // eslint-disable-next-line import/namespace
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 250, 150, 250],
      lightColor: "#2481cc",
    }),
    Notifications.setNotificationCategoryAsync(CATEGORY, [
      { identifier: CALL, buttonTitle: "📞 Qo'ng'iroq qilish", options: { opensAppToForeground: true } },
    ]),
  ]).catch(() => {
    ready = null;
  });
  return ready;
}

// { granted, canAskAgain }
export async function permission() {
  if (!native) return { granted: false, canAskAgain: false };
  try {
    const { granted, canAskAgain } = await Notifications.getPermissionsAsync();
    return { granted, canAskAgain };
  } catch {
    return { granted: false, canAskAgain: false };
  }
}

// «🔔 Yoqish»: tizim oynasi; ikki marta rad etilgan bo'lsa Android oynani boshqa ko'rsatmaydi — telefon sozlamalari ochiladi
export async function enable() {
  if (!native) return false;
  await setup();
  const now = await permission();
  if (now.granted) return true;
  if (!now.canAskAgain) {
    Linking.openSettings().catch(() => {});
    return false;
  }
  try {
    const { granted } = await Notifications.requestPermissionsAsync();
    if (granted) registerToken();
    return granted;
  } catch {
    return false;
  }
}

// Batareya tejash rejimi ilovani fonda uxlatadimi (true — cheklangan: bildirishnoma kech keladi yoki kelmaydi).
// Bildirishnoma FCM orqali keladi — ilova fonda o'zi ishlamaydi, shuning uchun ruxsat batareyaga deyarli ta'sir qilmaydi
export async function batteryLimited() {
  if (!native) return false;
  try {
    return await Battery.isBatteryOptimizationEnabledAsync();
  } catch {
    return false;
  }
}

// «Ruxsat berish»: Android'ning «Batareya tejashni e'tiborsiz qoldirish» oynasi; ochilmasa — umumiy ro'yxat
export async function freeBattery() {
  if (!native) return;
  const pkg = Constants.expoConfig?.android?.package ?? "uz.gtpro.yukekspert";
  try {
    await IntentLauncher.startActivityAsync(IntentLauncher.ActivityAction.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, { data: `package:${pkg}` });
  } catch {
    await IntentLauncher.startActivityAsync(IntentLauncher.ActivityAction.IGNORE_BATTERY_OPTIMIZATION_SETTINGS).catch(() => {});
  }
}

export async function isNotifyEnabled() {
  return (await loadValue(NOTIFY_ENABLED_KEY)) !== "0";
}

// Sozlamalardagi bildirishnoma chekboxi: yoqilganda ruxsat so'raladi va FCM token yoziladi;
// o'chirilganda telefon tokeni ham serverdan, ham Firebase'dan o'chiriladi (telefonga xabar kelmaydi)
export async function setNotifyEnabled(on) {
  if (on) {
    if (!native) return false;
    const granted = await enable();
    if (!granted) return false;
    await saveValue(NOTIFY_ENABLED_KEY, "1");
    await registerToken();
    return true;
  }
  await saveValue(NOTIFY_ENABLED_KEY, "0");
  if (!native) return false;
  const current = await Notifications.getDevicePushTokenAsync().catch(() => null);
  await removePushToken(current?.data ? String(current.data) : null).catch(() => {});
  await Notifications.unregisterForNotificationsAsync().catch(() => {});
  return false;
}

// Hisobdan chiqildi (o'zi chiqdi yoki boshqa qurilmadan chiqarildi): telefon tokeni bekor qilinadi — bu telefonga
// eski hisobning e'lonlari kelmasin. Qayta kirganda registerToken yangisini oladi
export function forgetPushToken() {
  if (!native) return;
  Notifications.unregisterForNotificationsAsync().catch(() => {});
}

// Token serverga (har ochilishda — token almashib qolishi mumkin). google-services.json siz yig'ilgan APK da token yo'q — indamaymiz
export async function registerToken() {
  if (!native) return;
  if (!(await isNotifyEnabled())) return;
  try {
    await setup();
    const { data } = await Notifications.getDevicePushTokenAsync();
    if (data) await savePushToken(String(data));
  } catch {
    // FCM sozlanmagan / server hali qabul qilmaydi (404) / aloqa yo'q — keyingi ochilishda yana
  }
}

// Bildirishnoma bosildi: «📞» — qo'ng'iroq oynasi, o'zi — «📋 Yuklar». Ilova yopiq turganda bosilgani ham (birinchi ochilish)
function handle(response) {
  if (!response) return;
  const data = response.notification.request.content.data ?? {};
  const phone = typeof data.phone === "string" ? data.phone.replace(/[^\d+]/g, "") : "";
  if (response.actionIdentifier === CALL && phone) {
    Linking.openURL(`tel:${phone}`).catch(() => {});
    Notifications.dismissNotificationAsync(response.notification.request.identifier).catch(() => {});
    return;
  }
  // «📲 Yuk Ekspert yangilandi» (server push.js releaseMessage) — ilova ochildi, UpdateGate o'zi tekshiradi
  if (data.type === "update") return;
  // Shaxsiy chat xabari — o'sha foydalanuvchi bilan chatga ochiladi
  if (data.type === "chat" && data.peerId) {
    router.navigate({
      pathname: "/chat/[id]",
      params: { id: String(data.peerId), name: String(data.name ?? ""), username: String(data.username ?? "") },
    });
    return;
  }
  // lenta shu e'lonni topib, tepaga olib keladi (openPost.js). data.item — e'lonning o'zi: serverni kutmasdan darhol ko'rinadi
  setOpenPost(data.postId, data.item);
  router.navigate("/");
}

export function useNotifications(signedIn) {
  useEffect(() => {
    if (!native || !signedIn) return undefined;
    setup();
    permission().then((p) => p.granted && registerToken());
    Notifications.getLastNotificationResponseAsync()
      .then((last) => {
        handle(last);
        return Notifications.clearLastNotificationResponseAsync();
      })
      .catch(() => {});
    const tap = Notifications.addNotificationResponseReceivedListener(handle);
    const rotate = Notifications.addPushTokenListener(({ data }) => {
      if (!data) return;
      isNotifyEnabled().then((on) => on && savePushToken(String(data)).catch(() => {}));
    });
    return () => {
      tap.remove();
      rotate.remove();
    };
  }, [signedIn]);
}
