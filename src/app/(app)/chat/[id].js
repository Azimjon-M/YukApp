// Shaxsiy chat sahifasi — /chat/[id]
import { useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Stack, useLocalSearchParams } from "expo-router";
import { DirectChat } from "../../../components/DirectChat.js";
import { PeerAvatar } from "../../../components/PeerAvatar.js";
import { peerTitle } from "../../../directChats.js";
import { colors, space, themed } from "../../../theme.js";

function ChatHeader({ peer }) {
  return (
    <View style={styles.head}>
      <PeerAvatar chatId={peer.chatId} name={peer.name} username={peer.username} size={36} />
      <View style={styles.headText}>
        <Text style={styles.headName} numberOfLines={1}>
          {peerTitle(peer)}
        </Text>
        {peer.username ? (
          <Text style={styles.headUser} numberOfLines={1}>
            @{String(peer.username).replace(/^@+/, "")}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

export default function ChatRoomScreen() {
  const params = useLocalSearchParams();
  const peerId = Number(params.id);
  const initialPeer = useMemo(
    () => ({
      chatId: peerId,
      name: typeof params.name === "string" && params.name ? params.name : null,
      username: typeof params.username === "string" && params.username ? params.username : null,
    }),
    [peerId, params.name, params.username],
  );
  const [peer, setPeer] = useState(initialPeer);

  return (
    <>
      <Stack.Screen
        options={{
          headerShown: true,
          headerTitle: () => <ChatHeader peer={peer} />,
        }}
      />
      <DirectChat peerId={peerId} initialPeer={initialPeer} onPeer={setPeer} />
    </>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    head: { flexDirection: "row", alignItems: "center", gap: space.sm + 2, maxWidth: 250 },
    headText: { flex: 1, justifyContent: "center" },
    headName: { fontSize: 16, fontWeight: "700", color: colors.text },
    headUser: { fontSize: 12.5, color: colors.hint },
  }),
);
