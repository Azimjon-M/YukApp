// «🎁 Do'stlarni taklif qilish» (yon menyu; 2026-12-03): shaxsiy havola, hisob va mukofot shartlari (/pub/me/invite).
// Havola bot orqali ishlaydi (t.me/<bot>?start=ref_…): do'st botga birinchi marta kirib, kanal va guruhga a'zo bo'lsa —
// hisobga o'tadi; yetarlicha yig'ilsa, server Pro'ni o'zi beradi (hisob-kitob YukPlatform'da, ilova faqat ko'rsatadi).
import { useCallback, useEffect, useState } from "react";
import { RefreshControl, ScrollView, Share, StyleSheet, Text, View } from "react-native";
import * as Clipboard from "expo-clipboard";
import { getInvite } from "../../api.js";
import { Row, Section, settingsStyles, usePullRefresh } from "../../components/settingsUi.js";
import { useSession } from "../../session.js";
import { colors, radius, space, themed } from "../../theme.js";
import { toast } from "../../toast.js";
import { Button, Hint, Spinner } from "../../ui.js";

const SHARE_TEXT = "Yuk Ekspert — yuk e'lonlari bir joyda, sizga mosini o'zi yuboradi. Shu havola orqali kiring 👇";

export default function InviteScreen() {
  const { refreshMe } = useSession();
  const [invite, setInvite] = useState(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(
    () =>
      getInvite()
        .then((data) => {
          setInvite(data);
          setFailed(false);
        })
        .catch(() => setFailed(true)),
    [],
  );
  useEffect(() => {
    const first = setTimeout(load, 0);
    return () => clearTimeout(first);
  }, [load]);
  // Mukofot berilgan bo'lishi mumkin — obuna ham yangilanadi
  const { refreshing, onRefresh } = usePullRefresh(async () => {
    await Promise.all([refreshMe(), load()]);
  });

  const ready = invite?.enabled && invite.link;
  const copy = async () => {
    await Clipboard.setStringAsync(invite.link);
    toast("✅ Havola nusxalandi");
  };
  const share = () => Share.share({ message: `${SHARE_TEXT}\n${invite.link}` }).catch(() => {});

  return (
    <ScrollView
      style={settingsStyles.page}
      contentContainerStyle={settingsStyles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[colors.accent]} />}
    >
      {!invite && !failed ? <Spinner label="Yuklanyapti..." /> : null}
      {failed && !invite ? <Hint>Ma'lumot olinmadi — pastga tortib yangilang.</Hint> : null}
      {invite && !ready ? <Hint>Taklif dasturi hozircha o'chirilgan.</Hint> : null}

      {ready ? (
        <>
          <Section title="🎁 Do'stlarni taklif qiling — Pro bepul">
            <Text style={settingsStyles.rowText}>
              Har {invite.per} ta do'stingiz botga birinchi marta kirib, kanal va guruhimizga a'zo bo'lsa — sizga {invite.days} kun Pro.
            </Text>
            {invite.buyDays > 0 ? (
              <Text style={settingsStyles.rowText}>Do'stingiz obuna sotib olsa — yana {invite.buyDays} kun Pro (har do'st uchun bir marta).</Text>
            ) : null}
          </Section>

          <Section title="🔗 Sizning havolangiz">
            <View style={styles.linkBox}>
              <Text style={styles.linkText} selectable>
                {invite.link}
              </Text>
            </View>
            <Button title="📤 Do'stlarga yuborish" onPress={share} />
            <Button title="📋 Nusxa olish" kind="secondary" onPress={copy} />
          </Section>

          <Section title="📊 Hisob">
            <Row icon="👥" label="Havola bilan kirganlar" value={String(invite.invited)} />
            <Row icon="✅" label="Kanal va guruhga a'zo bo'lganlar" value={String(invite.joined)} />
            <Row icon="🎯" label="Keyingi mukofotgacha" value={invite.waiting ? "navbatda" : `yana ${invite.left} ta do'st`} />
            {invite.earnedDays > 0 ? <Row icon="🏆" label="Shu paytgacha olganingiz" value={`${invite.earnedDays} kun`} /> : null}
            <Hint>Faqat botga birinchi marta kirgan odam hisoblanadi. Mukofot berilganda bot sizga xabar yozadi.</Hint>
          </Section>
        </>
      ) : null}
    </ScrollView>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    linkBox: { backgroundColor: colors.bg, borderRadius: radius, padding: space.md, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
    linkText: { color: colors.accent, fontSize: 15 },
  }),
);
