// «➕ Guruh qo'shish» (yon menyu): foydalanuvchi o'zi biladigan ochiq yoki yopiq yuk guruhi / kanalini qo'shadi.
// Server botdagi userSources.js bilan bir xil qoida bilan tekshiradi (probe → 24 soatlik sinov → doimiy).
import { useCallback, useEffect, useState } from "react";
import { AppState, KeyboardAvoidingView, Platform, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { router } from "expo-router";
import { addMySource, getMySources } from "../../api.js";
import { Section, settingsStyles, usePullRefresh } from "../../components/settingsUi.js";
import { colors, radius, space, themed } from "../../theme.js";
import { toast } from "../../toast.js";
import { Button, Hint, Notice, Spinner } from "../../ui.js";
import { sourceStatusView, validateSourceInput } from "../../userSources.js";

const POLL_MS = 5000;

export default function AddGroupScreen() {
  const [data, setData] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState(null);
  const [needAccount, setNeedAccount] = useState(false);
  const [resultNote, setResultNote] = useState(null);

  const load = useCallback(async () => {
    try {
      const next = await getMySources();
      setData(next);
      setLoadError(null);
    } catch (error) {
      setLoadError(error);
    }
  }, []);

  useEffect(() => {
    let alive = true;
    getMySources().then(
      (next) => alive && (setData(next), setLoadError(null)),
      (error) => alive && setLoadError(error),
    );
    return () => {
      alive = false;
    };
  }, []);

  // Tekshirilayotgan (probe) guruh bo'lsa — natijasini kutib har 5 soniyada yangilaymiz
  const hasProbe = Boolean(data?.sources?.some((s) => s.checkState === "probe"));
  useEffect(() => {
    if (!hasProbe) return undefined;
    // ilova fonda bo'lsa so'ralmaydi
    const timer = setInterval(() => {
      if (AppState.currentState === "active") load();
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [hasProbe, load]);

  const { refreshing, onRefresh } = usePullRefresh(load);

  const submit = async () => {
    if (busy) return;
    setFormError(null);
    setResultNote(null);
    setNeedAccount(false);

    const check = validateSourceInput(link, Boolean(data?.hasAccount));
    if (!check.ok) {
      setFormError(check.error);
      setNeedAccount(Boolean(check.needsAccount));
      return;
    }

    setBusy(true);
    try {
      const res = await addMySource(check.link);
      setLink("");
      setResultNote(res.message);
      setData((prev) => ({
        ...(prev ?? {}),
        sources: res.sources ?? prev?.sources ?? [],
        counts: res.counts ?? prev?.counts,
        rules: res.rules ?? prev?.rules,
        hasAccount: res.hasAccount ?? prev?.hasAccount ?? false,
      }));
      toast(res.kind === "probe" || res.kind === "queued" ? "🔎 Tekshiruvga qabul qilindi" : "✅ Yangilandi");
    } catch (error) {
      if (error.status === 404) {
        setFormError("Server yangilanishi kutilmoqda — bu funksiya server qayta ishga tushirilgandan so'ng ishlaydi (ungacha botda /guruh_qoshish dan foydalaning).");
      } else {
        setFormError(error.message);
        if (error.code === "private" || error.code === "not_member") setNeedAccount(true);
      }
    } finally {
      setBusy(false);
    }
  };

  if (loadError && !data) {
    const outdated = loadError.status === 404;
    return (
      <View style={styles.center}>
        <Notice
          title={outdated ? "Server yangilanishi kerak" : "Guruh qo'shish ochilmadi"}
          action={
            outdated ? (
              <Button title="Orqaga" kind="secondary" onPress={() => router.back()} />
            ) : (
              <Button title="Qayta urinish" onPress={load} />
            )
          }
        >
          {outdated
            ? "Server yangilangandan so'ng ilovadan guruh qo'shish ishlaydi. Ungacha Telegram botda /guruh_qoshish buyrug'idan foydalaning."
            : loadError.message}
        </Notice>
      </View>
    );
  }

  if (!data) {
    return (
      <View style={styles.center}>
        <Spinner label="Yuklanmoqda..." />
      </View>
    );
  }

  const minLoads = data.rules?.minLoads ?? 5;
  const trialHours = data.rules?.trialHours ?? 24;

  return (
    <KeyboardAvoidingView style={settingsStyles.page} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView
        style={settingsStyles.page}
        contentContainerStyle={settingsStyles.content}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[colors.accent]} />}
      >
        <Section title="➕ Yangi guruh yoki kanal">
          <Text style={styles.lead}>O'z yuk guruhingiz yoki kanalingiz havolasini yuboring — undagi e'lonlar ham shu yerga keladi.</Text>
          <Hint>Tekshiramiz: {trialHours} soatda kamida {minLoads} ta yuk e'loni chiqsa — doimiy qo'shiladi.</Hint>
          <Hint>🔒 Yopiq guruh uchun avval «📡 Telegram akkaunt bog'lash» da o'sha guruhga a'zo akkauntingizni ulang, so'ng taklif havolasini (t.me/+…) yuboring.</Hint>

          <TextInput
            style={styles.input}
            value={link}
            onChangeText={(value) => {
              setLink(value);
              if (formError) setFormError(null);
            }}
            placeholder="https://t.me/guruh_nomi yoki @guruh_nomi"
            placeholderTextColor={colors.hint}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="send"
            onSubmitEditing={submit}
          />

          {formError ? <Text style={styles.error}>{formError}</Text> : null}
          {resultNote ? (
            <View style={styles.okBox}>
              <Text style={styles.okText}>{resultNote}</Text>
            </View>
          ) : null}

          <Button title="➕ Qo'shish" onPress={submit} busy={busy} disabled={!link.trim()} />
          {needAccount || !data.hasAccount ? (
            <Button title="📡 Telegram akkaunt bog'lash" kind="secondary" onPress={() => router.push("/tg-akkaunt")} />
          ) : null}
        </Section>

        <Section title="📋 Siz qo'shgan guruhlar">
          {data.sources?.length ? (
            <View style={styles.list}>
              {data.sources.map((source) => {
                const status = sourceStatusView(source, minLoads);
                return (
                  <View key={source.name} style={styles.row}>
                    <View style={styles.rowTop}>
                      <Text style={styles.rowTitle} numberOfLines={1}>
                        {source.title ?? source.name}
                      </Text>
                      <View style={[styles.badge, styles[`badge_${status.tone}`]]}>
                        <Text style={[styles.badgeText, styles[`badgeText_${status.tone}`]]}>
                          {status.icon} {status.label}
                        </Text>
                      </View>
                    </View>
                    {source.title ? <Hint>{source.name.startsWith("@") ? source.name : "🔒 Yopiq guruh"}</Hint> : null}
                    {status.detail ? <Hint>{status.detail}</Hint> : null}
                  </View>
                );
              })}
            </View>
          ) : (
            <Hint>Hozircha o'zingiz qo'shgan guruh yo'q.</Hint>
          )}
          {data.counts ? (
            <Hint>
              Tekshirilmoqda: {data.counts.checking}/{data.counts.checkingMax} · Bugun yuborilgan: {data.counts.today}/{data.counts.perDay}
            </Hint>
          ) : null}
          <Button title="🎛 Filtrda guruh tanlash" kind="secondary" onPress={() => router.navigate("/filtr")} />
        </Section>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    center: { flex: 1, justifyContent: "center", padding: space.lg, backgroundColor: colors.bg },
    lead: { fontSize: 15, lineHeight: 21, color: colors.text },
    input: {
      borderWidth: 1,
      borderColor: colors.line,
      borderRadius: radius,
      backgroundColor: colors.bg,
      paddingHorizontal: space.md,
      paddingVertical: 12,
      fontSize: 15,
      color: colors.text,
    },
    error: { fontSize: 14, lineHeight: 19, color: colors.error },
    okBox: {
      borderRadius: radius,
      borderWidth: 1,
      borderColor: colors.barBorder,
      backgroundColor: colors.barBg,
      padding: space.md,
    },
    okText: { fontSize: 14, lineHeight: 20, color: colors.barText },
    list: { gap: space.sm },
    row: {
      borderWidth: 1,
      borderColor: colors.line,
      borderRadius: radius,
      padding: space.md,
      gap: 4,
      backgroundColor: colors.bg,
    },
    rowTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space.sm },
    rowTitle: { flex: 1, fontSize: 15, fontWeight: "700", color: colors.text },
    badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
    badgeText: { fontSize: 12, fontWeight: "700" },
    badge_info: { backgroundColor: colors.soft },
    badgeText_info: { color: colors.accent },
    badge_warn: { backgroundColor: colors.warnBg },
    badgeText_warn: { color: colors.warnText },
    badge_ok: { backgroundColor: colors.soft },
    badgeText_ok: { color: colors.ok },
    badge_error: { backgroundColor: colors.warnBg },
    badgeText_error: { color: colors.error },
    badge_muted: { backgroundColor: colors.card },
    badgeText_muted: { color: colors.hint },
  }),
);
