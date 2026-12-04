// Sozlamalar → «👤 Hisob sozlamalari»: kim kirgan, obuna, telefon; qurilmalar (ko'pi bilan 2 ta) va hisobdan chiqish.
// Hisobni butunlay o'chirish ilovada yo'q — faqat botdagi Mini App sozlamalaridan qilinadi.
import { useCallback, useEffect, useState } from "react";
import { Alert, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import Constants from "expo-constants";
import { formatContactPhone } from "@yuk/shared";
import { API_URL, PROD_API_URL, getDevices, removeDevice, signOut } from "../../../api.js";
import { deviceWhen } from "../../../components/AuthParts.js";
import { Row, Section, settingsStyles, usePullRefresh, useRunner } from "../../../components/settingsUi.js";
import { planStatus } from "../../../plans.js";
import { useSession } from "../../../session.js";
import { colors, space, themed } from "../../../theme.js";
import { Button, Hint } from "../../../ui.js";

export default function AccountSettingsScreen() {
  const { me, botUsername, refreshMe, leave } = useSession();
  const { busy, run } = useRunner();
  const [devices, setDevices] = useState(null); // { max, devices } | null
  const [devicesFailed, setDevicesFailed] = useState(false);
  const loadDevices = useCallback(
    () =>
      getDevices().then(
        (next) => {
          setDevices(next);
          setDevicesFailed(false);
        },
        () => setDevicesFailed(true),
      ),
    [],
  );
  useEffect(() => {
    loadDevices();
  }, [loadDevices]);
  const { refreshing, onRefresh } = usePullRefresh(async () => {
    await Promise.all([refreshMe(), loadDevices()]);
  });

  // Ilovadan chiqish — faqat shu qurilma (server uni ro'yxatdan chiqaradi, joy bo'shaydi). Botga tegmaydi
  // (Azimjon, 2026-11-26: «bot masalalari ilovaga aralashmasin»)
  const askSignOut = () =>
    Alert.alert("Hisobdan chiqasizmi?", "Faqat shu qurilmadan chiqasiz. Bot ishlashda davom etadi.", [
      { text: "Bekor qilish", style: "cancel" },
      { text: "Chiqish", style: "destructive", onPress: () => run("signout", async () => {
        await signOut().catch(() => {});
        await leave();
      }) },
    ]);

  const askRemove = (device) =>
    Alert.alert("Qurilmani chiqarasizmi?", `«${device.name}» dagi ilova hisobdan chiqadi.`, [
      { text: "Bekor qilish", style: "cancel" },
      { text: "Chiqarish", style: "destructive", onPress: () => run(`device:${device.id}`, async () => setDevices(await removeDevice(device.id))) },
    ]);

  const sub = planStatus(me);

  return (
    <ScrollView
      style={settingsStyles.page}
      contentContainerStyle={settingsStyles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[colors.accent]} />}
    >
      <Section title="👤 Hisob">
        <Text style={styles.name}>{me.name || "Ismsiz"}</Text>
        {me.username ? <Hint>@{me.username}</Hint> : null}
        <Row icon="📱" label="Telefon" value={me.phone ? formatContactPhone(me.phone) : "ulashilmagan (botda /raqam)"} />
      </Section>

      <Section title="⭐ Obuna">
        <View style={styles.planHead}>
          <Text style={styles.planName}>{sub.typeLabel}</Text>
          <View style={[styles.planBadge, sub.paid && styles.planBadgePaid]}>
            <Text style={[styles.planBadgeText, sub.paid && styles.planBadgeTextPaid]}>
              {sub.unlimited ? "∞ Cheksiz" : `${sub.periodShort} · ${sub.remainingShort}`}
            </Text>
          </View>
        </View>
        <Row icon="📌" label="Obuna turi" value={sub.typeLabel} />
        <Row icon="🗓️" label="Muddat turi" value={sub.periodLabel} />
        <Row icon="⏳" label="Qolgan muddat" value={sub.remainingShort} />
        {!sub.unlimited ? <Row icon="📅" label="Tugash sanasi" value={sub.untilText} /> : null}
        <Button title="⭐ Tariflar va obunani yangilash" kind="secondary" onPress={() => router.navigate("/obuna")} />
      </Section>

      <Section title={`📱 Qurilmalar (ko'pi bilan ${devices?.max ?? 2} ta)`}>
        {devices?.devices?.length ? (
          devices.devices.map((device) => (
            <View key={device.id} style={styles.device}>
              <View style={styles.deviceInfo}>
                <Text style={settingsStyles.rowText}>
                  {device.name}
                  {device.current ? " · shu qurilma" : ""}
                </Text>
                <Hint>Oxirgi marta: {deviceWhen(device.seenAt)}</Hint>
              </View>
              {!device.current ? (
                <Button
                  title="Chiqarish"
                  kind="secondary"
                  style={styles.deviceButton}
                  busy={busy === `device:${device.id}`}
                  disabled={busy != null}
                  onPress={() => askRemove(device)}
                />
              ) : null}
            </View>
          ))
        ) : (
          <Hint>{devices ? "Ro'yxat bo'sh." : devicesFailed ? "Ro'yxat olinmadi — pastga tortib yangilang." : "Yuklanmoqda…"}</Hint>
        )}
        <Hint>Bir hisob ko'pi bilan {devices?.max ?? 2} ta qurilmada ochiladi. Yana kirilsa — bittasini chiqarish so'raladi.</Hint>
      </Section>

      <Button title="🚪 Hisobdan chiqish" kind="secondary" onPress={askSignOut} busy={busy === "signout"} disabled={busy != null} />

      <Hint style={settingsStyles.footer}>
        Yuk Ekspert {Constants.expoConfig?.version ?? ""} · @{botUsername}
        {API_URL !== PROD_API_URL ? `\n🧪 Sinov server: ${API_URL}` : ""}
      </Hint>
    </ScrollView>
  );
}

const styles = themed(() =>
  StyleSheet.create({
  name: { fontSize: 20, fontWeight: "800", color: colors.text },
  planHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space.sm },
  planName: { fontSize: 18, fontWeight: "800", color: colors.text },
  planBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.line },
  planBadgePaid: { backgroundColor: colors.soft, borderColor: colors.accent },
  planBadgeText: { fontSize: 12.5, fontWeight: "700", color: colors.hint },
  planBadgeTextPaid: { color: colors.accent },
  device: { flexDirection: "row", alignItems: "center", gap: space.md },
  deviceInfo: { flex: 1, gap: 2 },
  deviceButton: { paddingHorizontal: space.md },
  }),
);
