// Qurilma bloklangan bo'lsa (egasi dashboardda ban bergan — guard.js): hamma ekran ustidan yopib bo'lmaydigan oyna.
// Ban telefonda saqlanadi, internet bo'lmasa ham turadi; «Qayta tekshirish» serverdan so'raydi (bandan chiqarilgan bo'lsa ochiladi).
import { useState } from "react";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import * as Clipboard from "expo-clipboard";
import { recheckGuard, useGuardBan } from "../guard.js";
import { colors, radius, space, themed } from "../theme.js";
import { Button } from "../ui.js";

export function GuardGate() {
  const ban = useGuardBan();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  if (!ban.banned) return null;
  const check = async () => {
    setBusy(true);
    setNote("");
    const result = await recheckGuard();
    setBusy(false);
    if (result !== "ok") setNote("Server bilan aloqa bo'lmadi. Internetni tekshirib, qayta urinib ko'ring.");
    else setNote("Tekshirildi: qurilma hali ham bloklangan.");
  };
  const copy = async () => {
    try {
      await Clipboard.setStringAsync(ban.deviceId ?? "");
      setNote("📋 Qurilma raqami nusxalandi");
    } catch {
      // nusxalanmadi — raqam ekranda ko'rinib turibdi
    }
  };
  return (
    <Modal transparent={false} animationType="fade" visible onRequestClose={() => {}}>
      <View style={styles.page}>
        <View style={styles.box}>
          <Text style={styles.icon}>⛔</Text>
          <Text style={styles.title}>Ilova bu qurilmada bloklangan</Text>
          {ban.reason ? <Text style={styles.text}>Sabab: {ban.reason}</Text> : null}
          <Text style={styles.text}>Xato deb hisoblasangiz, quyidagi qurilma raqamini qo'llab-quvvatlashga yuboring.</Text>
          <Pressable onPress={copy} style={styles.idBox}>
            <Text style={styles.idText} selectable>{ban.deviceId}</Text>
            <Text style={styles.idHint}>bosib nusxa oling</Text>
          </Pressable>
          <Button title="🔄 Qayta tekshirish" onPress={check} busy={busy} />
          {note ? <Text style={styles.note}>{note}</Text> : null}
        </View>
      </View>
    </Modal>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    page: { flex: 1, backgroundColor: colors.bg, justifyContent: "center", padding: space.lg },
    box: { backgroundColor: colors.card, borderRadius: radius + 4, padding: space.xl, gap: space.md, alignItems: "stretch" },
    icon: { fontSize: 44, textAlign: "center" },
    title: { fontSize: 20, fontWeight: "700", color: colors.text, textAlign: "center" },
    text: { fontSize: 15, lineHeight: 21, color: colors.text, textAlign: "center" },
    idBox: { borderWidth: 1, borderColor: colors.line, borderRadius: radius, padding: space.md, alignItems: "center", gap: 2 },
    idText: { fontSize: 13, color: colors.text, fontFamily: "monospace" },
    idHint: { fontSize: 12, color: colors.hint },
    note: { fontSize: 13, color: colors.hint, textAlign: "center" },
  }),
);
