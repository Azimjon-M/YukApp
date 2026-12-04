// Bitta yuk (haydovchiga) yoki bo'sh mashina (yuk beruvchiga): odatiy holatda ixcham akkordeon kartochka
// (ekranga 3–4 ta sig'ishi uchun), bosilganda animatsiya bilan ochilib to'liq matn, havolalar va raqamlarni ko'rsatadi.
import { memo, useState } from "react";
import { LayoutAnimation, Linking, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import * as Clipboard from "expo-clipboard";
import { cargoText, formatContactPhone, phoneText, priceText, senderLink, truckVehicleText, vehicleText } from "@yuk/shared";
import { collapsedLoadView } from "../loadSummary.js";
import { colors, radius, space, themed } from "../theme.js";
import { toast } from "../toast.js";

// "+998 90 123-45-67" → "tel:+998901234567" (qo'ng'iroq oynasiga faqat raqamlar)
export const telUrl = (phone) => `tel:${phoneText(phone).replace(/[^\d+]/g, "")}`;

const open = (url) => Linking.openURL(url).catch(() => {});
const senderUrl = (post) => senderLink(post.sender) ?? (post.senderId ? `tg://user?id=${post.senderId}` : null);

function Line({ icon, children, style }) {
  if (!children) return null;
  return (
    <Text style={[styles.line, style]}>
      {icon} {children}
    </Text>
  );
}

// Vaqt: 24/11/2026 14:05 (telefonning mahalliy vaqti)
const pad = (n) => String(n).padStart(2, "0");
export function dateTimeText(ts) {
  if (ts == null) return "";
  const d = new Date(ts);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

async function copyPhone(phone) {
  await Clipboard.setStringAsync(phone);
  toast(`📋 Nusxalandi: ${phone}`);
}

// Pastki qism (kengaytirilgan holatda): lichka · asl e'lon @guruh → vaqt → barcha telefon tugmalari (+ nusxa)
function Contacts({ load, post }) {
  const phones = (load.phones ?? []).map(phoneText);
  const lichka = senderUrl(post);
  const source = post.source?.startsWith("@") ? post.source : null;
  return (
    <View style={styles.contacts}>
      {lichka || post.link || source || post.fromShipper ? (
        <View style={styles.links}>
          {post.fromShipper ? <Text style={styles.owner}>✅ Yuk egasidan</Text> : null}
          {lichka ? (
            <Pressable role="link" onPress={() => open(lichka)} hitSlop={6}>
              <Text style={styles.link}>💬 Lichkasi</Text>
            </Pressable>
          ) : null}
          {post.link ? (
            <Pressable role="link" onPress={() => open(post.link)} hitSlop={6}>
              <Text style={styles.link}>
                📄 Asl e'lon{source ? <Text style={styles.source}> {source}</Text> : null}
              </Text>
            </Pressable>
          ) : source ? (
            <Text style={styles.source}>{source}</Text>
          ) : null}
        </View>
      ) : null}
      {phones.map((phone) => (
        <View key={phone} style={styles.phoneRow}>
          <Pressable
            role="button"
            aria-label={`Qo'ng'iroq qilish: ${phone}`}
            onPress={() => open(telUrl(phone))}
            style={({ pressed }) => [styles.call, pressed && styles.pressed]}
          >
            <Text style={styles.callText}>📞 {formatContactPhone(phone)}</Text>
          </Pressable>
          <Pressable
            role="button"
            aria-label={`Raqamni nusxalash: ${phone}`}
            onPress={() => copyPhone(phone)}
            style={({ pressed }) => [styles.copy, pressed && styles.pressed]}
          >
            <Text style={styles.copyText}>📋</Text>
          </Pressable>
        </View>
      ))}
      {!phones.length ? <Text style={styles.muted}>Telefon yozilmagan — asl e'lonni oching.</Text> : null}
    </View>
  );
}

// Asl e'lon matni — tahrirsiz. Uzun bo'lsa kartaning o'zida aylanadi (overflow), ro'yxat cho'zilib ketmaydi
const SHORT_LINES = 8;
const fitsBox = (text) => text.split("\n").reduce((sum, line) => sum + Math.max(1, Math.ceil(line.length / 28)), 0) <= SHORT_LINES;
function RawText({ text }) {
  if (fitsBox(text)) {
    return (
      <Text style={styles.raw} selectable>
        {text}
      </Text>
    );
  }
  return (
    <ScrollView style={styles.rawBox} nestedScrollEnabled persistentScrollbar>
      <Text style={styles.raw} selectable>
        {text}
      </Text>
    </ScrollView>
  );
}

function AccordionCard({ item, isTruck = false, isTarget = false }) {
  const { load, post } = item;
  const [manualOpen, setManualOpen] = useState(null);
  const isOpen = manualOpen ?? Boolean(isTarget);
  const toggle = () => {
    try {
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    } catch {
      // test/web muhitidaLayoutAnimation bo'lmasligi mumkin
    }
    setManualOpen((prev) => !(prev ?? Boolean(isTarget)));
  };

  const view = collapsedLoadView(item, { isTruck });
  const lichka = senderUrl(post);

  return (
    <View style={[styles.card, isOpen && styles.cardOpen]}>
      {/* Sarlavha qatori — ochilganda ko'k fon bilan ajralib turadigan akkordeon boshi */}
      <Pressable
        role="button"
        aria-expanded={isOpen}
        onPress={toggle}
        style={({ pressed }) => [styles.headRow, isOpen && styles.headRowOpen, pressed && styles.headPressed]}
      >
        {view.routeKnown ? (
          <Text style={styles.route} numberOfLines={isOpen ? undefined : 1}>
            {view.routeFrom} <Text style={styles.arrow}>→</Text> {view.routeTo}
          </Text>
        ) : (
          <Text style={styles.route} numberOfLines={isOpen ? undefined : 1}>
            {view.fallbackTitle}
          </Text>
        )}
        <View style={styles.headRight}>
          {post.fromShipper ? <Text style={styles.ownerMini}>✅</Text> : null}
          <View style={[styles.chevronPill, isOpen && styles.chevronPillOpen]}>
            <Text style={[styles.chevronText, isOpen && styles.chevronTextOpen]}>{isOpen ? "▲ Yopish" : "▼ Ochish"}</Text>
          </View>
        </View>
      </Pressable>

      {isOpen ? (
        <View style={styles.expandedBody}>
          {!isTruck && post.media ? (
            <Text style={styles.muted}>
              {post.media === "round" ? "📹 Dumaloq videodan (matnga o'girildi)" : "🎤 Ovozli xabardan (matnga o'girildi)"}
            </Text>
          ) : null}
          {post.text ? (
            <RawText text={post.text} />
          ) : isTruck ? (
            <>
              <Line icon="🚛">{truckVehicleText(load)}</Line>
              {load.price != null || load.negotiable ? (
                <Line icon="💰" style={styles.price}>
                  {priceText(load)}
                </Line>
              ) : null}
              <Line icon="📅">{load.when}</Line>
              <Line icon="📝" style={styles.muted}>
                {load.note}
              </Line>
            </>
          ) : (
            <>
              <Line icon="📦">{cargoText(load)}</Line>
              <Line icon="🚚">{vehicleText(load)}</Line>
              <Line icon="💰" style={load.price != null ? styles.price : styles.muted}>
                {priceText(load)}
              </Line>
              <Line icon="📅">{load.when}</Line>
              <Line icon="📝" style={styles.muted}>
                {load.note}
              </Line>
            </>
          )}
          <Contacts load={load} post={post} />
          <View style={styles.collapseFoot}>
            <Pressable role="button" onPress={toggle} hitSlop={6} style={({ pressed }) => [styles.collapseBtn, pressed && styles.pressed]}>
              <Text style={styles.collapseFootText}>▲ Yig'ish</Text>
            </Pressable>
            {post.postedAt != null ? <Text style={styles.meta}>🕒 {dateTimeText(post.postedAt)}</Text> : null}
          </View>
        </View>
      ) : (
        <Pressable onPress={toggle} style={({ pressed }) => [styles.collapsedBody, pressed && styles.bodyPressed]}>
          {view.preview ? (
            <Text style={styles.preview} numberOfLines={2}>
              {view.preview}
            </Text>
          ) : null}
          <View style={styles.compactFoot}>
            <View style={styles.quickActions}>
              {view.primaryPhone ? (
                <>
                  <Pressable
                    role="button"
                    aria-label={`Qo'ng'iroq qilish: ${view.primaryPhone}`}
                    onPress={() => open(telUrl(view.primaryPhone))}
                    style={({ pressed }) => [styles.miniCall, pressed && styles.pressed]}
                  >
                    <Text style={styles.miniCallText} numberOfLines={1}>
                      📞 {formatContactPhone(view.primaryPhone)}
                      {view.extraPhones > 0 ? ` (+${view.extraPhones})` : ""}
                    </Text>
                  </Pressable>
                  <Pressable
                    role="button"
                    aria-label={`Raqamni nusxalash: ${view.primaryPhone}`}
                    onPress={() => copyPhone(view.primaryPhone)}
                    style={({ pressed }) => [styles.miniCopy, pressed && styles.pressed]}
                  >
                    <Text style={styles.miniCopyText}>📋</Text>
                  </Pressable>
                </>
              ) : lichka ? (
                <Pressable role="link" onPress={() => open(lichka)} style={({ pressed }) => [styles.miniLinkPill, pressed && styles.pressed]}>
                  <Text style={styles.miniLinkText}>💬 Lichkasi</Text>
                </Pressable>
              ) : post.link ? (
                <Pressable role="link" onPress={() => open(post.link)} style={({ pressed }) => [styles.miniLinkPill, pressed && styles.pressed]}>
                  <Text style={styles.miniLinkText}>📄 Asl e'lon</Text>
                </Pressable>
              ) : (
                <Text style={styles.mutedSmall}>Telefon yo'q</Text>
              )}
            </View>
            {view.source || view.time ? (
              <View style={styles.compactMeta}>
                {view.source ? (
                  <Text style={styles.sourceSmall} numberOfLines={1}>
                    {view.source}
                  </Text>
                ) : null}
                {view.time ? <Text style={styles.time}>🕒 {view.time}</Text> : null}
              </View>
            ) : null}
          </View>
        </Pressable>
      )}
    </View>
  );
}

export const LoadCard = memo(function LoadCard({ item, isTarget = false }) {
  return <AccordionCard item={item} isTruck={false} isTarget={isTarget} />;
});

// Bo'sh mashina: "qayerga" yozilmagan bo'lsa — istalgan joyga; narx ko'pincha yo'q
export const TruckCard = memo(function TruckCard({ item, isTarget = false }) {
  return <AccordionCard item={item} isTruck isTarget={isTarget} />;
});

const styles = themed(() =>
  StyleSheet.create({
  card: {
    backgroundColor: colors.card,
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colors.line,
    overflow: "hidden",
  },
  cardOpen: {
    borderColor: colors.accent,
    borderWidth: 1.5,
  },
  headRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space.sm,
    paddingHorizontal: space.md,
    paddingTop: 10,
    paddingBottom: 5,
  },
  headRowOpen: {
    backgroundColor: colors.soft,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.barBorder,
  },
  headPressed: { backgroundColor: colors.soft },
  route: { flex: 1, fontSize: 15.5, lineHeight: 20, fontWeight: "700", color: colors.text },
  arrow: { color: colors.accent },
  headRight: { flexDirection: "row", alignItems: "center", gap: 6 },
  ownerMini: { fontSize: 12 },
  time: { fontSize: 12, color: colors.hint, fontWeight: "500" },
  chevronPill: {
    backgroundColor: colors.soft,
    borderWidth: 1,
    borderColor: colors.barBorder,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  chevronPillOpen: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
  },
  chevronText: { fontSize: 12, fontWeight: "700", color: colors.accent },
  chevronTextOpen: { color: colors.accentText },
  collapsedBody: {
    paddingHorizontal: space.md,
    paddingBottom: 10,
    gap: 6,
  },
  bodyPressed: { opacity: 0.85 },
  preview: { fontSize: 13.5, lineHeight: 18, color: colors.text },
  compactFoot: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space.sm },
  quickActions: { flexDirection: "row", alignItems: "center", gap: 6, flexShrink: 1 },
  miniCall: {
    backgroundColor: colors.call,
    borderRadius: 8,
    minHeight: 32,
    paddingHorizontal: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  miniCallText: { color: "#fff", fontSize: 13.5, fontWeight: "700" },
  miniCopy: {
    width: 32,
    height: 32,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.call,
    alignItems: "center",
    justifyContent: "center",
  },
  miniCopyText: { fontSize: 14 },
  miniLinkPill: {
    backgroundColor: colors.soft,
    borderRadius: 8,
    minHeight: 30,
    paddingHorizontal: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  miniLinkText: { color: colors.accent, fontSize: 13, fontWeight: "600" },
  mutedSmall: { fontSize: 12.5, color: colors.hint },
  sourceSmall: { fontSize: 12, color: colors.hint, maxWidth: 95, flexShrink: 1 },
  compactMeta: { flexDirection: "row", alignItems: "center", gap: 6, flexShrink: 1, justifyContent: "flex-end" },
  expandedBody: {
    paddingHorizontal: space.md,
    paddingTop: space.sm,
    paddingBottom: space.md,
    gap: 6,
  },
  collapseFoot: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: space.xs,
    paddingTop: space.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.line,
  },
  collapseBtn: { paddingVertical: 2, paddingRight: space.md },
  collapseFootText: { fontSize: 13, fontWeight: "700", color: colors.accent },
  line: { fontSize: 15, lineHeight: 21, color: colors.text },
  price: { fontWeight: "700" },
  muted: { fontSize: 14, color: colors.hint },
  contacts: { marginTop: space.xs, gap: space.sm },
  rawBox: { maxHeight: 190 },
  raw: { fontSize: 15, lineHeight: 21, color: colors.text },
  phoneRow: { flexDirection: "row", gap: space.sm },
  call: {
    flex: 1,
    backgroundColor: colors.call,
    borderRadius: 10,
    minHeight: 46,
    paddingHorizontal: space.lg,
    alignItems: "center",
    justifyContent: "center",
  },
  callText: { color: "#fff", fontSize: 17, fontWeight: "700" },
  pressed: { opacity: 0.75 },
  copy: {
    width: 46,
    minHeight: 46,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.call,
    alignItems: "center",
    justifyContent: "center",
  },
  copyText: { fontSize: 18 },
  links: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: space.lg, rowGap: 4 },
  link: { color: colors.accent, fontSize: 15, fontWeight: "600" },
  source: { color: colors.hint, fontSize: 14, fontWeight: "400" },
  meta: { fontSize: 13, color: colors.hint },
  owner: { color: colors.ok, fontWeight: "600" },
  }),
);
