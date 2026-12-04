// «ℹ️ Dastur haqida»: ilovamiz haqida aniq va qisqa ma'lumot hamda ishlab chiqaruvchi ism-familiyasi.
import { Image, ScrollView, StyleSheet, Text, View } from "react-native";
import Constants from "expo-constants";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors, radius, space, themed } from "../../../theme.js";

const AUTHOR = { name: "Meliboev Azimjon" };

const FEATURES = [
  "Jonli yuk lentasi va bildirishnomalar — e'lonlar chiqishi bilan telefonga keladi.",
  "Moslashuvchan filtr — barcha guruhlar yoki tanlangan va shaxsiy akkauntingizdagi guruhlar, mashina turi hamda hudud bo'yicha saralash.",
  "Guruh va akkaunt ulash — o'z guruh/kanalingizni qo'shish va Telegram akkauntingizni bog'lash.",
  "Tezkor e'lon va aloqa — matn yoki ovoz orqali e'lon joylash, qo'ng'iroq qilish va Telegram'da bog'lanish.",
];

export default function AboutScreen() {
  const insets = useSafeAreaInsets();
  const version = Constants.expoConfig?.version ?? "";

  return (
    <ScrollView style={styles.page} contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + space.xl * 1.5 }]}>
      <View style={styles.hero}>
        <View style={styles.heroBubble1} />
        <View style={styles.heroBubble2} />
        <Image source={require("../../../../assets/icon.png")} style={styles.logo} />
        <Text style={styles.appName}>Yuk Ekspert</Text>
        {version ? <Text style={styles.version}>Versiya {version}</Text> : null}
        <Text style={styles.heroText}>Haydovchi va yuk beruvchilarni bir joyda tezkor bog'lovchi platforma.</Text>
      </View>

      <Text style={styles.sectionTitle}>📱 Ilova haqida</Text>
      <View style={styles.card}>
        <Text style={styles.lead}>
          Yuk Ekspert Telegram guruh va kanallaridagi yuk e'lonlarini real vaqt rejimida jamlab, sizning filtringizga mosini darhol yetkazib beradi.
        </Text>
        <View style={styles.list}>
          {FEATURES.map((item) => (
            <View key={item} style={styles.bulletRow}>
              <Text style={styles.bullet}>•</Text>
              <Text style={styles.bulletText}>{item}</Text>
            </View>
          ))}
        </View>
      </View>

      <Text style={styles.sectionTitle}>👨‍💻 Ishlab chiqaruvchi</Text>
      <View style={styles.card}>
        <View style={styles.authorRow}>
          <View style={styles.authorAvatar}>
            <Text style={styles.authorInitials}>MA</Text>
          </View>
          <View style={styles.authorText}>
            <Text style={styles.authorName}>{AUTHOR.name}</Text>
            <Text style={styles.authorRole}>Yuk Ekspert asoschisi va dasturchi</Text>
          </View>
        </View>
      </View>

      <Text style={styles.footer}>© {new Date().getFullYear()} Yuk Ekspert</Text>
    </ScrollView>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    page: { flex: 1, backgroundColor: colors.bg },
    content: { padding: space.md, paddingBottom: space.xl * 1.5, gap: space.md },
    hero: {
      backgroundColor: colors.accent,
      borderRadius: 20,
      padding: space.xl,
      alignItems: "center",
      gap: 6,
      overflow: "hidden",
    },
    heroBubble1: { position: "absolute", width: 220, height: 220, borderRadius: 110, top: -90, right: -70, backgroundColor: "rgba(255,255,255,0.10)" },
    heroBubble2: { position: "absolute", width: 160, height: 160, borderRadius: 80, bottom: -80, left: -50, backgroundColor: "rgba(255,255,255,0.08)" },
    logo: { width: 84, height: 84, borderRadius: 22, borderWidth: 3, borderColor: "rgba(255,255,255,0.7)", marginBottom: space.sm },
    appName: { fontSize: 26, fontWeight: "800", color: "#fff" },
    version: {
      fontSize: 13,
      fontWeight: "600",
      color: "#fff",
      backgroundColor: "rgba(255,255,255,0.2)",
      paddingHorizontal: 10,
      paddingVertical: 3,
      borderRadius: 12,
      overflow: "hidden",
    },
    heroText: { fontSize: 14, lineHeight: 20, color: "rgba(255,255,255,0.92)", textAlign: "center", marginTop: space.sm },
    sectionTitle: { fontSize: 14, fontWeight: "700", color: colors.accent, marginLeft: space.sm, marginTop: space.sm, textTransform: "uppercase" },
    card: { backgroundColor: colors.card, borderRadius: radius + 4, padding: space.lg, gap: space.md },
    lead: { fontSize: 15, lineHeight: 21, color: colors.text },
    list: { gap: space.sm },
    bulletRow: { flexDirection: "row", gap: space.sm },
    bullet: { fontSize: 15, lineHeight: 21, color: colors.accent, fontWeight: "800" },
    bulletText: { flex: 1, fontSize: 14, lineHeight: 20, color: colors.text },
    authorRow: { flexDirection: "row", alignItems: "center", gap: space.md },
    authorAvatar: {
      width: 58,
      height: 58,
      borderRadius: 29,
      backgroundColor: colors.soft,
      borderWidth: 2,
      borderColor: colors.accent,
      alignItems: "center",
      justifyContent: "center",
    },
    authorInitials: { fontSize: 20, fontWeight: "800", color: colors.accent },
    authorText: { flex: 1, gap: 2 },
    authorName: { fontSize: 18, fontWeight: "800", color: colors.text },
    authorRole: { fontSize: 14, color: colors.hint },
    footer: { fontSize: 13, color: colors.hint, textAlign: "center", marginTop: space.sm },
  }),
);
