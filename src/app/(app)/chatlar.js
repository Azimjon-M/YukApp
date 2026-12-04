// «💬 Chatlar»: tepada @username bo'yicha qidiruv, pinlangan Sarvar (Agent) va pastida yozishmalar ro'yxati.
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, FlatList, Pressable, RefreshControl, StyleSheet, Text, TextInput, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { PLANS } from "@yuk/shared";
import { searchChatUsers } from "../../api.js";
import { PeerAvatar } from "../../components/PeerAvatar.js";
import { cleanUsernameQuery, formatChatListTime, peerTitle } from "../../directChats.js";
import { useDirectChats } from "../../directChatsContext.js";
import { colors, radius, space, themed } from "../../theme.js";
import { Spinner } from "../../ui.js";

const LIST_POLL_MS = 5_000;

function PinnedAgentCard({ pinned, onPress }) {
  if (!pinned) return null;
  const { peer, info, last, unread, quota } = pinned;
  const plan = PLANS[quota?.plan] ?? PLANS.free;
  const limited = quota && quota.remaining <= 0;
  const preview = last ? `${last.from === "me" ? "Siz: " : ""}${last.text}` : info;

  return (
    <Pressable role="button" onPress={onPress} style={({ pressed }) => [styles.pinCard, pressed && styles.pressed]}>
      <View style={styles.pinAvatarWrap}>
        <PeerAvatar chatId={peer.chatId} name={peer.name} username={peer.username} size={50} />
        <View style={styles.pinDot}>
          <Text style={styles.pinDotText}>📌</Text>
        </View>
      </View>

      <View style={styles.rowBody}>
        <View style={styles.rowTop}>
          <View style={styles.pinNameRow}>
            <Text style={styles.rowTitle} numberOfLines={1}>
              {peer.name || "Sarvar"}
            </Text>
            <View style={styles.agentBadge}>
              <Text style={styles.agentBadgeText}>Agent</Text>
            </View>
          </View>
          {last ? <Text style={styles.rowTime}>{formatChatListTime(last.at)}</Text> : null}
        </View>

        <Text style={styles.pinInfo} numberOfLines={2}>
          {info}
        </Text>

        <View style={styles.pinMeta}>
          <Text style={[styles.rowPreview, last && styles.pinLast]} numberOfLines={1}>
            {last ? preview : `@${peer.username}`}
          </Text>
          {quota ? (
            <View style={[styles.quotaChip, limited && styles.quotaChipFull]}>
              <Text style={[styles.quotaChipText, limited && styles.quotaChipTextFull]}>
                {[plan.icon, `${quota.used}/${quota.limit}`].filter(Boolean).join(" ")}
              </Text>
            </View>
          ) : null}
          {unread > 0 ? (
            <View style={styles.unreadBadge}>
              <Text style={styles.unreadText}>{unread > 99 ? "99+" : unread}</Text>
            </View>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}

export default function ChatlarScreen() {
  const insets = useSafeAreaInsets();
  const { pinned, chats, refresh } = useDirectChats();
  const [queryText, setQueryText] = useState("");
  const [searchState, setSearchState] = useState({ q: "", items: [] });
  const [refreshing, setRefreshing] = useState(false);
  const searchSeq = useRef(0);

  const q = cleanUsernameQuery(queryText);
  const searching = Boolean(q) && searchState.q !== q;
  const results = searchState.q === q ? searchState.items : [];

  useFocusEffect(
    useCallback(() => {
      refresh();
      const timer = setInterval(() => {
        if (AppState.currentState === "active") refresh();
      }, LIST_POLL_MS);
      const sub = AppState.addEventListener("change", (next) => {
        if (next === "active") refresh();
      });
      return () => {
        clearInterval(timer);
        sub.remove();
      };
    }, [refresh]),
  );

  useEffect(() => {
    const seq = ++searchSeq.current;
    if (!q) return undefined;
    const timer = setTimeout(() => {
      searchChatUsers(q)
        .then((data) => {
          if (searchSeq.current === seq) setSearchState({ q, items: data?.items ?? [] });
        })
        .catch(() => {
          // aloqa xatosi «topilmadi» deb ko'rsatilmaydi
          if (searchSeq.current === seq) setSearchState({ q, items: [], failed: true });
        });
    }, 220);
    return () => clearTimeout(timer);
  }, [q]);

  const onRefresh = async () => {
    setRefreshing(true);
    await refresh();
    setRefreshing(false);
  };

  const openChat = (peer, extraName) => {
    router.push({
      pathname: "/chat/[id]",
      params: {
        id: String(peer.chatId),
        name: String(extraName ?? peer.name ?? ""),
        username: String(peer.username ?? ""),
      },
    });
  };

  return (
    <View style={styles.page}>
      {/* Tepa: @username bo'yicha qidiruv */}
      <View style={styles.searchWrap}>
        <View style={styles.searchBox}>
          <Text style={styles.searchAt}>@</Text>
          <TextInput
            style={styles.searchInput}
            value={queryText}
            onChangeText={setQueryText}
            placeholder="username bo'yicha qidirish…"
            placeholderTextColor={colors.hint}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="search"
          />
          {queryText ? (
            <Pressable role="button" aria-label="Qidiruvni tozalash" onPress={() => setQueryText("")} hitSlop={8} style={styles.clearBtn}>
              <Text style={styles.clearText}>✕</Text>
            </Pressable>
          ) : null}
        </View>
      </View>

      {q ? (
        <View style={styles.body}>
          <Text style={styles.sectionLabel}>Qidiruv natijalari</Text>
          {searching ? (
            <View style={styles.center}>
              <Spinner />
            </View>
          ) : (
            <FlatList
              data={results}
              keyExtractor={(item) => String(item.chatId)}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + space.lg }]}
              renderItem={({ item }) => (
                <Pressable role="button" onPress={() => openChat(item)} style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
                  <PeerAvatar chatId={item.chatId} name={item.name} username={item.username} size={46} />
                  <View style={styles.rowBody}>
                    <Text style={styles.rowTitle} numberOfLines={1}>
                      {peerTitle(item)}
                    </Text>
                    <Text style={styles.rowUser} numberOfLines={1}>
                      @{item.username}
                    </Text>
                  </View>
                  <View style={styles.writePill}>
                    <Text style={styles.writePillText}>Yozish →</Text>
                  </View>
                </Pressable>
              )}
              ListEmptyComponent={
                <View style={styles.emptyCard}>
                  <Text style={styles.emptyTitle}>{searchState.failed ? "Qidirib bo‘lmadi" : `«@${q}» topilmadi`}</Text>
                  <Text style={styles.emptyHint}>
                    {searchState.failed
                      ? "Server bilan aloqa yo‘q. Internetni tekshirib, qaytadan yozib ko‘ring."
                      : "Foydalanuvchi bot yoki ilovada @username bilan ro‘yxatdan o‘tgan bo‘lishi kerak."}
                  </Text>
                </View>
              }
            />
          )}
        </View>
      ) : (
        <FlatList
          data={chats}
          keyExtractor={(item) => String(item.peer.chatId)}
          keyboardShouldPersistTaps="handled"
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.accent} />}
          contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + space.lg }]}
          ListHeaderComponent={
            <View style={styles.headerBlock}>
              <PinnedAgentCard
                pinned={pinned}
                onPress={() => pinned && openChat(pinned.peer, "Sarvar · Agent")}
              />
              {chats.length ? <Text style={styles.sectionLabelInline}>Yozishmalar</Text> : null}
            </View>
          }
          renderItem={({ item }) => {
            const { peer, last, unread } = item;
            const preview = `${last.from === "me" ? "Siz: " : ""}${last.text}`;
            const tick = last.from === "me" ? (last.read ? "✓✓ " : "✓ ") : "";
            return (
              <Pressable role="button" onPress={() => openChat(peer)} style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
                <PeerAvatar chatId={peer.chatId} name={peer.name} username={peer.username} size={48} />
                <View style={styles.rowBody}>
                  <View style={styles.rowTop}>
                    <Text style={styles.rowTitle} numberOfLines={1}>
                      {peerTitle(peer)}
                    </Text>
                    <Text style={styles.rowTime}>
                      {tick}
                      {formatChatListTime(last.at)}
                    </Text>
                  </View>
                  <View style={styles.rowBottom}>
                    <Text style={[styles.rowPreview, unread > 0 && styles.rowPreviewBold]} numberOfLines={1}>
                      {preview}
                    </Text>
                    {unread > 0 ? (
                      <View style={styles.unreadBadge}>
                        <Text style={styles.unreadText}>{unread > 99 ? "99+" : unread}</Text>
                      </View>
                    ) : null}
                  </View>
                </View>
              </Pressable>
            );
          }}
          ListEmptyComponent={
            <View style={styles.emptyCard}>
              <Text style={styles.emptyTitle}>💬 Shaxsiy yozishmalar hali yo‘q</Text>
              <Text style={styles.emptyHint}>
                Yuqoridagi qidiruvga @username yozib foydalanuvchi toping yoki Sarvar agentiga murojaat qiling.
              </Text>
            </View>
          }
        />
      )}
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    page: { flex: 1, backgroundColor: colors.bg },
    searchWrap: {
      backgroundColor: colors.card,
      paddingHorizontal: space.md,
      paddingVertical: space.sm + 2,
      borderBottomWidth: 1,
      borderBottomColor: colors.line,
    },
    searchBox: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: colors.bg,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.line,
      paddingHorizontal: space.md,
      minHeight: 44,
    },
    searchAt: { fontSize: 17, fontWeight: "700", color: colors.accent, marginRight: 4 },
    searchInput: { flex: 1, fontSize: 15, color: colors.text, paddingVertical: 8 },
    clearBtn: {
      width: 24,
      height: 24,
      borderRadius: 12,
      backgroundColor: colors.line,
      alignItems: "center",
      justifyContent: "center",
    },
    clearText: { fontSize: 12, fontWeight: "700", color: colors.text },
    body: { flex: 1 },
    headerBlock: { gap: space.xs, paddingTop: space.xs },
    sectionLabel: {
      fontSize: 12,
      fontWeight: "700",
      color: colors.hint,
      textTransform: "uppercase",
      paddingHorizontal: space.lg,
      paddingTop: space.md,
      paddingBottom: space.xs,
    },
    sectionLabelInline: {
      fontSize: 12,
      fontWeight: "700",
      color: colors.hint,
      textTransform: "uppercase",
      paddingHorizontal: space.xs,
      paddingTop: space.sm,
    },
    center: { flex: 1, alignItems: "center", justifyContent: "center" },
    list: { paddingHorizontal: space.md, paddingTop: space.xs, gap: space.sm, flexGrow: 1 },
    pinCard: {
      flexDirection: "row",
      alignItems: "center",
      gap: space.md,
      backgroundColor: colors.soft,
      borderRadius: radius,
      padding: space.md,
      borderWidth: 1.5,
      borderColor: colors.barBorder,
    },
    pinAvatarWrap: { position: "relative" },
    pinDot: {
      position: "absolute",
      right: -3,
      bottom: -2,
      width: 20,
      height: 20,
      borderRadius: 10,
      backgroundColor: colors.card,
      borderWidth: 1,
      borderColor: colors.barBorder,
      alignItems: "center",
      justifyContent: "center",
    },
    pinDotText: { fontSize: 11 },
    pinNameRow: { flex: 1, flexDirection: "row", alignItems: "center", gap: space.xs + 2 },
    agentBadge: {
      backgroundColor: colors.accent,
      borderRadius: 8,
      paddingHorizontal: 7,
      paddingVertical: 2,
    },
    agentBadgeText: { fontSize: 11, fontWeight: "700", color: "#fff" },
    pinInfo: { fontSize: 13, lineHeight: 18, color: colors.barText, fontWeight: "600" },
    pinMeta: { flexDirection: "row", alignItems: "center", gap: space.sm },
    pinLast: { color: colors.text },
    quotaChip: {
      backgroundColor: colors.card,
      borderWidth: 1,
      borderColor: colors.barBorder,
      borderRadius: 8,
      paddingHorizontal: 7,
      paddingVertical: 2,
    },
    quotaChipFull: {
      backgroundColor: colors.warnBg,
      borderColor: colors.warnBorder,
    },
    quotaChipText: { fontSize: 11.5, fontWeight: "700", color: colors.accent },
    quotaChipTextFull: { color: colors.warnText },
    row: {
      flexDirection: "row",
      alignItems: "center",
      gap: space.md,
      backgroundColor: colors.card,
      borderRadius: radius,
      padding: space.md,
      borderWidth: 1,
      borderColor: colors.line,
    },
    pressed: { opacity: 0.72 },
    rowBody: { flex: 1, gap: 4 },
    rowTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space.sm },
    rowBottom: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space.sm },
    rowTitle: { flexShrink: 1, fontSize: 15.5, fontWeight: "700", color: colors.text },
    rowUser: { fontSize: 13.5, color: colors.accent, fontWeight: "500" },
    rowTime: { fontSize: 12, color: colors.hint },
    rowPreview: { flex: 1, fontSize: 13.5, color: colors.hint },
    rowPreviewBold: { color: colors.text, fontWeight: "600" },
    unreadBadge: {
      minWidth: 22,
      height: 22,
      borderRadius: 11,
      paddingHorizontal: 6,
      backgroundColor: colors.accent,
      alignItems: "center",
      justifyContent: "center",
    },
    unreadText: { fontSize: 12, fontWeight: "800", color: "#fff" },
    writePill: { backgroundColor: colors.soft, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10 },
    writePillText: { fontSize: 12.5, fontWeight: "700", color: colors.accent },
    emptyCard: {
      marginTop: space.xs,
      backgroundColor: colors.card,
      borderRadius: radius,
      padding: space.xl,
      borderWidth: 1,
      borderColor: colors.line,
      alignItems: "center",
      gap: 6,
    },
    emptyTitle: { fontSize: 16, fontWeight: "700", color: colors.text, textAlign: "center" },
    emptyHint: { fontSize: 14, lineHeight: 20, color: colors.hint, textAlign: "center" },
  }),
);
