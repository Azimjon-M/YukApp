// «📡 Telegram akkaunt bog'lash» (yon menyu): foydalanuvchi o'z Telegram akkauntini ulaydi, Auto scan ishga tushiradi
// va Filtrda «👤 Akkauntimdagi» bo'limida o'sha akkaunt guruhlaridan tanlaydi (/pub/me/tg-accounts).
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Alert, AppState, KeyboardAvoidingView, Linking, Platform, RefreshControl, Share, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import * as Clipboard from "expo-clipboard";
import { router, useFocusEffect } from "expo-router";
import { API_URL, MY_TG } from "../../api.js";
import { Section, settingsStyles, usePullRefresh } from "../../components/settingsUi.js";
import { ACTIVE_STEPS, RESEND_TO, accountError, accountStatus, accountWho, codeWhere, myScanView, qrMatrix } from "../../tgAccounts.js";
import { colors, radius, space, themed } from "../../theme.js";
import { toast } from "../../toast.js";
import { Button, Hint, Notice, Spinner } from "../../ui.js";

const POLL_MS = 10_000;
const QR_POLL_MS = 3_000;

function AutoScanBlock({ account, onScan }) {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState(null);
  const view = myScanView(account.scan);
  if (account.status !== "ok" || !account.scan) return null;

  const start = async () => {
    setBusy(true);
    setNote(null);
    try {
      const { scan } = await onScan(account.name);
      if (!scan.running && !scan.pending) {
        setNote("Tekshiriladigan yangi guruh yo'q — hammasi allaqachon ko'rilgan.");
      } else {
        toast("🔎 Auto scan boshlandi");
      }
    } catch (error) {
      setNote(error.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.scanBox}>
      {view?.lines.map((line) => (
        <Text key={line} style={styles.scanLine}>
          {line}
        </Text>
      ))}
      <Button
        title={view?.running ? "🔎 Tekshirilyapti…" : busy ? "Boshlanyapti…" : "🔎 Auto scan"}
        onPress={start}
        disabled={busy || view?.running}
        busy={busy}
      />
      {!view?.running ? (
        <Hint>Akkaunt a'zo bo'lgan guruh va kanallar tekshiriladi: yuk e'lonlari borlari kuzatuvga olinadi va Filtrda chiqadi.</Hint>
      ) : null}
      {note ? <Hint>{note}</Hint> : null}
    </View>
  );
}

function AccountCard({ account, onRelogin, onScan }) {
  const status = accountStatus(account);
  const who = accountWho(account) || "Telegram akkaunt";
  const err = status.problem ? accountError(account) : "";
  return (
    <View style={styles.accountCard}>
      <View style={styles.rowTop}>
        <Text style={styles.accountName} numberOfLines={1}>
          {who}
        </Text>
        <View style={[styles.badge, status.problem ? styles.badgeBad : styles.badgeGood]}>
          <Text style={[styles.badgeText, status.problem ? styles.badgeBadText : styles.badgeGoodText]}>
            {status.icon} {status.label}
          </Text>
        </View>
      </View>
      <Hint>
        {account.dialogs} ta guruh/kanalga a'zo · {account.sources} ta manbani o'qiydi
      </Hint>
      <AutoScanBlock account={account} onScan={onScan} />
      {err ? <Text style={styles.error}>{err}</Text> : null}
      {status.hint ? <Hint>{status.hint}</Hint> : null}
      {status.relogin ? (
        <Button title="🔑 Qayta kirish" kind="secondary" onPress={() => onRelogin(account.name)} />
      ) : null}
    </View>
  );
}

function DesktopLinkBox() {
  const [state, setState] = useState(null); // null | "busy" | { url } | { error }
  const make = async () => {
    setState("busy");
    try {
      const { token } = await MY_TG.desktopLink();
      setState({ url: `${API_URL}/?v=akkaunt&t=${encodeURIComponent(token)}` });
    } catch (error) {
      setState({ error: error.message });
    }
  };

  if (!state || state === "busy" || state.error) {
    return (
      <View style={styles.gap}>
        <Button title="🔗 Havola orqali (kompyuterda ochish)" kind="secondary" busy={state === "busy"} onPress={make} />
        <Hint>Telefoningiz bitta bo'lsa: havolani kompyuterda oching — QR o'sha yerda chiqadi, telefon bilan skanerlaysiz.</Hint>
        {state?.error ? <Text style={styles.error}>{state.error}</Text> : null}
      </View>
    );
  }

  const copy = async () => {
    try {
      await Clipboard.setStringAsync(state.url);
      toast("✅ Havola nusxalandi");
    } catch {
      // nusxalanmasa ham foydalanuvchi ko'rib turibdi
    }
  };
  const shareSystem = () => Share.share({ message: `Kompyuterda oching — Telegram akkaunt bog'lash:\n${state.url}` }).catch(() => {});
  const shareTelegram = () => {
    const share = `https://t.me/share/url?url=${encodeURIComponent(state.url)}&text=${encodeURIComponent("Kompyuterda oching — Telegram akkaunt ulash")}`;
    Linking.openURL(share).catch(() => {});
  };

  return (
    <View style={styles.linkBox}>
      <Hint>1. Havolani kompyuteringizga yuboring yoki nusxalang:</Hint>
      <Text style={styles.urlText} selectable>
        {state.url}
      </Text>
      <View style={styles.rowBtns}>
        <Button title="📋 Nusxa olish" kind="secondary" style={styles.flexBtn} onPress={copy} />
        <Button title="📤 Ulashish" kind="secondary" style={styles.flexBtn} onPress={shareSystem} />
      </View>
      <Button title="✈️ Telegramga yuborish" kind="secondary" onPress={shareTelegram} />
      <Hint>2. Kompyuterda havolani oching va «📷 QR orqali» ni bosing.</Hint>
      <Hint>3. Telegram → Sozlamalar → Qurilmalar → «Qurilma ulash» dan QR'ni skanerlang. Havola 1 soat amal qiladi.</Hint>
    </View>
  );
}

// memo: ekran har 3 soniyada yangilanadi — QR (minglab katakcha) faqat matni o'zgarganda qayta chiziladi
const QrCodeView = memo(function QrCodeView({ text }) {
  const qr = useMemo(() => qrMatrix(text), [text]);
  if (!qr) return null;
  const cell = Math.max(4, Math.floor(200 / qr.size));
  const quiet = cell * 3;
  return (
    <View style={[styles.qrWrap, { padding: quiet }]} accessibilityLabel="Kirish uchun QR kod">
      <View>
        {qr.rows.map((row, y) => (
          <View key={y} style={styles.qrRow}>
            {row.map((on, x) => (
              <View key={x} style={{ width: cell, height: cell, backgroundColor: on ? "#000000" : "#ffffff" }} />
            ))}
          </View>
        ))}
      </View>
    </View>
  );
});

function QrStep({ login, busy, onCancel }) {
  return (
    <Section title="📷 Kodsiz kirish — QR'ni skanerlang">
      <Hint>Qo'shilayotgan akkaunt ochiq turgan boshqa telefonda: Telegram → Sozlamalar → Qurilmalar → «Qurilma ulash» (Link Desktop Device) ni bosib, shu QR kodni skanerlang.</Hint>
      {login.qrUrl ? <QrCodeView text={login.qrUrl} /> : <Spinner label="QR tayyorlanyapti…" />}
      <Hint>QR har ~30 soniyada o'zi yangilanadi. Tasdiqlangach shu yerda «✅ bog'landi» chiqadi (2FA bo'lsa — parol so'raladi).</Hint>
      <Hint>Telefon bitta bo'lsa — «Bekor qilish» ni bosib, raqam va kod bilan yoki kompyuter havolasi orqali kiring.</Hint>
      <Button title="Bekor qilish" kind="secondary" disabled={busy} onPress={onCancel} />
    </Section>
  );
}

function StartForm({ reloginName, busy, error, onSubmit, onQr, onCancel }) {
  const [phone, setPhone] = useState("");
  return (
    <Section title={reloginName ? `🔑 «${reloginName}» — qayta kirish` : "➕ Yangi Telegram akkaunt"}>
      <Hint>Tizim shu akkaunt a'zo bo'lgan guruhlarni (yopiqlarini ham) o'qiydi. Iloji bo'lsa alohida raqamdagi akkauntni bog'lang.</Hint>
      <Hint>⚠️ Akkaunt sessiyasi serverimizda saqlanadi. Istalgan vaqt Telegram → «Sozlamalar → Qurilmalar» dan seansni yopib, ulanishni bekor qilasiz.</Hint>

      <Button title="📷 QR orqali (kodsiz)" busy={busy} disabled={busy} onPress={onQr} />
      <Hint>Kod kutish shart emas: QR'ni akkaunt ochiq turgan boshqa telefon skanerlaydi.</Hint>

      {!reloginName ? (
        <>
          <View style={styles.orLine} />
          <DesktopLinkBox />
        </>
      ) : null}

      <View style={styles.orLine} />
      <Text style={styles.label}>yoki raqam va kod bilan:</Text>
      <TextInput
        style={styles.input}
        value={phone}
        onChangeText={setPhone}
        placeholder="+998 90 123 45 67"
        placeholderTextColor={colors.hint}
        keyboardType="phone-pad"
        autoComplete="tel"
        returnKeyType="send"
        onSubmitEditing={() => phone.trim() && onSubmit(phone)}
      />
      {error ? <Text style={styles.error}>{error}</Text> : null}

      <View style={styles.rowBtns}>
        <Button title="📨 Kod yuborish" kind="secondary" style={styles.flexBtn} busy={busy} disabled={busy || !phone.trim()} onPress={() => onSubmit(phone)} />
        <Button title="Bekor qilish" kind="secondary" style={styles.flexBtn} disabled={busy} onPress={onCancel} />
      </View>
    </Section>
  );
}

function CodeStep({ login, busy, error, onSubmit, onResend, onCancel }) {
  const [code, setCode] = useState("");
  const canResend = (login.resends ?? 0) < 3 && Boolean(login.next);
  return (
    <Section title={`🔑 «${login.name}» — kodni kiriting`}>
      <Text style={styles.lead}>{codeWhere(login)}</Text>
      {login.via === "app" ? (
        <Hint>Kod SMS bo'lib emas, Telegram'ning o'zida keladi: shu raqamli akkaunt ochiq turgan Telegram'da «Telegram» nomli rasmiy chatni oching.</Hint>
      ) : null}
      {canResend ? (
        <Button
          title={`🔁 Kod kelmadimi? ${login.next && RESEND_TO[login.next] ? `${RESEND_TO[login.next]} yuborish` : "Qayta yuborish"}${login.resendIn > 0 ? ` (${login.resendIn} s)` : ""}`}
          kind="secondary"
          disabled={busy}
          onPress={onResend}
        />
      ) : null}
      <Text style={styles.label}>Kod</Text>
      <TextInput
        style={styles.input}
        value={code}
        onChangeText={setCode}
        placeholder={login.codeLength ? "•".repeat(login.codeLength) : "12345"}
        placeholderTextColor={colors.hint}
        keyboardType="number-pad"
        maxLength={40}
        autoFocus
        returnKeyType="done"
        onSubmitEditing={() => code.trim() && onSubmit(code)}
      />
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Hint>⚠️ Kodni faqat shu yerga kiriting — hech kimga va Telegram chatga yubormang (chatga yozilgan kodni Telegram bekor qiladi).</Hint>
      <View style={styles.rowBtns}>
        <Button title="Kirish" style={styles.flexBtn} busy={busy} disabled={busy || !code.trim()} onPress={() => onSubmit(code)} />
        <Button title="Bekor qilish" kind="secondary" style={styles.flexBtn} disabled={busy} onPress={onCancel} />
      </View>
    </Section>
  );
}

function PasswordStep({ login, busy, error, onSubmit, onCancel }) {
  const [password, setPassword] = useState("");
  return (
    <Section title={`🔒 «${login.name}» — ikki bosqichli parol`}>
      <Text style={styles.lead}>
        Bu akkauntda 2FA paroli bor — parolni kiriting.{login.hint ? ` Eslatma: «${login.hint}».` : ""} Parol hech qayerda saqlanmaydi.
      </Text>
      <Text style={styles.label}>Parol</Text>
      <TextInput
        style={styles.input}
        value={password}
        onChangeText={setPassword}
        placeholder="2FA parol"
        placeholderTextColor={colors.hint}
        secureTextEntry
        autoCapitalize="none"
        autoCorrect={false}
        maxLength={256}
        autoFocus
        returnKeyType="done"
        onSubmitEditing={() => password.trim() && onSubmit(password)}
      />
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <View style={styles.rowBtns}>
        <Button title="Kirish" style={styles.flexBtn} busy={busy} disabled={busy || !password.trim()} onPress={() => onSubmit(password)} />
        <Button title="Bekor qilish" kind="secondary" style={styles.flexBtn} disabled={busy} onPress={onCancel} />
      </View>
    </Section>
  );
}

export default function TgAccountScreen() {
  const [data, setData] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [form, setForm] = useState(null); // null | { name: string }
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  // seq: amal (kod yuborish, bekor qilish) paytida ketgan eski so'rov javobi yangi holatni bosib ketmasin
  const seq = useRef(0);
  const busyRef = useRef(false);
  const focused = useRef(true);
  useFocusEffect(
    useCallback(() => {
      focused.current = true;
      return () => {
        focused.current = false;
      };
    }, []),
  );
  const load = useCallback(async () => {
    const id = ++seq.current;
    try {
      const next = await MY_TG.get();
      if (id !== seq.current) return;
      setData(next);
      setLoadError(null);
    } catch (err) {
      if (id === seq.current) setLoadError(err);
    }
  }, []);
  // Vaqt bo'yicha so'rash: faqat ekran ko'rinib turganda va ilova ochiq bo'lsa
  const tick = useCallback(() => {
    if (focused.current && AppState.currentState === "active") load();
  }, [load]);

  useEffect(() => {
    let alive = true;
    const first = ++seq.current;
    MY_TG.get().then(
      (next) => alive && first === seq.current && (setData(next), setLoadError(null)),
      (err) => alive && first === seq.current && setLoadError(err),
    );
    const timer = setInterval(tick, POLL_MS);
    // Telegram'dan kodni ko'rib qaytganda darhol yangilanadi
    const sub = AppState.addEventListener("change", (next) => next === "active" && load());
    return () => {
      alive = false;
      clearInterval(timer);
      sub.remove();
    };
  }, [load, tick]);

  const fastPoll = data?.login?.step === "qr" || data?.login?.step === "sending" || data?.login?.step === "checking";
  useEffect(() => {
    if (!fastPoll) return undefined;
    const timer = setInterval(tick, QR_POLL_MS);
    return () => clearInterval(timer);
  }, [fastPoll, tick]);

  const { refreshing, onRefresh } = usePullRefresh(load);

  const act = useCallback(
    async (fn, { closeForm = false } = {}) => {
      if (busyRef.current) return; // klaviaturadagi «yuborish» ikki marta bosilsa ham bitta so'rov
      busyRef.current = true;
      setBusy(true);
      setError(null);
      try {
        const result = await fn();
        seq.current++; // shu paytgacha ketgan so'rovlar javobi endi eskirgan
        setData((d) => (d ? { ...d, login: result.login ?? null } : d));
        if (closeForm) setForm(null);
        const step = result.login?.step;
        if (!result.login?.error) {
          if (step === "done") toast("✅ Akkaunt bog'landi");
          else if (step === "code") toast("📨 Kod yuborildi");
          else if (step === "password") toast("🔒 2FA parol kutilmoqda");
        }
        load();
      } catch (err) {
        setError(err.message);
      } finally {
        busyRef.current = false;
        setBusy(false);
      }
    },
    [load],
  );

  if (loadError && !data) {
    return (
      <View style={styles.center}>
        <Notice title="Telegram akkauntlari ochilmadi" action={<Button title="Qayta urinish" onPress={load} />}>
          {loadError.message}
        </Notice>
      </View>
    );
  }
  if (!data) {
    return (
      <View style={styles.center}>
        <Spinner label="Yuklanmoqda..." />
      </View>
    );
  }

  const login = data.login;
  const active = Boolean(login && ACTIVE_STEPS.has(login.step));
  const openForm = (name = "") => {
    setError(null);
    setForm({ name });
  };
  const cancel = () => {
    const runCancel = () => act(() => MY_TG.cancel(login.id).then(() => ({ login: null })));
    if (!active) return runCancel();
    Alert.alert("Kirish bekor qilinsinmi?", "Kod kelgan bo'lsa ham ishlatilmaydi.", [
      { text: "Yo'q", style: "cancel" },
      { text: "Ha, bekor qilish", style: "destructive", onPress: runCancel },
    ]);
  };

  let panel = null;
  if (form && !active) {
    panel = (
      <StartForm
        reloginName={form.name}
        busy={busy}
        error={error}
        onSubmit={(phone) => act(() => MY_TG.start(form.name || null, phone), { closeForm: true })}
        onQr={() => act(() => MY_TG.startQr(form.name || null), { closeForm: true })}
        onCancel={() => {
          setForm(null);
          setError(null);
        }}
      />
    );
  } else if (login?.step === "code") {
    panel = (
      <CodeStep
        key={`code-${login.id}`}
        login={login}
        busy={busy}
        error={error ?? login.error}
        onSubmit={(code) => act(() => MY_TG.code(login.id, code))}
        onResend={() => act(() => MY_TG.resend(login.id))}
        onCancel={cancel}
      />
    );
  } else if (login?.step === "password") {
    panel = (
      <PasswordStep
        key={`pw-${login.id}`}
        login={login}
        busy={busy}
        error={error ?? login.error}
        onSubmit={(password) => act(() => MY_TG.password(login.id, password))}
        onCancel={cancel}
      />
    );
  } else if (login?.step === "qr") {
    panel = <QrStep key={`qr-${login.id}`} login={login} busy={busy} onCancel={cancel} />;
  } else if (active) {
    panel = (
      <Section title="⏳ Kutilmoqda">
        <Spinner label={login.step === "sending" ? "Kod yuborilyapti…" : "Tekshirilyapti…"} />
      </Section>
    );
  } else if (login?.step === "done") {
    const who = login.user ? accountWho(login.user) : "";
    panel = (
      <Section title={`✅ «${login.name}» bog'landi`}>
        <Text style={styles.lead}>
          {who ? `${who} akkauntiga kirildi. ` : ""}Tizim uni 30 soniya ichida o'qishga ulaydi, shundan so'ng «🔎 Auto scan» ni bosishingiz mumkin.
        </Text>
        <View style={styles.rowBtns}>
          <Button title="🎛 Filtrga o'tish" style={styles.flexBtn} onPress={() => router.navigate("/filtr")} />
          <Button
            title="Yopish"
            kind="secondary"
            style={styles.flexBtn}
            disabled={busy}
            onPress={() => act(() => MY_TG.cancel(login.id).then(() => ({ login: null })))}
          />
        </View>
      </Section>
    );
  } else if (login?.step === "failed") {
    panel = (
      <Section title={`❌ «${login.name}» ga kirilmadi`}>
        <Text style={styles.error}>{login.error}</Text>
        <View style={styles.rowBtns}>
          <Button title="Qaytadan boshlash" style={styles.flexBtn} disabled={busy} onPress={() => openForm(login.name)} />
          <Button
            title="Yopish"
            kind="secondary"
            style={styles.flexBtn}
            disabled={busy}
            onPress={() => act(() => MY_TG.cancel(login.id).then(() => ({ login: null })))}
          />
        </View>
      </Section>
    );
  } else if (!data.accounts.length && !data.unavailable) {
    panel = <Button title="➕ Akkaunt qo'shish" onPress={() => openForm("")} />;
  }

  return (
    <KeyboardAvoidingView style={settingsStyles.page} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView
        style={settingsStyles.page}
        contentContainerStyle={settingsStyles.content}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[colors.accent]} />}
      >
        <Section title="📡 Telegram akkaunt bog'lash">
          <Text style={styles.lead}>
            Telegram akkauntingizni ulang — «🔎 Auto scan» undagi yuk guruhlarini topadi va Filtrda «👤 Akkauntimdagi» bo'limida chiqadi.
          </Text>
          <Hint>Ulash bepul; yopiq guruhlaringizdagi e'lonlar ⭐ Pro obunada keladi.</Hint>
        </Section>

        {data.accounts.length ? (
          <Section title="🔗 Bog'langan akkaunt">
            <View style={styles.gap}>
              {data.accounts.map((account) => (
                <AccountCard
                  key={account.name}
                  account={account}
                  onRelogin={(name) => !active && openForm(name)}
                  onScan={(name) => MY_TG.scan(name).then((res) => (load(), res))}
                />
              ))}
            </View>
          </Section>
        ) : null}

        {data.unavailable && !active ? (
          <Notice title="Vaqtincha ishlamayapti">{data.unavailable}</Notice>
        ) : (
          panel
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    center: { flex: 1, justifyContent: "center", padding: space.lg, backgroundColor: colors.bg },
    gap: { gap: space.sm },
    lead: { fontSize: 15, lineHeight: 21, color: colors.text },
    label: { fontSize: 13, fontWeight: "700", color: colors.hint },
    input: {
      borderWidth: 1,
      borderColor: colors.line,
      borderRadius: radius,
      backgroundColor: colors.bg,
      paddingHorizontal: space.md,
      paddingVertical: 12,
      fontSize: 16,
      color: colors.text,
    },
    error: { fontSize: 14, lineHeight: 19, color: colors.error },
    rowBtns: { flexDirection: "row", gap: space.sm },
    flexBtn: { flex: 1 },
    orLine: { height: 1, backgroundColor: colors.line, marginVertical: space.xs },
    accountCard: { gap: space.sm },
    rowTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space.sm },
    accountName: { flex: 1, fontSize: 16, fontWeight: "700", color: colors.text },
    badge: { paddingHorizontal: 9, paddingVertical: 3, borderRadius: 999 },
    badgeText: { fontSize: 12, fontWeight: "700" },
    badgeGood: { backgroundColor: colors.soft },
    badgeGoodText: { color: colors.ok },
    badgeBad: { backgroundColor: colors.warnBg },
    badgeBadText: { color: colors.error },
    scanBox: {
      gap: space.sm,
      padding: space.md,
      borderRadius: radius,
      backgroundColor: colors.bg,
      borderWidth: 1,
      borderColor: colors.line,
    },
    scanLine: { fontSize: 14, lineHeight: 19, color: colors.text },
    linkBox: {
      gap: space.sm,
      padding: space.md,
      borderRadius: radius,
      backgroundColor: colors.bg,
      borderWidth: 1,
      borderColor: colors.line,
    },
    urlText: { fontSize: 13, lineHeight: 18, color: colors.accent },
    qrWrap: {
      alignSelf: "center",
      backgroundColor: "#ffffff",
      borderRadius: radius,
      borderWidth: 1,
      borderColor: colors.line,
      marginVertical: space.xs,
    },
    qrRow: { flexDirection: "row" },
  }),
);
