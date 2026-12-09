// Kirgan foydalanuvchi qismi: yon menyu (☰) + bo'limlar. Har bo'lim — o'z pastki paneli (tabs) bilan:
//   (asosiy)    → 📋 Yuklar / 🚚 Bo'sh mashinalar · 🎛 Filtr · ⏸ Pauza («🔴 yangi yuklar» belgisi — newLoads.js)
//   sozlamalar  → «Bildirishnoma» · «Hisob sozlamalari»
//   elon        → 📝 E'lon berish (chat, yuk beruvchi)
//   haqida      → Dastur haqida (muallif, qo'llab-quvvatlash)
// Bildirishnoma: token serverga, bosilganda Yuklar / qo'ng'iroq (notify.js), ruxsat so'rash oynasi (NotifyPrompt).
// Bo'limlar orasida Stack: Android «orqaga» tugmasi oldingi bo'limga qaytaradi.
import { Stack } from "expo-router";
import { NotifyPrompt } from "../../components/NotifyPrompt.js";
import { MenuButton, SideMenuProvider } from "../../components/SideMenu.js";
import { DirectChatsProvider } from "../../directChatsContext.js";
import { NewLoadsProvider } from "../../newLoads.js";
import { useNotifications } from "../../notify.js";
import { colors } from "../../theme.js";

export default function AppLayout() {
  useNotifications(true);
  return (
    <DirectChatsProvider>
    <NewLoadsProvider>
    <SideMenuProvider>
      <Stack
        screenOptions={{
          headerShown: false,
          animation: "fade",
          contentStyle: { backgroundColor: colors.bg },
        }}
      >
        <Stack.Screen name="(asosiy)" />
        <Stack.Screen
          name="elon"
          options={{
            headerShown: true,
            title: "E'lon berish",
            headerLeft: () => <MenuButton />,
            headerStyle: { backgroundColor: colors.card },
            headerTintColor: colors.text,
            headerTitleStyle: { fontWeight: "700" },
            headerShadowVisible: true, // sarlavha chat xabarlaridan ajralib tursin (ikkalasi bir rangda edi)
          }}
        />
        <Stack.Screen
          name="chatlar"
          options={{
            headerShown: true,
            title: "Chatlar",
            headerLeft: () => <MenuButton />,
            headerStyle: { backgroundColor: colors.card },
            headerTintColor: colors.text,
            headerTitleStyle: { fontWeight: "700" },
            headerShadowVisible: true,
          }}
        />
        <Stack.Screen
          name="chat/[id]"
          options={{
            headerShown: true,
            headerBackButtonDisplayMode: "minimal",
            headerStyle: { backgroundColor: colors.card },
            headerTintColor: colors.text,
            headerTitleStyle: { fontWeight: "700" },
            headerShadowVisible: true,
          }}
        />
        <Stack.Screen name="sozlamalar" />
        <Stack.Screen
          name="guruh-qoshish"
          options={{
            headerShown: true,
            title: "Guruh qo'shish",
            headerLeft: () => <MenuButton />,
            headerStyle: { backgroundColor: colors.card },
            headerTintColor: colors.text,
            headerTitleStyle: { fontWeight: "700" },
          }}
        />
        <Stack.Screen
          name="tg-akkaunt"
          options={{
            headerShown: true,
            title: "Telegram akkaunt bog'lash",
            headerLeft: () => <MenuButton />,
            headerStyle: { backgroundColor: colors.card },
            headerTintColor: colors.text,
            headerTitleStyle: { fontWeight: "700" },
          }}
        />
        <Stack.Screen
          name="tarqatish"
          options={{
            headerShown: true,
            title: "Tarqatish guruhlari",
            headerStyle: { backgroundColor: colors.card },
            headerTintColor: colors.text,
            headerTitleStyle: { fontWeight: "700" },
          }}
        />
        <Stack.Screen
          name="obuna"
          options={{
            headerShown: true,
            title: "Obuna olish",
            headerLeft: () => <MenuButton />,
            headerStyle: { backgroundColor: colors.card },
            headerTintColor: colors.text,
            headerTitleStyle: { fontWeight: "700" },
          }}
        />
        <Stack.Screen
          name="taklif"
          options={{
            headerShown: true,
            title: "Do'stlarni taklif qilish",
            headerLeft: () => <MenuButton />,
            headerStyle: { backgroundColor: colors.card },
            headerTintColor: colors.text,
            headerTitleStyle: { fontWeight: "700" },
            headerShadowVisible: false,
          }}
        />
      </Stack>
      <NotifyPrompt />
    </SideMenuProvider>
    </NewLoadsProvider>
    </DirectChatsProvider>
  );
}
