// «📌 Qaysi guruh va kanallardan?» — botdagi «🎛 Filtr» (apps/web FeedGroups.jsx) bilan bir xil ko'rinish:
//   • 🌍 Global / 👤 Akkauntimdagi + 🌐 Ochiq / 🔒 Yopiq
//   • Guruh/kanal rasmi (/pub/avatar/source/<nomi>), bo'lmasa bosh harf + 🔒 belgisi
//   • Uzun nom 1 qatorda (sig'masa chapga-o'ngga silliq suriladi), ostida @username / ⭐ Pro uchun
//   • O'ngda: «14 ta/kun» va «👥 1.3K»
//   • Raqamli sahifalash: ‹ 1 2 3 4 5 … 26 › (20 tadan)
import { useCallback, useEffect, useMemo, useState } from "react";
import { Animated, Easing, Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { foldText } from "@yuk/shared";
import { MY_TG, getFeedSources, sourceAvatarUrl } from "../api.js";
import {
  CLOSED_PRO_HINT,
  GROUP_SCOPES,
  OWN_CLOSED_EMPTY_HINT,
  OWN_EMPTY_HINT,
  OWN_NO_ACCOUNT_HINT,
  closedHint,
  groupOptions,
  pageButtons,
  pageOf,
  scopeOptions,
  selectGroupScope,
} from "../feedGroups.js";
import { hasSource } from "../filterForm.js";
import { colors, radius, space, themed } from "../theme.js";
import { toast } from "../toast.js";
import { Button, Hint, Segmented, Spinner } from "../ui.js";

const SEARCH_FROM = 12;

// Guruh/kanal rasmi: yuklanguncha yoki rasm bo'lmasa — nomning bosh harfi, yopiq guruhda 🔒 belgisi
function SourceAvatar({ name, label, closed, selected }) {
  const [imgState, setImgState] = useState({ name, status: "loading" }); // loading | ok | none
  const status = imgState.name === name ? imgState.status : "loading";
  const letter = Array.from(String(label ?? name).replace(/^[@\s]+/, ""))[0]?.toUpperCase() ?? "•";
  return (
    <View style={[styles.avatar, selected && styles.avatarOn]}>
      {status !== "ok" ? <Text style={styles.avatarText}>{letter}</Text> : null}
      {status !== "none" ? (
        <Image
          source={{ uri: sourceAvatarUrl(name) }}
          style={[styles.avatarImg, status === "ok" && styles.avatarImgOn]}
          onLoad={() => setImgState({ name, status: "ok" })}
          onError={() => setImgState({ name, status: "none" })}
        />
      ) : null}
      {closed ? (
        <View style={styles.avatarBadge}>
          <Text style={styles.avatarBadgeText}>🔒</Text>
        </View>
      ) : null}
    </View>
  );
}

// 1 qatorli nom: sig'sa oddiy turadi, sig'masa — chapga-o'ngga sekin surilib oxirigacha ko'rsatadi
function MarqueeTitle({ text, bold }) {
  const [boxW, setBoxW] = useState(0);
  const [textW, setTextW] = useState(0);
  const shift = textW > 0 && boxW > 0 && textW - boxW > 2 ? textW - boxW + 6 : 0;
  const [x] = useState(() => new Animated.Value(0));

  useEffect(() => {
    x.setValue(0);
    if (!shift) return undefined;
    const moveMs = Math.max(1800, Math.round((shift / 35) * 1000));
    const anim = Animated.loop(
      Animated.sequence([
        Animated.delay(1400),
        Animated.timing(x, { toValue: -shift, duration: moveMs, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.delay(1400),
        Animated.timing(x, { toValue: 0, duration: moveMs, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ]),
    );
    anim.start();
    return () => anim.stop();
  }, [shift, text, x]);

  return (
    <ScrollView
      horizontal
      scrollEnabled={false}
      showsHorizontalScrollIndicator={false}
      style={styles.marqueeBox}
      onLayout={(e) => setBoxW(e.nativeEvent.layout.width)}
      onContentSizeChange={(w) => setTextW(w)}
    >
      <Animated.Text numberOfLines={1} style={[styles.rowTitle, bold && styles.rowTitleOn, { transform: [{ translateX: x }] }]}>
        {text}
      </Animated.Text>
    </ScrollView>
  );
}

// Bitta guruh qatori: chekbox + rasm + (nom + @username) + (ta/kun + 👥 a'zolar)
function GroupRow({ option, on, onPress }) {
  return (
    <Pressable
      role="checkbox"
      aria-checked={on}
      aria-disabled={option.disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        on && styles.rowOn,
        option.disabled && styles.rowLocked,
        pressed && styles.pressed,
      ]}
    >
      <View style={[styles.box, on && styles.boxOn]}>
        {on ? <Text style={styles.tick}>✓</Text> : null}
      </View>
      <SourceAvatar name={option.id} label={option.label} closed={option.closed} selected={on} />
      <View style={styles.rowMain}>
        <MarqueeTitle text={option.label} bold={on} />
        {option.note ? (
          <Text style={styles.rowNote} numberOfLines={1}>
            {option.note}
          </Text>
        ) : null}
      </View>
      {option.sub || option.sub2 ? (
        <View style={styles.rowSide}>
          {option.sub ? <Text style={styles.rowSub}>{option.sub}</Text> : null}
          {option.sub2 ? <Text style={styles.rowSub2}>{option.sub2}</Text> : null}
        </View>
      ) : null}
    </Pressable>
  );
}

// Raqamli sahifalash: ‹ 1 2 3 4 5 … 26 › + ostida «21–40 / 512»
function Pager({ page, pages, onPage, info }) {
  const go = (to) => {
    if (to === page || to < 0 || to >= pages) return;
    onPage(to);
  };
  return (
    <View style={styles.pager}>
      <View style={styles.pagerRow}>
        <Pressable
          role="button"
          disabled={page === 0}
          onPress={() => go(page - 1)}
          style={({ pressed }) => [styles.pagerBtn, page === 0 && styles.pagerBtnOff, pressed && styles.pressed]}
          aria-label="Oldingi sahifa"
        >
          <Text style={styles.pagerArrow}>‹</Text>
        </Pressable>
        {pageButtons(page, pages).map((item, i) =>
          item === "gap" ? (
            <Text key={`gap-${i}`} style={styles.pagerGap}>
              …
            </Text>
          ) : (
            <Pressable
              key={item}
              role="button"
              onPress={() => go(item)}
              style={({ pressed }) => [styles.pagerBtn, item === page && styles.pagerBtnOn, pressed && styles.pressed]}
              aria-label={`${item + 1}-sahifa`}
            >
              <Text style={[styles.pagerNum, item === page && styles.pagerNumOn]}>{item + 1}</Text>
            </Pressable>
          ),
        )}
        <Pressable
          role="button"
          disabled={page >= pages - 1}
          onPress={() => go(page + 1)}
          style={({ pressed }) => [styles.pagerBtn, page >= pages - 1 && styles.pagerBtnOff, pressed && styles.pressed]}
          aria-label="Keyingi sahifa"
        >
          <Text style={styles.pagerArrow}>›</Text>
        </Pressable>
      </View>
      <Text style={styles.pagerInfo}>{info}</Text>
    </View>
  );
}

// form — filtr formasi; max — obuna limiti; onToggle(name); onPageChange — sahifa almashganda yuqoriga surish
export function GroupPicker({ form, max: propMax = null, onToggle, onPageChange }) {
  const [state, setState] = useState({ list: [], loading: true, error: null, plan: "free", max: null, hidden: 0, hasAccount: false, attempt: 0 });
  const [kind, setKind] = useState("open"); // open — 🌐 ochiq | closed — 🔒 yopiq
  const [scope, setScope] = useState("all"); // all — 🌍 Global | own — 👤 Akkauntimdagi
  const [q, setQ] = useState("");
  const [notice, setNotice] = useState(null);
  const [accountNotice, setAccountNotice] = useState(false);
  const [pageAt, setPageAt] = useState({ key: "", page: 0 });

  const loadSources = useCallback(() => {
    let alive = true;
    Promise.all([getFeedSources(), MY_TG.get().catch(() => null)]).then(
      ([data, tgData]) => {
        if (!alive) return;
        const plan = data.plan ?? (data.pro ? "pro" : "free");
        const sources = data.sources ?? [];
        const hasAccount = tgData?.accounts ? tgData.accounts.length > 0 : (data.hasAccount ?? sources.some((s) => s.own));
        if (hasAccount) setAccountNotice(false);
        setState((s) => ({
          ...s,
          list: sources,
          loading: false,
          error: null,
          plan,
          max: data.max ?? null,
          hidden: data.hiddenClosed ?? 0,
          hasAccount,
        }));
      },
      // Ro'yxat allaqachon ochilgan bo'lsa, qaytgandagi yangilash o'tmasa ham u ekranda qoladi
      (error) => alive && setState((s) => ({ ...s, loading: false, error: s.list.length ? null : error })),
    );
    return () => {
      alive = false;
    };
  }, []);

  // Birinchi yuklash — pastdagi useFocusEffect (ikkalasi birga ishlasa ekran ochilganda so'rovlar ikki marta ketardi);
  // bu yerda faqat «Qayta urinish»
  useEffect(() => (state.attempt ? loadSources() : undefined), [loadSources, state.attempt]);
  // «➕ Guruh qo'shish» yoki «📡 Telegram akkaunt bog'lash» dan qaytganda ro'yxat va hisob holati darhol yangilansin
  useFocusEffect(loadSources);

  const activeScope = state.hasAccount ? scope : "all";
  const allOptions = useMemo(() => groupOptions(state.list, form.sources), [state.list, form.sources]);
  const options = scopeOptions(allOptions, activeScope);
  const closedCount = options.filter((o) => o.closed).length;
  const showKinds = closedCount > 0 || (activeScope === "own" && !state.loading && !state.error);
  const tab = kind === "closed" && showKinds ? "closed" : "open";
  const inTab = options.filter((o) => (tab === "closed") === o.closed);
  const query = foldText(q.trim());
  const shown = query ? inTab.filter((o) => o.search.includes(query)) : inTab;
  const pageKey = `${activeScope}|${tab}|${query}`;
  const paged = pageOf(shown, pageAt.key === pageKey ? pageAt.page : 0);

  const picked = (id) => hasSource(form, id);
  const pickedIn = (closed) => options.filter((o) => o.closed === closed && picked(o.id)).length;
  const pickedScope = (id) => scopeOptions(allOptions, id).filter((o) => picked(o.id)).length;
  const max = propMax ?? state.max; // ekran bergan chegara (rejimga qarab) — server umumiy chegarasidan ustun

  const pick = (option) => {
    if (option.disabled) {
      setNotice(CLOSED_PRO_HINT);
      toast(CLOSED_PRO_HINT);
      return;
    }
    setNotice(null);
    onToggle(option.id);
  };

  const goPage = (page) => {
    setPageAt({ key: pageKey, page });
    onPageChange?.();
  };

  if (state.loading) return <Spinner label="Guruhlar ochilyapti..." />;
  if (state.error) {
    return (
      <View style={styles.gap}>
        <Hint>Ro'yxat ochilmadi: {state.error.message}</Hint>
        <Button title="Qayta urinish" kind="secondary" onPress={() => setState((s) => ({ ...s, loading: true, attempt: s.attempt + 1 }))} />
      </View>
    );
  }

  return (
    <View style={styles.gap}>
      <Text style={styles.count}>
        Tanlangan: {form.sources.length}
        {max ? ` / ${max}` : ""} ta
      </Text>
      <Segmented
        options={GROUP_SCOPES.map(({ id, label }) => {
          const n = pickedScope(id);
          const locked = id === "own" && !state.hasAccount;
          return {
            id,
            label: `${label} · ${locked ? "🔒" : scopeOptions(allOptions, id).length}`,
            badge: n > 0 ? `✓${n}` : null,
            locked,
          };
        })}
        value={activeScope}
        onChange={(next) => {
          const res = selectGroupScope(next, state.hasAccount);
          if (res.needsAccount) {
            setAccountNotice(true);
            toast(res.message);
            return;
          }
          setAccountNotice(false);
          setScope(res.scope);
        }}
      />
      {accountNotice && !state.hasAccount ? (
        <View style={styles.accountNotice}>
          <Text style={styles.accountNoticeText}>🔒 {OWN_NO_ACCOUNT_HINT}</Text>
          <Button title="📡 Telegram akkaunt bog'lash" kind="secondary" onPress={() => router.push("/tg-akkaunt")} />
        </View>
      ) : null}
      {showKinds ? (
        <Segmented
          options={[
            { id: "open", label: `🌐 Ochiq · ${options.length - closedCount}`, badge: pickedIn(false) ? `✓${pickedIn(false)}` : null },
            { id: "closed", label: `🔒 Yopiq · ${closedCount}`, badge: pickedIn(true) ? `✓${pickedIn(true)}` : null },
          ]}
          value={tab}
          onChange={setKind}
        />
      ) : null}
      {tab === "closed" ? <Hint>{closedHint(state.plan, state.hidden)}</Hint> : null}
      {notice && tab !== "closed" ? <Hint>{notice}</Hint> : null}
      {inTab.length > SEARCH_FROM ? (
        <TextInput
          style={styles.search}
          placeholder="🔍 Guruh nomi yoki @username"
          placeholderTextColor={colors.hint}
          value={q}
          onChangeText={setQ}
          autoCorrect={false}
          autoCapitalize="none"
        />
      ) : null}
      {shown.length ? (
        <>
          <View style={styles.list}>
            {paged.items.map((o) => (
              <GroupRow key={o.id} option={o} on={picked(o.id)} onPress={() => pick(o)} />
            ))}
          </View>
          {paged.pages > 1 ? (
            <Pager page={paged.page} pages={paged.pages} onPage={goPage} info={`${paged.first}–${paged.last} / ${paged.total}`} />
          ) : null}
        </>
      ) : (
        <Hint>
          {query
            ? "Bunday guruh topilmadi."
            : activeScope === "own"
              ? tab === "closed" && options.length
                ? OWN_CLOSED_EMPTY_HINT
                : OWN_EMPTY_HINT
              : "Hozircha tanlasa bo'ladigan guruh yo'q."}
        </Hint>
      )}
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    gap: { gap: space.sm },
    list: { gap: 6 },
    count: { fontSize: 14, fontWeight: "700", color: colors.accent },
    accountNotice: {
      gap: space.sm,
      padding: space.md,
      borderRadius: radius,
      borderWidth: 1,
      borderColor: colors.barBorder,
      backgroundColor: colors.barBg,
    },
    accountNoticeText: { fontSize: 14, lineHeight: 19, color: colors.barText },
    search: {
      backgroundColor: colors.bg,
      borderRadius: radius,
      paddingHorizontal: space.md,
      paddingVertical: 10,
      fontSize: 15,
      color: colors.text,
    },
    row: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      paddingVertical: 10,
      paddingHorizontal: 10,
      borderRadius: radius,
      borderWidth: 1.5,
      borderColor: colors.line,
      backgroundColor: colors.card,
    },
    rowOn: { backgroundColor: colors.soft, borderColor: colors.accent },
    rowLocked: { opacity: 0.6 },
    pressed: { opacity: 0.75 },
    box: { width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: colors.hint, alignItems: "center", justifyContent: "center" },
    boxOn: { borderColor: colors.accent, backgroundColor: colors.accent },
    tick: { color: colors.accentText, fontSize: 14, fontWeight: "800", marginTop: -1 },
    avatar: {
      width: 36,
      height: 36,
      borderRadius: 18,
      backgroundColor: colors.soft,
      alignItems: "center",
      justifyContent: "center",
      position: "relative",
    },
    avatarOn: { backgroundColor: colors.card },
    avatarText: { fontSize: 15, fontWeight: "700", color: colors.accent },
    avatarImg: { position: "absolute", inset: 0, width: 36, height: 36, borderRadius: 18, opacity: 0 },
    avatarImgOn: { opacity: 1 },
    avatarBadge: { position: "absolute", right: -3, bottom: -3 },
    avatarBadgeText: { fontSize: 11, lineHeight: 13 },
    rowMain: { flex: 1, minWidth: 0, gap: 2 },
    marqueeBox: { width: "100%", overflow: "hidden" },
    rowTitle: { fontSize: 15, fontWeight: "500", color: colors.text },
    rowTitleOn: { fontWeight: "700", color: colors.accent },
    rowNote: { fontSize: 12, color: colors.hint },
    rowSide: { alignItems: "flex-end", gap: 2, flexShrink: 0 },
    rowSub: { fontSize: 12, color: colors.hint, fontVariant: ["tabular-nums"] },
    rowSub2: { fontSize: 11, color: colors.hint, fontVariant: ["tabular-nums"] },
    pager: { alignItems: "center", gap: 8, marginTop: 6 },
    pagerRow: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 4, width: "100%" },
    pagerBtn: {
      flex: 1,
      minWidth: 0,
      maxWidth: 42,
      height: 38,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.line,
      backgroundColor: colors.card,
      alignItems: "center",
      justifyContent: "center",
    },
    pagerBtnOn: { borderColor: colors.accent, backgroundColor: colors.accent },
    pagerBtnOff: { opacity: 0.35 },
    pagerNum: { fontSize: 14, color: colors.text, fontVariant: ["tabular-nums"] },
    pagerNumOn: { color: colors.accentText, fontWeight: "700" },
    pagerArrow: { fontSize: 20, lineHeight: 22, color: colors.text },
    pagerGap: { width: 16, textAlign: "center", color: colors.hint, fontSize: 14 },
    pagerInfo: { fontSize: 13, color: colors.hint, fontVariant: ["tabular-nums"] },
  }),
);
