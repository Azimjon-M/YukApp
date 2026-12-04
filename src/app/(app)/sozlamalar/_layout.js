// Sozlamalar bo'limi. Pastda: «Bildirishnoma» · «Hisob» · «Bog'lanish» · «Haqida» (oxirgi ikkisi 2026-12-03 gacha yon menyuda edi).
import { Tabs } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { sectionTabOptions, tabIcon } from "../../../components/sectionTabs.js";

export default function SettingsTabs() {
  const insets = useSafeAreaInsets();
  return (
    // 4 ta tab: yozuvlar («Bildirishnoma») sig'ishi uchun oraliq torroq, harf sal kichikroq
    <Tabs
      screenOptions={() => {
        const base = sectionTabOptions(insets);
        return { ...base, tabBarItemStyle: { ...base.tabBarItemStyle, marginHorizontal: 3 }, tabBarLabelStyle: { ...base.tabBarLabelStyle, fontSize: 11 } };
      }}
    >
      <Tabs.Screen name="index" options={{ title: "Bildirishnoma", tabBarLabel: "Bildirishnoma", tabBarIcon: tabIcon("🔔") }} />
      <Tabs.Screen name="hisob" options={{ title: "Hisob sozlamalari", tabBarLabel: "Hisob", tabBarIcon: tabIcon("👤") }} />
      <Tabs.Screen name="boglanish" options={{ title: "Bog'lanish", tabBarLabel: "Bog'lanish", tabBarIcon: tabIcon("📞") }} />
      <Tabs.Screen name="haqida" options={{ title: "Dastur haqida", tabBarLabel: "Haqida", tabBarIcon: tabIcon("ℹ️") }} />
    </Tabs>
  );
}
