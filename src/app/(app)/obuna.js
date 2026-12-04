// «⭐ Obuna olish» (yon menyu): Free / Pro / Max tariflari, oylik va haftalik narxlar, shartlar hamda agentga (@YukExperti) havola.
import { useCallback, useEffect, useState } from "react";
import { Linking, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { PLANS } from "@yuk/shared";
import { getLandingHtml, getPlans } from "../../api.js";
import { Section, settingsStyles, usePullRefresh } from "../../components/settingsUi.js";
import { DEFAULT_PLANS_DATA, PLAN_FEATURES, SITE_PLANS_URL, agentBuyUrl, formatSum, parseLandingPlans, planStatus } from "../../plans.js";
import { useSession } from "../../session.js";
import { colors, radius, space, themed } from "../../theme.js";
import { Button, Hint, Segmented } from "../../ui.js";

function PlanCard({ id, currentPlan, period, info }) {
  const meta = PLANS[id];
  const isCurrent = currentPlan === id;
  const isPro = id === "pro";
  const paid = id !== "free";

  const monthPrice = paid ? formatSum(info.prices?.[id]) : null;
  const weekPrice = paid ? formatSum(info.week?.[id]) : null;
  const activePrice = !paid ? "Bepul" : period === "week" ? weekPrice || monthPrice || "Narxi tez orada" : monthPrice || weekPrice || "Narxi tez orada";
  const activeSpan = !paid ? "doim" : period === "week" && weekPrice ? `${info.weekDays} kunga` : monthPrice ? `${info.days} kunga` : weekPrice ? `${info.weekDays} kunga` : "";
  const altLine =
    !paid
      ? null
      : period === "week"
        ? monthPrice
          ? `yoki ${info.days} kunga (oylik) — ${monthPrice}`
          : null
        : weekPrice
          ? `yoki ${info.weekDays} kunga (haftalik) — ${weekPrice}`
          : null;

  const openAgent = () => Linking.openURL(agentBuyUrl(info.support, id, period)).catch(() => {});
  const btnTitle = isCurrent
    ? `🔄 ${meta.name} obunani uzaytirish`
    : `${meta.icon ? `${meta.icon} ` : ""}${meta.name} olish — @${info.support}`;

  return (
    <View style={[styles.planCard, isPro && styles.planCardAccent]}>
      <View style={styles.planTop}>
        <Text style={styles.planTitle}>
          {meta.icon ? `${meta.icon} ` : ""}
          {meta.name}
        </Text>
        {isCurrent ? (
          <View style={styles.badgeActive}>
            <Text style={styles.badgeActiveText}>Joriy reja</Text>
          </View>
        ) : isPro ? (
          <View style={styles.badgeMain}>
            <Text style={styles.badgeMainText}>Ko'pchilik tanlaydi</Text>
          </View>
        ) : null}
      </View>

      <View style={styles.priceRow}>
        <Text style={styles.priceText}>{activePrice}</Text>
        {activeSpan ? <Text style={styles.priceSpan}>/ {activeSpan}</Text> : null}
      </View>
      {altLine ? <Text style={styles.altText}>{altLine}</Text> : null}

      <View style={styles.features}>
        {PLAN_FEATURES[id].map((line) => (
          <View key={line} style={styles.featureRow}>
            <Text style={styles.tick}>✓</Text>
            <Text style={styles.featureText}>{line}</Text>
          </View>
        ))}
      </View>

      {paid ? (
        <Button title={btnTitle} kind={isPro ? "primary" : "secondary"} onPress={openAgent} />
      ) : null}
    </View>
  );
}

export default function PlansScreen() {
  const { me, refreshMe } = useSession();
  const [info, setInfo] = useState(DEFAULT_PLANS_DATA);
  const [period, setPeriod] = useState("month");

  const loadPlans = useCallback(async () => {
    try {
      const data = await getPlans();
      setInfo({ ...DEFAULT_PLANS_DATA, ...data });
      return;
    } catch (error) {
      if (error.status !== 404) return;
    }
    try {
      const html = await getLandingHtml();
      const parsed = parseLandingPlans(html);
      if (parsed) setInfo(parsed);
    } catch {
      // internet yo'q bo'lsa standart ma'lumot qoladi
    }
  }, []);

  useEffect(() => {
    let alive = true;
    getPlans()
      .then((data) => alive && setInfo({ ...DEFAULT_PLANS_DATA, ...data }))
      .catch(async (error) => {
        if (!alive || error.status !== 404) return;
        const parsed = parseLandingPlans(await getLandingHtml().catch(() => null));
        if (alive && parsed) setInfo(parsed);
      });
    return () => {
      alive = false;
    };
  }, []);

  const { refreshing, onRefresh } = usePullRefresh(async () => {
    await Promise.all([refreshMe(), loadPlans()]);
  });

  const sub = planStatus(me);
  const currentPlan = sub.plan;
  const currentMeta = sub.meta;
  const maxSources = me?.maxSources ?? currentMeta.maxSources;

  return (
    <ScrollView
      style={settingsStyles.page}
      contentContainerStyle={settingsStyles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[colors.accent]} />}
    >
      <Section title="⭐ Joriy obunangiz">
        <View style={styles.currentBox}>
          <View style={styles.planTop}>
            <Text style={styles.currentTitle}>
              {currentMeta.icon ? `${currentMeta.icon} ` : ""}
              {currentMeta.name}
            </Text>
            <View style={styles.badgeActive}>
              <Text style={styles.badgeActiveText}>
                {sub.unlimited ? "∞ Cheksiz" : `${sub.periodShort} · ${sub.remainingShort}`}
              </Text>
            </View>
          </View>
          <Hint>
            {!sub.unlimited ? `Tugash sanasi: ${sub.untilText} · ` : "Muddati: cheksiz · "}
            Guruh tanlash limiti: {maxSources} ta.
          </Hint>
        </View>
      </Section>

      <Section title="💳 Tariflar (oylik va haftalik)">
        <Segmented
          options={[
            { id: "month", label: `Oylik (${info.days} kun)` },
            { id: "week", label: `Haftalik (${info.weekDays} kun)` },
          ]}
          value={period}
          onChange={setPeriod}
        />
        <View style={styles.cards}>
          {["free", "pro", "max"].map((id) => (
            <PlanCard key={id} id={id} currentPlan={currentPlan} period={period} info={info} />
          ))}
        </View>
      </Section>

      <Section title="📋 Obunani qanday olaman?">
        <View style={styles.steps}>
          <Text style={styles.stepText}>1. Yuqoridagi tugma orqali Telegram'da @{info.support} agentiga yozing.</Text>
          <Text style={styles.stepText}>2. Click, Payme yoki bank ilovasi orqali to'lang — agent rekvizitlarni yuboradi.</Text>
          <Text style={styles.stepText}>3. To'lov cheki rasmini (skrinshot) o'sha chatga yuboring.</Text>
          <Text style={styles.stepText}>4. Chek tekshirilgach obuna yoqiladi: haftalik — {info.weekDays} kun, oylik — {info.days} kun.</Text>
        </View>
        {info.payInfo ? (
          <View style={styles.payBox}>
            <Text style={styles.payTitle}>To'lov rekvizitlari</Text>
            <Text style={styles.payText} selectable>
              {info.payInfo}
            </Text>
          </View>
        ) : null}
        <Button title={`✈️ Agentga yozish (@${info.support})`} onPress={() => Linking.openURL(agentBuyUrl(info.support, currentPlan === "pro" || currentPlan === "max" ? "max" : "pro", period)).catch(() => {})} />
        <Button title="🌐 Saytda batafsil (yuk.gtpro.uz)" kind="secondary" onPress={() => Linking.openURL(SITE_PLANS_URL).catch(() => {})} />
        <Hint>Obuna Telegram hisobingizga bog'lanadi — botda, Mini App'da va Android ilovada birdek ishlaydi.</Hint>
      </Section>
    </ScrollView>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    currentBox: { gap: space.xs },
    currentTitle: { fontSize: 18, fontWeight: "800", color: colors.text },
    cards: { gap: space.md, marginTop: space.xs },
    planCard: {
      gap: space.sm,
      padding: space.lg,
      borderRadius: radius,
      borderWidth: 1.5,
      borderColor: colors.line,
      backgroundColor: colors.bg,
    },
    planCardAccent: {
      borderColor: colors.accent,
      backgroundColor: colors.soft,
    },
    planTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space.sm },
    planTitle: { fontSize: 18, fontWeight: "800", color: colors.text },
    badgeMain: { paddingHorizontal: 9, paddingVertical: 3, borderRadius: 999, backgroundColor: colors.accent },
    badgeMainText: { fontSize: 11.5, fontWeight: "700", color: colors.accentText },
    badgeActive: { paddingHorizontal: 9, paddingVertical: 3, borderRadius: 999, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line },
    badgeActiveText: { fontSize: 12, fontWeight: "700", color: colors.accent },
    priceRow: { flexDirection: "row", alignItems: "baseline", gap: 6 },
    priceText: { fontSize: 22, fontWeight: "800", color: colors.text },
    priceSpan: { fontSize: 14, color: colors.hint },
    altText: { fontSize: 13.5, fontWeight: "600", color: colors.accent },
    features: { gap: 6, marginVertical: space.xs },
    featureRow: { flexDirection: "row", gap: space.sm },
    tick: { fontSize: 14, fontWeight: "800", color: colors.ok },
    featureText: { flex: 1, fontSize: 14, lineHeight: 19, color: colors.text },
    steps: { gap: 6 },
    stepText: { fontSize: 14, lineHeight: 20, color: colors.text },
    payBox: { padding: space.md, borderRadius: radius, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.bg, gap: 4 },
    payTitle: { fontSize: 13, fontWeight: "700", color: colors.accent },
    payText: { fontSize: 14, lineHeight: 20, color: colors.text },
  }),
);
