// «🎛 Filtr» — botdagi «🎛 Filtr» oynasining ilova ko'rinishi: qaysi e'lonlar kelsin.
//   📥 Manba: 🌐 Hamma guruhlar (ichida turlari — ScopePicker), 📌 Men tanlagan guruhlar yoki 📣 (ro'yxat — GroupPicker) — BIRGA belgilanadi
//   🚚 Mashina turi va 📍 Yuk qayerdan ketsin — kamida 1 ta shart («✓ Hammasi» bor); tanlanmasa «Saqlash» da bo'lim
//   qizil chegara bilan «Iltimos, kamida 1 ta tanlang» deydi va ekran o'sha bo'limga suriladi (filterForm.js filterErrors)
// «💾 Saqlash» → PUT /pub/me/profile (bot ham darhol shu bo'yicha yuboradi) → «📋 Yuklar» ga qaytadi.
// Faqat haydovchi uchun (yuk beruvchida bu tab yashirin).
import { useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { REGIONS, TRUCK_FILTERS } from "@yuk/shared";
import { saveProfile } from "../../../api.js";
import { GroupPicker } from "../../../components/GroupPicker.js";
import { ScopePicker } from "../../../components/ScopePicker.js";
import { showError } from "../../../components/settingsUi.js";
import {
  allRegions,
  allTrucks,
  filterChanged,
  filterErrors,
  filterFromProfile,
  profileFromFilter,
  partOn,
  pickModeOf,
  sourcesMax,
  takesAll,
  usesGroups,
  toggleAllRegions,
  togglePart,
  toggleAllTrucks,
  toggleRegion,
  toggleSource,
  toggleTruck,
} from "../../../filterForm.js";
import { useSession } from "../../../session.js";
import { colors, radius, space, themed } from "../../../theme.js";
import { toast } from "../../../toast.js";
import { Button, CheckRow, Chip, Hint } from "../../../ui.js";

// Qisqa nomlar (botdagidek): «Qoraqalpog'iston Respublikasi» → «Qoraqalpog'iston», «Xorij (…)» → «Chet el»
const regionName = (r) => (r.id === "xorij" ? "Chet el" : r.name.replace(/ (viloyati|Respublikasi)$/, ""));

// error — qizil chegara va matn (bo'limda hech narsa tanlanmagan)
function Block({ icon, title, hint, error, onLayout, children }) {
  return (
    <View style={[styles.block, error && styles.blockError]} onLayout={onLayout}>
      <Text style={styles.blockTitle}>
        {icon} {title}
      </Text>
      {hint ? <Hint>{hint}</Hint> : null}
      {children}
      {error ? (
        <Text style={styles.errorText} role="alert">
          ⚠️ {error}
        </Text>
      ) : null}
    </View>
  );
}

export default function FilterScreen() {
  const { me, setMe } = useSession();
  const profile = me.profile;
  const [form, setForm] = useState(() => filterFromProfile(profile));
  const [busy, setBusy] = useState(false);
  const changed = filterChanged(form, profile);
  const first = !profile; // hali hech qachon saqlanmagan — «Saqlash» doim yoqiq
  const [tried, setTried] = useState(false); // «Saqlash» bosildi — endi xatolar ko'rinadi (tanlangan zahoti yo'qoladi)
  const errors = tried ? filterErrors(form) : {};
  const all = takesAll(form); // «📣 hamma xabarlar» — filtr bo'limlari ko'rinmaydi
  const every = pickModeOf(form) === "guruh_hammasi"; // ro'yxatdagi guruhlardan hamma xabar
  const scroll = useRef(null);
  const blockY = useRef({});

  const pickSource = (name) => {
    const result = toggleSource(form, name, me.plan);
    if (result.error) toast(result.error);
    else setForm(result.form);
  };

  // Belgilar birga tanlanadi. Guruhlar yangi chegaradan ko'p bo'lsa — boshidagilari qoladi (aytib qo'yiladi)
  const pickPart = (part) => {
    const next = togglePart(form, part, me.plan);
    if (!next) return toast("Kamida bittasi belgilangan bo'lsin");
    if (next.sources.length < form.sources.length) toast(`Bu rejimda ko'pi bilan ${next.sources.length} ta guruh — qolganlari olib tashlandi`);
    setForm(next);
  };

  async function save() {
    const result = profileFromFilter(form, profile);
    if (result.error) {
      setTried(true);
      toast(result.error);
      const key = result.errors?.groups ? "groups" : result.errors?.trucks ? "trucks" : result.errors?.regions ? "regions" : null;
      if (key) scroll.current?.scrollTo({ y: Math.max(0, (blockY.current[key] ?? 0) - space.md), animated: true });
      return;
    }
    setBusy(true);
    try {
      const next = await saveProfile(result.profile, "haydovchi");
      setMe(next);
      setForm(filterFromProfile(next.profile));
      toast(result.note ?? "✅ Saqlandi — mos e'lonlar shu bo'yicha keladi");
      router.navigate("/");
    } catch (error) {
      showError(error);
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.page}>
      <ScrollView ref={scroll} contentContainerStyle={styles.content}>
        {first ? (
          <View style={styles.lead}>
            <Text style={styles.leadTitle}>👋 Qanday yuklar kerak?</Text>
            <Text style={styles.leadText}>Belgilang va «Saqlash» ni bosing — mos e'lonlar shu yerda va botda chiqadi.</Text>
          </View>
        ) : null}

        <Block icon="📥" title="Qaysi guruhlardan?" hint="Bir nechtasini birga belgilash mumkin.">
          <CheckRow title="🌐 Hamma guruhlar" sub="Yuk e'lonlari darhol. Qaysi turdagi guruhlardan — ostida belgilang" on={partOn(form, "tezkor")} onPress={() => pickPart("tezkor")} />
          {partOn(form, "tezkor") ? <ScopePicker plan={me.plan} scopes={form.scopes} onChange={(scopes) => setForm({ ...form, scopes })} onLast={() => pickPart("tezkor")} /> : null}
          <CheckRow title="📌 Men tanlagan guruhlar" sub="Ro'yxatdan o'zingiz belgilagan guruh va kanallar" on={partOn(form, "guruhlarim")} onPress={() => pickPart("guruhlarim")} />
          <CheckRow
            title="📣 Tanlangan guruhlardagi hamma xabarlar"
            sub={`Guruhda nima yozilsa — hammasi keladi (yuk bo'lmasa ham). Ko'pi bilan ${sourcesMax(me.plan, "guruh_hammasi")} ta guruh`}
            on={partOn(form, "guruh_hammasi")}
            onPress={() => pickPart("guruh_hammasi")}
          />
          <Pressable
            role="link"
            onPress={() => router.push("/guruh-qoshish")}
            hitSlop={6}
            style={({ pressed }) => [styles.addLink, pressed && styles.pressed]}
          >
            <Text style={styles.addLinkText}>➕ Guruh qo'shish ›</Text>
          </Pressable>
        </Block>

        {usesGroups(form) ? (
          <Block
            icon={every ? "📣" : "📌"}
            title="Qaysi guruh va kanallardan?"
            hint={
              every
                ? "Belgilagan guruhlaringizda nima yozilsa — hammasi ilovaga va botga keladi: yuk e'loni bo'lmasa ham. Ro'yxatda yo'q guruhni «➕ Guruh qo'shish» orqali qo'shing."
                : "Belgilaganlaringizdagi yuk e'lonlari ilovaga va botga darhol, saralanmasdan keladi. Ro'yxatda yo'q guruhni «➕ Guruh qo'shish» orqali qo'shing."
            }
            error={errors.groups}
            onLayout={(e) => (blockY.current.groups = e.nativeEvent.layout.y)}
          >
            <GroupPicker
              form={form}
              max={sourcesMax(me.plan, pickModeOf(form))}
              onToggle={pickSource}
              onPageChange={() => scroll.current?.scrollTo({ y: Math.max(0, (blockY.current.groups ?? 0) - space.md), animated: true })}
            />
          </Block>
        ) : null}

        {all ? <Hint>Bu rejimda mashina va joy bo'yicha filtr yo'q — tanlangan guruhlardagi hamma xabar keladi.</Hint> : null}

        {all ? null : (
        <Block icon="🚚" title="Mashinangiz qaysi?" hint="Kamida bittasini tanlang." error={errors.trucks} onLayout={(e) => (blockY.current.trucks = e.nativeEvent.layout.y)}>
          <View style={styles.chips}>
            <Chip label="Hammasi" on={allTrucks(form)} onPress={() => setForm(toggleAllTrucks(form))} />
            {TRUCK_FILTERS.map((t) => (
              <Chip key={t.id} label={`${t.icon} ${t.name}`} on={form.trucks.includes(t.id)} onPress={() => setForm(toggleTruck(form, t.id))} />
            ))}
          </View>
        </Block>
        )}

        {all ? null : (
        <Block
          icon="📍"
          title="Yuk qayerdan ketsin?"
          hint="Kamida bittasini tanlang. «Hammasi» — joyi yozilmagan e'lonlar ham keladi."
          error={errors.regions}
          onLayout={(e) => (blockY.current.regions = e.nativeEvent.layout.y)}
        >
          <View style={styles.chips}>
            <Chip label="Hammasi" on={allRegions(form)} onPress={() => setForm(toggleAllRegions(form))} />
            {REGIONS.map((r) => (
              <Chip key={r.id} label={regionName(r)} on={form.regions.includes(r.id)} onPress={() => setForm(toggleRegion(form, r.id))} />
            ))}
          </View>
        </Block>
        )}
      </ScrollView>

      <View style={styles.footer}>
        <Button title={changed || first ? "💾 Saqlash" : "✓ Saqlangan"} onPress={save} busy={busy} disabled={!changed && !first} />
      </View>
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.bg },
  content: { padding: space.md, gap: space.md, paddingBottom: space.xl },
  lead: { backgroundColor: colors.accent, borderRadius: radius + 4, padding: space.lg, gap: 4 },
  leadTitle: { fontSize: 18, fontWeight: "800", color: "#fff" },
  leadText: { fontSize: 14, lineHeight: 20, color: "rgba(255,255,255,0.92)" },
  block: { backgroundColor: colors.card, borderRadius: radius + 4, padding: space.lg, gap: space.sm, borderWidth: 1.5, borderColor: "transparent" },
  blockError: { borderColor: colors.error },
  blockTitle: { fontSize: 17, fontWeight: "800", color: colors.text },
  errorText: { fontSize: 14, fontWeight: "600", color: colors.error },
  addLink: { alignSelf: "flex-start", paddingVertical: 4, paddingHorizontal: 2 },
  addLinkText: { fontSize: 15, fontWeight: "600", color: colors.accent },
  pressed: { opacity: 0.7 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space.sm, marginTop: 4 },
  footer: {
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    backgroundColor: colors.bg,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.line,
  },
  }),
);
