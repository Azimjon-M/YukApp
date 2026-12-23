// «🌐 Hamma guruhlar» ostidagi belgilar: 🌐 Ochiq guruhlar · 🔒 Yopiq guruhlarim · 🔐 Boshqa yopiq guruhlar — bir nechtasi birga
// (Azimjon, 2026-12-23: «birdaniga tanlab bo'lsin»). Guruhlar ro'yxati emas, qoida: yangi guruh o'zi kiradi, soni cheklanmagan.
// Obunada yopig'i 🔒 bilan ko'rinadi, bosilsa — obuna sahifasi. Qoidalar — @yuk/shared roles.js (bot va server ham shu bilan)
import { useCallback, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { FEED_SCOPES, activeScopes, availableScopes, toggleScope } from "@yuk/shared";
import { getFeedSources } from "../api.js";
import { scopeCounts, scopeSub } from "../feedGroups.js";
import { colors, space, themed } from "../theme.js";
import { toast } from "../toast.js";
import { CheckRow } from "../ui.js";

export function ScopePicker({ plan, scopes, onChange }) {
  const [counts, setCounts] = useState(null); // sonlar yuklanmasa ham tanlash ishlayveradi
  useFocusEffect(
    useCallback(() => {
      let alive = true;
      getFeedSources().then((data) => alive && setCounts(scopeCounts(data)), () => {});
      return () => {
        alive = false;
      };
    }, []),
  );
  const open = availableScopes(plan);
  const on = activeScopes(plan, scopes);

  const press = (id) => {
    if (!open.includes(id)) return router.push("/obuna");
    const next = toggleScope(plan, scopes, id);
    if (next) onChange(next);
    else toast("Kamida bittasi belgilangan bo'lsin");
  };

  return (
    <View style={styles.box}>
      {FEED_SCOPES.map((s) => {
        const locked = !open.includes(s.id);
        const n = counts?.[s.id];
        return (
          <CheckRow
            key={s.id}
            title={`${s.icon} ${s.name}${n == null ? "" : ` · ${n}`}`}
            sub={scopeSub(s.id, { locked, count: n })}
            on={on.includes(s.id)}
            onPress={() => press(s.id)}
            right={locked ? <Text style={styles.more}>›</Text> : null}
          />
        );
      })}
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    box: { gap: space.sm, marginLeft: space.md, paddingLeft: space.sm, borderLeftWidth: 2, borderLeftColor: colors.accent },
    more: { fontSize: 20, color: colors.hint },
  }),
);
