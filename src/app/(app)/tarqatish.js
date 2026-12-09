// «📣 Tarqatish guruhlari» — e'lon beruvchi e'loni qaysi guruhlarga ketishini tanlaydi (Azimjon, 2026-12-09: «haydovchidagi
// filtr kabi: o'z guruhlarini belgilab yoki istaganini, yoki hammasini tanlab jo'natsin»). Tanlov serverda saqlanadi va
// keyingi hamma e'lonlarga qo'llanadi (E'lon berish chatidagi «📣 N ta guruhga ›» shu yerga olib keladi).
//   1) Bizning guruhlar — bizning akkaunt yozadi (obunaga qarab nechta guruhga);
//   2) O'z guruhlarim — foydalanuvchi bog'lagan Telegram akkaunti nomidan, faqat o'zi rozilik bersa (Free 3 / Pro 10 / Max 20).
import { useCallback, useMemo, useState } from "react";
import { Alert, ScrollView, StyleSheet, Switch, Text, TextInput, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { foldText } from "@yuk/shared";
import { getShare, saveShare } from "../../api.js";
import { Section, settingsStyles } from "../../components/settingsUi.js";
import { formChanged, formOf, membersText, prefsOf, toggleName, totalOf } from "../../shareGroups.js";
import { colors, radius, space, themed } from "../../theme.js";
import { toast } from "../../toast.js";
import { Button, CheckRow, Hint, Notice, Spinner } from "../../ui.js";

const SEARCH_FROM = 12; // shundan ko'p guruh bo'lsa qidiruv maydoni chiqadi

function GroupList({ groups, picked, max, onToggle }) {
  const [query, setQuery] = useState("");
  const shown = useMemo(() => {
    const q = foldText(query.trim());
    return q ? groups.filter((g) => foldText(`${g.title ?? ""} ${g.name}`).includes(q)) : groups;
  }, [groups, query]);
  return (
    <View style={styles.list}>
      <Text style={styles.count}>
        Tanlandi: {picked.length}
        {max != null ? ` / ${max}` : ""}
      </Text>
      {groups.length >= SEARCH_FROM ? (
        <TextInput
          style={styles.input}
          value={query}
          onChangeText={setQuery}
          placeholder="🔎 Guruh nomi"
          placeholderTextColor={colors.hint}
          autoCapitalize="none"
          autoCorrect={false}
        />
      ) : null}
      {shown.map((g) => (
        <CheckRow
          key={g.name}
          title={`${g.closed ? "🔒 " : ""}${g.title ?? g.name}`}
          sub={[g.name.startsWith("@") ? g.name : null, membersText(g.members)].filter(Boolean).join(" · ") || null}
          on={picked.includes(g.name)}
          onPress={() => onToggle(g.name)}
        />
      ))}
      {!shown.length ? <Hint>Bunday guruh topilmadi.</Hint> : null}
    </View>
  );
}

export default function ShareGroupsScreen() {
  const [share, setShare] = useState(null);
  const [form, setForm] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const insets = useSafeAreaInsets();

  const load = useCallback(async () => {
    try {
      const { share: next } = await getShare();
      setShare(next);
      setForm((prev) => prev ?? formOf(next));
      setError(null);
    } catch (e) {
      setError(e);
    }
  }, []);
  // Ochilganda va «Telegram akkaunt bog'lash» dan qaytganda yuklanadi (belgilab qo'yilgani saqlanadi)
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  if (error && !share) {
    const outdated = error.status === 404;
    return (
      <View style={styles.center}>
        <Notice
          title={outdated ? "Server yangilanishi kerak" : "Sahifa ochilmadi"}
          action={outdated ? <Button title="Orqaga" kind="secondary" onPress={() => router.back()} /> : <Button title="Qayta urinish" onPress={load} />}
        >
          {outdated ? "Guruh tanlash server yangilangandan so'ng ishlaydi. Hozircha e'loningiz avvalgidek tarqatiladi." : error.message}
        </Notice>
      </View>
    );
  }
  if (!share || !form) {
    return (
      <View style={styles.center}>
        <Spinner label="Yuklanmoqda..." />
      </View>
    );
  }

  const max = share.maxTargets ?? null;
  const own = share.own ?? { enabled: false, linked: false, targets: [], maxTargets: 0 };
  const toggle = (key, limit) => (name) => {
    const { list, full } = toggleName(form[key], name, limit);
    if (full) return toast(`Obunangizda ko'pi bilan ${limit} ta guruh. Ko'proq uchun — «Obuna olish»`);
    setForm({ ...form, [key]: list });
  };
  const setOwn = (on) => {
    if (!on) return setForm({ ...form, own: false });
    Alert.alert(
      "Sizning nomingizdan yozilsinmi?",
      "E'loningiz o'zingiz a'zo bo'lgan, siz belgilagan guruhlarga SIZNING Telegram akkauntingiz nomidan yoziladi.\n\nBir xil xabarni ko'p guruhga yozgan akkauntni Telegram yoki guruh adminlari cheklashi mumkin. Shuning uchun sekin (guruhlar orasida ~1 daqiqa) va oz guruhga yuboramiz, xabarda havola bo'lmaydi.",
      [
        { text: "Yo'q", style: "cancel" },
        { text: "Ha, roziman", onPress: () => setForm((f) => ({ ...f, own: true })) },
      ],
    );
  };
  const save = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const { share: next } = await saveShare(prefsOf(form));
      setShare(next);
      setForm(formOf(next));
      toast("✅ Saqlandi");
      router.back();
    } catch (e) {
      toast(e.message);
    } finally {
      setBusy(false);
    }
  };
  const total = totalOf(form, share);
  const changed = formChanged(form, share);

  return (
    <View style={settingsStyles.page}>
      <ScrollView style={settingsStyles.page} contentContainerStyle={settingsStyles.content} keyboardShouldPersistTaps="handled">
        <Section title="📣 Bizning guruhlar">
          {share.targets.length ? (
            <>
              <Hint>
                Bu guruhlarga e'loningizni bizning akkaunt yozadi.{" "}
                {max != null ? `Obunangizda bitta e'lon ko'pi bilan ${max} ta guruhga ketadi.` : "Obunangizda guruhlar soni cheklanmagan."}
              </Hint>
              <CheckRow
                radio
                title={max != null && share.targets.length > max ? `Eng katta ${max} ta guruh` : `Hamma guruhlar (${share.targets.length} ta)`}
                sub="O'zimiz tanlaymiz — a'zosi ko'p guruhlardan boshlab"
                on={form.all}
                onPress={() => setForm({ ...form, all: true })}
              />
              <CheckRow radio title="O'zim tanlayman" on={!form.all} onPress={() => setForm({ ...form, all: false })} />
              {!form.all ? <GroupList groups={share.targets} picked={form.picked} max={max} onToggle={toggle("picked", max)} /> : null}
            </>
          ) : (
            <Hint>Hozircha bizning akkaunt yozadigan guruh yo'q.</Hint>
          )}
        </Section>

        {own.enabled ? (
          <Section title="👤 O'z guruhlarim">
            {own.linked ? (
              <>
                <Hint>
                  Siz a'zo bo'lgan va shaxsiy guruhlaringizga biz yoza olmasligimiz mumkin — u yerda bizning akkauntimiz yo'q. Shuning uchun bunday
                  guruhlarga e'lon sizning nomingizdan yoziladi.
                </Hint>
                <View style={styles.switchRow}>
                  <View style={styles.switchText}>
                    <Text style={styles.switchTitle}>Mening nomimdan yozilsin</Text>
                    <Hint>O'zingiz a'zo guruhlarga — sizning Telegram akkauntingizdan. Ko'pi bilan {own.maxTargets} ta guruh.</Hint>
                  </View>
                  <Switch value={form.own} onValueChange={setOwn} trackColor={{ true: colors.ok, false: colors.border }} thumbColor="#fff" />
                </View>
                {form.own ? (
                  own.targets.length ? (
                    <GroupList groups={own.targets} picked={form.ownPicked} max={own.maxTargets} onToggle={toggle("ownPicked", own.maxTargets)} />
                  ) : (
                    <Hint>Akkauntingizda bizning ro'yxatda yo'q guruh topilmadi. Yangi guruhga a'zo bo'lgan bo'lsangiz, bir necha daqiqada ko'rinadi.</Hint>
                  )
                ) : null}
              </>
            ) : (
              <>
                <Hint>
                  Bizning akkaunt a'zo bo'lmagan guruhlaringizga ham e'lon yozdirish uchun Telegram akkauntingizni bog'lang — e'lon o'sha guruhlarga sizning
                  nomingizdan yoziladi.
                </Hint>
                <Button title="📡 Telegram akkaunt bog'lash" kind="secondary" onPress={() => router.push("/tg-akkaunt")} />
              </>
            )}
          </Section>
        ) : null}
      </ScrollView>
      <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, space.md) }]}>
        <Text style={styles.total}>{total ? `Har bir e'lon ${total} ta guruhga ketadi` : "Guruh tanlanmagan — e'lon faqat ilova va botdagi haydovchilarga ketadi"}</Text>
        <Button title="💾 Saqlash" onPress={save} busy={busy} disabled={!changed} />
      </View>
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    center: { flex: 1, justifyContent: "center", padding: space.lg, backgroundColor: colors.bg },
    list: { gap: space.sm },
    count: { fontSize: 13, fontWeight: "700", color: colors.hint, marginLeft: space.sm },
    input: {
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radius,
      paddingHorizontal: space.md,
      paddingVertical: space.sm,
      fontSize: 15,
      color: colors.text,
      backgroundColor: colors.card,
    },
    switchRow: { flexDirection: "row", alignItems: "center", gap: space.md, backgroundColor: colors.card, borderRadius: radius, padding: space.md },
    switchText: { flex: 1, gap: 2 },
    switchTitle: { fontSize: 15, fontWeight: "700", color: colors.text },
    bar: { padding: space.md, gap: space.sm, backgroundColor: colors.card, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
    total: { fontSize: 13, color: colors.hint, textAlign: "center" },
  }),
);
