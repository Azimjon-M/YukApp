// Shaxsiy chatlardagi o'qilmagan xabarlar soni, pinlangan agent (Sarvar) va ro'yxat keshi.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { AppState } from "react-native";
import { getDirectChats } from "./api.js";
import { useSession } from "./session.js";

const POLL_MS = 25_000;

const DirectChatsContext = createContext({
  pinned: null,
  chats: [],
  unreadTotal: 0,
  refresh: async () => {},
  applySnapshot: () => {},
  clearPeerUnread: () => {},
});

export const useDirectChats = () => useContext(DirectChatsContext);

export function DirectChatsProvider({ children }) {
  const { me } = useSession();
  const signedIn = Boolean(me?.chatId);
  const [pinned, setPinned] = useState(null);
  const [chats, setChats] = useState([]);
  const [unreadTotal, setUnreadTotal] = useState(0);
  const flying = useRef(0); // ketayotgan so'rov boshlangan vaqt (0 — yo'q)

  const applySnapshot = useCallback((data) => {
    if (!data) return;
    // O'zgarmagan bo'lsa eski obyekt qoladi — har so'rovda yon menyu va chatlar ro'yxati bekorga qayta chizilmasin
    const keep = (next) => (prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next);
    if ("pinned" in data) setPinned(keep(data.pinned ?? null));
    if (Array.isArray(data.chats)) setChats(keep(data.chats));
    if (typeof data.unreadTotal === "number") setUnreadTotal(data.unreadTotal);
  }, []);

  const refresh = useCallback(async () => {
    if (!signedIn) return null;
    // Oldingi so'rov hali javob bermagan — yangisi yuborilmaydi (sekin internetda ustma-ust yig'ilmasin)
    if (flying.current && Date.now() - flying.current < 15_000) return null;
    flying.current = Date.now();
    try {
      const data = await getDirectChats({ retry: false, timeout: 10_000 });
      applySnapshot(data);
      return data;
    } catch {
      return null;
    } finally {
      flying.current = 0;
    }
  }, [signedIn, applySnapshot]);

  const clearPeerUnread = useCallback((peerId) => {
    const id = Number(peerId);
    let dropped = 0;
    setPinned((cur) => {
      if (!cur || Number(cur.peer?.chatId) !== id || !cur.unread) return cur;
      dropped += cur.unread;
      return { ...cur, unread: 0 };
    });
    // O'qilmagani yo'q bo'lsa ro'yxatning o'zi qaytadi — ochiq chat har so'rovda butun ilovani qayta chizdirmasin
    setChats((list) =>
      list.some((c) => Number(c.peer?.chatId) === id && c.unread)
        ? list.map((c) => {
            if (Number(c.peer?.chatId) !== id || !c.unread) return c;
            dropped += c.unread;
            return { ...c, unread: 0 };
          })
        : list,
    );
    if (dropped > 0) setUnreadTotal((n) => Math.max(0, n - dropped));
  }, []);

  useEffect(() => {
    if (!signedIn) return undefined;
    const first = setTimeout(refresh, 0);
    const timer = setInterval(() => {
      if (AppState.currentState === "active") refresh();
    }, POLL_MS);
    const sub = AppState.addEventListener("change", (next) => {
      if (next === "active") refresh();
    });
    return () => {
      clearTimeout(first);
      clearInterval(timer);
      sub.remove();
    };
  }, [signedIn, refresh]);

  const value = useMemo(
    () => ({
      pinned: signedIn ? pinned : null,
      chats: signedIn ? chats : [],
      unreadTotal: signedIn ? unreadTotal : 0,
      refresh,
      applySnapshot,
      clearPeerUnread,
    }),
    [signedIn, pinned, chats, unreadTotal, refresh, applySnapshot, clearPeerUnread],
  );
  return <DirectChatsContext.Provider value={value}>{children}</DirectChatsContext.Provider>;
}
