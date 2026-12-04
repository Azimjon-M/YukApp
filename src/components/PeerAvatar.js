// Foydalanuvchi rasmi (/pub/me/chats/avatar/:peerId); bo'lmasa — ism/username bosh harfi.
import { useState } from "react";
import { Image, StyleSheet, Text, View } from "react-native";
import { chatAvatarSource } from "../api.js";
import { peerInitial } from "../directChats.js";
import { colors, themed } from "../theme.js";

export function PeerAvatar({ chatId, name, username, size = 46 }) {
  const key = String(chatId ?? "");
  const [imgState, setImgState] = useState({ key, status: "loading" }); // loading | ok | none
  const status = imgState.key === key ? imgState.status : "loading";
  const box = { width: size, height: size, borderRadius: size / 2 };

  return (
    <View style={[styles.wrap, box]}>
      {status !== "ok" ? (
        <Text style={[styles.letter, { fontSize: Math.round(size * 0.42) }]}>{peerInitial({ name, username })}</Text>
      ) : null}
      {key && status !== "none" ? (
        <Image
          source={chatAvatarSource(chatId)}
          style={[styles.img, box, status === "ok" && styles.imgOn]}
          onLoad={() => setImgState({ key, status: "ok" })}
          onError={() => setImgState({ key, status: "none" })}
        />
      ) : null}
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    wrap: {
      backgroundColor: colors.soft,
      borderWidth: 1,
      borderColor: colors.barBorder,
      alignItems: "center",
      justifyContent: "center",
      overflow: "hidden",
    },
    letter: { fontWeight: "800", color: colors.accent },
    img: { position: "absolute", top: 0, left: 0, opacity: 0 },
    imgOn: { opacity: 1 },
  }),
);
