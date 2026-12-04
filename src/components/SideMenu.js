// Yon menyu (sidebar): chapdan chiqadigan panel. Ikki qism (Azimjon, 2026-11-25): tepada — 📋 Yuklar (yoki 🚚 Mashinalar),
// 📝 E'lon berish (chat, LoadChat.js) va «Botni ochish» (botning o'z rasmi, assets/bot.jpg); pastda — ⚙️ Sozlamalar va ℹ️ Dastur haqida.
// Har bo'limning o'z pastki paneli (tabs) bor — masalan Sozlamalar ichida «E'lon» va «Hisob».
//
// Nega tayyor Drawer emas: expo-router/drawer react-native-reanimated va gesture-handler talab qiladi — ular C++ qismli
// og'ir kutubxonalar (Windows'da APK yig'ishni qiyinlashtirgan). Bu yerda oddiy Modal + Animated yetarli: ☰ bosilsa
// panel siljib chiqadi, fonga yoki «orqaga» tugmasiga bosilsa yopiladi.
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { Animated, BackHandler, Easing, Image, Linking, PanResponder, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { router, usePathname } from "expo-router";
import Constants from "expo-constants";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useDirectChats } from "../directChatsContext.js";
import { badgeText, useNewLoads } from "../newLoads.js";
import { planStatus } from "../plans.js";
import { useSession } from "../session.js";
import {
  closeProgress,
  openProgress,
  shouldFinishClose,
  shouldFinishOpen,
  shouldStartCloseSwipe,
  shouldStartOpenSwipe,
} from "../sideMenuSwipe.js";
import { colors, space, themed } from "../theme.js";

const BOT_ICON = require("../../assets/bot.jpg"); // @Yuk_Ekspert_agent profil rasmi (160×160)

const MenuContext = createContext({ open: () => {}, close: () => {} });
export const useSideMenu = () => useContext(MenuContext);

// Qaysi bo'lim ochiq — manzilga qarab (menyuda belgilanadi)
function sectionOf(pathname) {
  if (pathname.startsWith("/sozlamalar")) return "sozlamalar";
  if (pathname.startsWith("/obuna")) return "obuna";
  if (pathname.startsWith("/taklif")) return "taklif";
  if (pathname.startsWith("/chatlar") || pathname.startsWith("/chat/")) return "chatlar";
  if (pathname.startsWith("/elon")) return "elon";
  if (pathname.startsWith("/guruh-qoshish")) return "guruh-qoshish";
  if (pathname.startsWith("/tg-akkaunt")) return "tg-akkaunt";
  return "asosiy";
}

// Chap 50% dan o'ngga (ochish) va o'ng 50% dan chapga (yopish) svayp kontrollerlari.
// Bir marta yaratiladi, joriy o'lcham va holat esa useEffect orqali setLatest bilan yangilanadi.
function makeSwipeControllers({ progress, setVisible, animate, close }) {
  let latest = { visible: false, width: 0, panelWidth: 320 };
  const setLatest = (next) => {
    latest = next;
  };
  const finishOpen = (_e, gs) => (shouldFinishOpen(gs.dx, gs.vx, latest.panelWidth) ? animate(1) : close());
  const finishClose = (_e, gs) => (shouldFinishClose(gs.dx, gs.vx, latest.panelWidth) ? close() : animate(1));

  // Ekranning chap 50% qismidan o'ngga surilsa — Saidbar barmoqqa ergashib ochiladi
  const openPan = PanResponder.create({
    onMoveShouldSetPanResponder: (_e, gs) =>
      shouldStartOpenSwipe({ visible: latest.visible, x0: gs.x0, dx: gs.dx, dy: gs.dy, width: latest.width }),
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: () => {
      progress.stopAnimation();
      setVisible(true);
    },
    onPanResponderMove: (_e, gs) => {
      progress.setValue(openProgress(gs.dx, latest.panelWidth));
    },
    onPanResponderRelease: finishOpen,
    onPanResponderTerminate: finishOpen,
  });

  // Saidbar ochiqligida ekranning o'ng 50% qismidan chapga surilsa — yopiladi
  const closePan = PanResponder.create({
    onMoveShouldSetPanResponder: (_e, gs) =>
      shouldStartCloseSwipe({ visible: latest.visible, x0: gs.x0, dx: gs.dx, dy: gs.dy, width: latest.width }),
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: () => {
      progress.stopAnimation();
    },
    onPanResponderMove: (_e, gs) => {
      progress.setValue(closeProgress(gs.dx, latest.panelWidth));
    },
    onPanResponderRelease: finishClose,
    onPanResponderTerminate: finishClose,
  });

  return { openPan, closePan, setLatest };
}

export function SideMenuProvider({ children }) {
  const { width } = useWindowDimensions();
  const panelWidth = Math.min(320, Math.round(width * 0.82));
  const [visible, setVisible] = useState(false); // Panel ko'rinadimi (yopilish animatsiyasi tugaguncha true)
  const [progress] = useState(() => new Animated.Value(0)); // 0 — yopiq, 1 — ochiq

  const animate = useCallback(
    (to, done) => {
      progress.stopAnimation();
      Animated.timing(progress, {
        toValue: to,
        duration: to ? 220 : 180,
        easing: to ? Easing.out(Easing.cubic) : Easing.in(Easing.cubic),
        useNativeDriver: true,
      }).start(done);
    },
    [progress],
  );

  const open = useCallback(() => {
    setVisible(true);
    animate(1);
  }, [animate]);

  const close = useCallback(
    () =>
      animate(0, (res) => {
        if (res?.finished !== false) setVisible(false);
      }),
    [animate],
  );

  useEffect(() => {
    if (!visible) return undefined;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      close();
      return true;
    });
    return () => sub.remove();
  }, [visible, close]);

  const [{ openPan, closePan, setLatest }] = useState(() =>
    makeSwipeControllers({ progress, setVisible, animate, close }),
  );

  useEffect(() => {
    setLatest({ visible, width, panelWidth });
  }, [setLatest, visible, width, panelWidth]);

  const value = useMemo(() => ({ open, close }), [open, close]);

  return (
    <MenuContext.Provider value={value}>
      <View style={styles.root} {...openPan.panHandlers}>
        {children}
        <View
          style={[StyleSheet.absoluteFill, styles.overlay]}
          pointerEvents={visible ? "auto" : "none"}
          accessibilityElementsHidden={!visible}
          {...closePan.panHandlers}
        >
          <MenuPanel progress={progress} close={close} panelWidth={panelWidth} />
        </View>
      </View>
    </MenuContext.Provider>
  );
}

function MenuPanel({ progress, close, panelWidth }) {
  const { me, botUsername } = useSession();
  const pathname = usePathname();
  const { count } = useNewLoads();
  const { unreadTotal } = useDirectChats();
  const insets = useSafeAreaInsets();
  const current = sectionOf(pathname);
  const shipper = me?.role === "yuk_beruvchi";
  // Rol o'rniga — obuna (ilovada rol yo'q, Azimjon 2026-11-25: «Haydovchini yo'qot! uni o'rniga Obuna»)
  // 2026-11-27: Free / ⭐ Pro / 💎 Max (@yuk/shared PLANS), muddati / cheksizligi bilan (plans.js planStatus)
  const sub = planStatus(me);

  const loads = { id: "asosiy", icon: shipper ? "🚚" : "📋", label: shipper ? "Bo'sh mashinalar" : "Yuklar", href: "/", badge: badgeText(count) };
  const post = { id: "elon", icon: "📝", label: "E'lon berish", href: "/elon" };
  const chats = { id: "chatlar", icon: "💬", label: "Chatlar", href: "/chatlar", badge: badgeText(unreadTotal) };
  const addGroup = { id: "guruh-qoshish", icon: "➕", label: "Guruh qo'shish", href: "/guruh-qoshish" };
  const linkAccount = { id: "tg-akkaunt", icon: "📡", label: "Telegram akkaunt bog'lash", href: "/tg-akkaunt" };
  const plans = { id: "obuna", icon: "⭐", label: "Obuna olish", href: "/obuna" };
  // Do'stlarni taklif qilish: havola va Pro mukofoti (taklif.js; 2026-12-03)
  const invite = { id: "taklif", icon: "🎁", label: "Do'stlarni taklif qilish", href: "/taklif" };
  const bottom = [
    { id: "sozlamalar", icon: "⚙️", label: "Sozlamalar", href: "/sozlamalar" },
  ];

  // Avval panel yopiladi, keyin bo'lim almashadi — ikkalasi bir vaqtda bo'lsa animatsiya qotib qoladi.
  // «Yuklar» doim ro'yxatning o'ziga olib boradi (Filtr ochiq bo'lsa ham)
  const go = (href, id) => {
    close();
    if (id !== current || id === "asosiy") router.navigate(href);
  };
  const openBot = () => {
    close();
    Linking.openURL(`https://t.me/${botUsername}`).catch(() => {});
  };

  const translateX = progress.interpolate({ inputRange: [0, 1], outputRange: [-panelWidth, 0] });
  const initial = (me?.name || "?").trim().charAt(0).toUpperCase();

  return (
    <View style={StyleSheet.absoluteFill}>
      <Animated.View style={[StyleSheet.absoluteFill, styles.backdrop, { opacity: progress }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={close} aria-label="Menyuni yopish" />
      </Animated.View>

      <Animated.View style={[styles.panel, { width: panelWidth, transform: [{ translateX }] }]}>
        {/* Tepa: kim kirgan */}
        <View style={[styles.head, { paddingTop: insets.top + space.xl }]}>
          <View style={styles.bubble1} />
          <View style={styles.bubble2} />
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{initial}</Text>
          </View>
          <Text style={styles.name} numberOfLines={1}>
            {me?.name || "Ismsiz"}
          </Text>
          {me?.username ? <Text style={styles.username}>@{me.username}</Text> : null}
          <Pressable
            role="button"
            onPress={() => go(plans.href, plans.id)}
            style={({ pressed }) => [styles.planCard, sub.paid && styles.planCardPro, pressed && styles.pressed]}
          >
            <View style={styles.planCardTop}>
              <Text style={styles.badgeText}>{`${sub.typeLabel} obuna`}</Text>
              <View style={[styles.planChip, sub.unlimited && sub.paid && styles.planChipUnlimited]}>
                <Text style={styles.planChipText}>{sub.unlimited ? "∞ Cheksiz" : sub.periodShort}</Text>
              </View>
            </View>
            <Text style={styles.planSubText} numberOfLines={1}>
              {!sub.unlimited
                ? `⏳ ${sub.remainingShort} · ${sub.untilText}`
                : sub.paid
                  ? "Muddati cheklanmagan · Faol"
                  : "Tarif va muddatlarni ko'rish →"}
            </Text>
          </Pressable>
        </View>

        {/* Tepa: ish joyi — Yuklar, e'lon, chatlar, guruh va akkaunt, bot */}
        <ScrollView style={styles.itemsScroll} contentContainerStyle={styles.items} showsVerticalScrollIndicator={false}>
          <MenuItem item={loads} on={current === loads.id} onPress={() => go(loads.href, loads.id)} />
          <MenuItem item={post} on={current === post.id} onPress={() => go(post.href, post.id)} />
          <MenuItem item={chats} on={current === chats.id} onPress={() => go(chats.href, chats.id)} />
          <MenuItem item={addGroup} on={current === addGroup.id} onPress={() => go(addGroup.href, addGroup.id)} />
          <MenuItem item={linkAccount} on={current === linkAccount.id} onPress={() => go(linkAccount.href, linkAccount.id)} />
          <MenuItem item={plans} on={current === plans.id} onPress={() => go(plans.href, plans.id)} />
          <MenuItem item={invite} on={current === invite.id} onPress={() => go(invite.href, invite.id)} />
          <Pressable role="button" onPress={openBot} style={({ pressed }) => [styles.item, pressed && styles.pressed]}>
            <Image source={BOT_ICON} style={styles.botIcon} accessibilityIgnoresInvertColors />
            <Text style={styles.itemText}>Botni ochish</Text>
          </Pressable>
        </ScrollView>

        {/* Past: sozlamalar (bog'lanish va dastur haqida — uning ichida) */}
        <View style={styles.bottomItems}>
          <View style={styles.divider} />
          {bottom.map((item) => (
            <MenuItem key={item.id} item={item} on={current === item.id} onPress={() => go(item.href, item.id)} />
          ))}
        </View>

        <Text style={[styles.footer, { paddingBottom: insets.bottom + space.lg }]}>
          Yuk Ekspert {Constants.expoConfig?.version ?? ""}
        </Text>
      </Animated.View>
    </View>
  );
}

function MenuItem({ item, on, onPress }) {
  return (
    <Pressable role="button" aria-selected={on} onPress={onPress} style={({ pressed }) => [styles.item, on && styles.itemOn, pressed && styles.pressed]}>
      <Text style={styles.itemIcon}>{item.icon}</Text>
      <Text style={[styles.itemText, on && styles.itemTextOn]}>{item.label}</Text>
      {item.badge ? (
        <View style={styles.badge2}>
          <Text style={styles.badge2Text}>{item.badge}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

// Sarlavhadagi ☰ tugmasi — har bo'limning chap tepasida (qalqib ko'rinib turadigan alohida tugma)
export function MenuButton() {
  const { open } = useSideMenu();
  return (
    <Pressable
      role="button"
      aria-label="Menyu"
      onPress={open}
      hitSlop={8}
      style={({ pressed }) => [styles.menuButton, pressed && styles.menuButtonPressed]}
    >
      <View style={styles.burgerLine} />
      <View style={[styles.burgerLine, styles.burgerShort]} />
      <View style={styles.burgerLine} />
    </Pressable>
  );
}

const styles = themed(() =>
  StyleSheet.create({
  root: { flex: 1 },
  overlay: { zIndex: 1000, elevation: 24 },
  backdrop: { backgroundColor: colors.backdrop },
  panel: {
    position: "absolute",
    top: 0,
    bottom: 0,
    left: 0,
    backgroundColor: colors.card,
    borderTopRightRadius: 20,
    borderBottomRightRadius: 20,
    overflow: "hidden",
    elevation: 16,
  },
  head: {
    backgroundColor: colors.accent,
    paddingHorizontal: space.xl,
    paddingBottom: space.xl,
    gap: 4,
    overflow: "hidden",
  },
  // Fondagi bezak doiralar
  bubble1: { position: "absolute", width: 180, height: 180, borderRadius: 90, right: -60, top: -50, backgroundColor: "rgba(255,255,255,0.10)" },
  bubble2: { position: "absolute", width: 120, height: 120, borderRadius: 60, right: 40, bottom: -70, backgroundColor: "rgba(255,255,255,0.08)" },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: "rgba(255,255,255,0.22)",
    borderWidth: 2,
    borderColor: "rgba(255,255,255,0.6)",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: space.sm,
  },
  avatarText: { fontSize: 28, fontWeight: "800", color: "#fff" },
  name: { fontSize: 19, fontWeight: "800", color: "#fff" },
  username: { fontSize: 14, color: "rgba(255,255,255,0.85)" },
  planCard: {
    marginTop: space.sm,
    backgroundColor: "rgba(255,255,255,0.16)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.22)",
    borderRadius: 12,
    paddingHorizontal: 11,
    paddingVertical: 8,
    gap: 4,
  },
  planCardPro: {
    backgroundColor: "rgba(255,196,0,0.20)",
    borderColor: "rgba(255,216,80,0.45)",
  },
  planCardTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space.sm },
  badgeText: { fontSize: 13.5, fontWeight: "700", color: "#fff" },
  planChip: {
    backgroundColor: "rgba(255,255,255,0.22)",
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  planChipUnlimited: { backgroundColor: "rgba(255,216,80,0.34)" },
  planChipText: { fontSize: 11.5, fontWeight: "700", color: "#fff" },
  planSubText: { fontSize: 12, color: "rgba(255,255,255,0.9)", fontWeight: "500" },
  itemsScroll: { flex: 1 },
  items: { paddingVertical: space.md, paddingHorizontal: space.sm, gap: 2 },
  item: { flexDirection: "row", alignItems: "center", gap: space.md, paddingVertical: 11, paddingHorizontal: space.lg, borderRadius: 12 },
  itemOn: { backgroundColor: colors.soft },
  bottomItems: { paddingHorizontal: space.sm, paddingBottom: space.sm, gap: 2 },
  itemIcon: { fontSize: 20, width: 28, textAlign: "center" },
  botIcon: { width: 28, height: 28, borderRadius: 14 },
  itemText: { flex: 1, fontSize: 16, fontWeight: "500", color: colors.text },
  itemTextOn: { fontWeight: "700", color: colors.accent },
  // Yangi yuklar soni — qizil doira (pastki paneldagi belgi bilan bir xil)
  badge2: { marginLeft: "auto", minWidth: 24, height: 24, borderRadius: 12, paddingHorizontal: 7, backgroundColor: colors.error, alignItems: "center", justifyContent: "center" },
  badge2Text: { color: "#fff", fontSize: 13, fontWeight: "800" },
  divider: { height: 1, backgroundColor: colors.line, marginVertical: space.sm, marginHorizontal: space.lg },
  pressed: { opacity: 0.6 },
  footer: { fontSize: 13, color: colors.hint, textAlign: "center" },
  menuButton: {
    marginLeft: 0,
    marginRight: space.md,
    width: 42,
    height: 38,
    borderRadius: 12,
    backgroundColor: colors.soft,
    borderWidth: 1.5,
    borderColor: colors.barBorder,
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    elevation: 4,
    shadowColor: colors.shadow,
    shadowOpacity: 0.18,
    shadowRadius: 5,
    shadowOffset: { width: 0, height: 2 },
  },
  menuButtonPressed: {
    opacity: 0.85,
    transform: [{ scale: 0.93 }],
  },
  burgerLine: { width: 18, height: 2.5, borderRadius: 2, backgroundColor: colors.accent },
  burgerShort: { width: 13 },
  }),
);
