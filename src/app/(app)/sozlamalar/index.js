// Sozlamalar → «🔔 Bildirishnoma»:
//   • «🔔 E'lonlar kelishi» — botda yuborishni to'xtatuvchi 1 ta «⏸ Botga pauza berish» tugmasi (doim active=false yuboradi —
//     bot boshqa telefonda bo'lsa ham hech qachon tasodifan davom ettirib yubormaydi / konflikt chiqmaydi).
//   • «📲 Telefonga bildirishnoma» — yoqish/o'chirish chekboxi (yoqilsa FCM token ulanadi, o'chirilsa server va Firebase'dan o'chiriladi).
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, AppState, Linking, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Switch, Text, View } from "react-native";
import { router } from "expo-router";
import { profileRows, routeChosen, routeLabel, sortedReady } from "@yuk/shared";
import { setActive } from "../../../api.js";
import { Row, Section, settingsStyles, usePullRefresh, useRunner } from "../../../components/settingsUi.js";
import { batteryLimited, freeBattery, isNotifyEnabled, permission, setNotifyEnabled } from "../../../notify.js";
import { useSession } from "../../../session.js";
import { colors, radius, space, themed } from "../../../theme.js";
import { toast } from "../../../toast.js";
import { Button, Hint } from "../../../ui.js";

export default function AdSettingsScreen() {
  const { me, scope, botUsername, setMe, refreshMe } = useSession();
  const { busy, run } = useRunner();
  const { refreshing, onRefresh } = usePullRefresh(refreshMe);
  const role = me.role;
  const profile = me.profile;
  const driver = role === "haydovchi";
  const openBot = () => Linking.openURL(`https://t.me/${botUsername}`).catch(() => {});

  // Bot — boshqa qurilmada bo'lishi mumkin: shuning uchun bu tugma FAQAT pauza (active: false) yuboradi — hech qachon
  // qayta yoqib yubormaydi (davom ettirish botning o'zidan)
  const bot = me.bot ?? { role: me.role, active: me.active };
  const pauseBot = () =>
    run("active", async () => {
      setMe(await setActive(false));
      toast("⏸ Bot pauzaga qo'yildi");
    });

  const rows = profile ? profileRows(profile, scope, role, { web: true }) : [];

  return (
    <ScrollView
      style={settingsStyles.page}
      contentContainerStyle={settingsStyles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[colors.accent]} />}
    >
      <Section title="🔔 E'lonlar kelishi">
        {bot.role ? (
          <View style={styles.botBox}>
            <Text style={settingsStyles.rowText}>
              {bot.active
                ? bot.role === "haydovchi"
                  ? "🤖 Botda faol — mos e'lonlar Telegram'ga keladi"
                  : "🤖 Botda faol (yuk beruvchi — bo'sh mashinalar)"
                : "⏸ Bot pauzada — Telegram'ga yubormaydi"}
            </Text>
            <Button
              title="⏸ Botga pauza berish"
              kind="secondary"
              busy={busy === "active"}
              disabled={busy != null}
              onPress={pauseBot}
            />
            <Hint>Bot boshqa qurilmada bo'lsa ham xavfsiz to'xtatadi (qayta yoqish — faqat botning o'zidan).</Hint>
          </View>
        ) : (
          <View style={styles.botBox}>
            <Text style={settingsStyles.rowText}>🤖 Botda ro'yxatdan o'tmagansiz — Telegram'ga yuk kelmaydi.</Text>
            <Hint>Botga ham kelsin desangiz — botda haydovchini tanlang.</Hint>
            <Button title="✈️ Botni ochish" kind="secondary" onPress={openBot} />
          </View>
        )}
      </Section>

      {Platform.OS === "android" ? <PushSection /> : null}

      {!driver ? (
        <Section title="📦 Kerakli mashina">
          {rows.length ? (
            rows.map((row) => <Row key={row.id} icon={row.icon} label={row.label} value={row.value} />)
          ) : (
            <Hint>Kiritilmagan — bo'sh mashinalarning hammasi ko'rsatiladi.</Hint>
          )}
          <Button title="✏️ Botda o'zgartirish" kind="secondary" onPress={openBot} />
        </Section>
      ) : null}

      {driver && profile && sortedReady(profile) ? (
        <Section title="🧭 Yo'nalish">
          <Text style={settingsStyles.rowText}>{routeChosen(profile) ? routeLabel(profile) : "Tanlanmagan"}</Text>
          <Button title="O'zgartirish" kind="secondary" onPress={() => router.push("/yonalish")} />
        </Section>
      ) : null}
    </ScrollView>
  );
}

// «📲 Telefonga bildirishnoma»: o'chirib/yoqadigan chekbox; yoqilganda batareya tejash bo'lsa — ruxsat tugmasi ham chiqadi
function PushSection() {
  const [state, setState] = useState(null); // { granted, enabled, limited }
  const [busy, setBusy] = useState(false);

  const check = useCallback(async () => {
    const [p, enabled, limited] = await Promise.all([permission(), isNotifyEnabled(), batteryLimited()]);
    setState({ granted: p.granted, enabled, limited });
  }, []);

  useEffect(() => {
    const first = setTimeout(check, 0);
    const sub = AppState.addEventListener("change", (next) => next === "active" && check());
    return () => {
      clearTimeout(first);
      sub.remove();
    };
  }, [check]);

  if (!state) return null;
  const on = state.granted && state.enabled;

  const toggle = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const next = await setNotifyEnabled(!on);
      await check();
      if (!on && next) toast("🔔 Telefonga bildirishnoma yoqildi");
      else if (on) toast("🔕 Telefonga bildirishnoma o'chirildi");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Section title="📲 Telefonga bildirishnoma">
      {/* O'ngga sursa — yashil (yoqilgan), chapga — kulrang (o'chirilgan); qatorning o'ziga bosilsa ham almashadi */}
      <Pressable
        role="switch"
        aria-checked={on}
        disabled={busy}
        onPress={toggle}
        style={({ pressed }) => [styles.pushRow, on && styles.pushRowOn, pressed && styles.pushRowPressed]}
      >
        <View style={[styles.pushIcon, on && styles.pushIconOn]}>
          <Text style={styles.pushIconText}>{on ? "🔔" : "🔕"}</Text>
        </View>
        <View style={styles.pushTexts}>
          <Text style={styles.pushTitle}>Bildirishnoma</Text>
          <Text style={[styles.pushSub, on && styles.pushSubOn]}>
            {on ? "Yoqilgan — ilova yopiq bo'lsa ham xabar keladi" : "O'chirilgan — telefonga xabar kelmaydi"}
          </Text>
        </View>
        {busy ? <ActivityIndicator size="small" color={on ? colors.ok : colors.hint} /> : null}
        <Switch
          value={on}
          onValueChange={toggle}
          disabled={busy}
          trackColor={{ false: "#b8bec6", true: colors.ok }}
          thumbColor="#ffffff"
          style={styles.pushSwitch}
        />
      </Pressable>
      {on ? (
        <>
          <Text style={settingsStyles.rowText}>{state.limited ? "🔋 Batareya tejash ilovani to'xtatishi mumkin — xabar kechikadi" : "🔋 Batareya tejash to'xtatmaydi"}</Text>
          {state.limited ? <Button title="🔋 Ruxsat berish" onPress={() => freeBattery().then(check)} /> : null}
          <Hint>Infinix, Tecno, Xiaomi telefonlarida ilova sozlamalarida «Avtoishga tushirish» (Auto-start) ni ham yoqing.</Hint>
          <Button title="Ilova sozlamalari" kind="secondary" onPress={() => Linking.openSettings().catch(() => {})} />
        </>
      ) : null}
    </Section>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    botBox: { gap: space.sm },
    pushRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: space.md,
      padding: space.md,
      borderRadius: radius,
      borderWidth: 1,
      borderColor: colors.line,
      backgroundColor: colors.bg,
    },
    pushRowOn: { borderColor: colors.ok },
    pushRowPressed: { opacity: 0.85 },
    pushIcon: { width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center", backgroundColor: colors.line },
    pushIconOn: { backgroundColor: colors.ok },
    pushIconText: { fontSize: 20 },
    pushTexts: { flex: 1, gap: 2 },
    pushTitle: { fontSize: 16, fontWeight: "700", color: colors.text },
    pushSub: { fontSize: 13, lineHeight: 18, color: colors.hint },
    pushSubOn: { color: colors.ok, fontWeight: "600" },
    pushSwitch: { transform: [{ scaleX: 1.15 }, { scaleY: 1.15 }] },
  }),
);
