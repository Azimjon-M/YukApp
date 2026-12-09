// «📣 Tarqatish guruhlari» (app/(app)/tarqatish.js va E'lon berish chati) uchun sof funksiyalar — node --test bilan tekshiriladi.
// share — serverdan (/pub/me/share): { active, delaySec, maxTargets, eligibleCount, targets[], selected, own: { enabled,
// linked, consent, maxTargets, targets[], selected[] } }

const delayText = (sec) => (sec >= 60 ? `${Math.round(sec / 60)} daqiqadan keyin` : sec > 0 ? `${sec} soniyadan keyin` : "darhol");

// E'lon berish chati ostidagi yozuv: «📣 5 ta guruhga · 2 daqiqadan keyin». Tarqatish o'chiq yoki eski server — null
export function shareLine(share) {
  if (!share || !share.own) return null; // own yo'q — server hali yangilanmagan (tanlash sahifasi ishlamaydi)
  const canPick = (share.targets?.length ?? 0) > 0 || (share.own.enabled && share.own.linked);
  if (!share.active && !canPick) return null;
  if (!share.eligibleCount) return "📣 Guruh tanlanmagan";
  return `📣 ${share.eligibleCount} ta guruhga · ${delayText(share.delaySec ?? 0)}`;
}

// Sahifa holati: serverdagi tanlovdan boshlanadi
export function formOf(share) {
  return {
    all: share?.selected == null, // «Hamma guruhlar»
    picked: share?.selected ?? [],
    own: Boolean(share?.own?.consent),
    ownPicked: share?.own?.selected ?? [],
  };
}

// Ro'yxatdan bittasini belgilash / olib tashlash. max — chegara (null — cheklovsiz) → { list, full } (full — chegara to'ldi, qo'shilmadi)
export function toggleName(list, name, max = null) {
  if (list.includes(name)) return { list: list.filter((x) => x !== name), full: false };
  if (max != null && list.length >= max) return { list, full: true };
  return { list: [...list, name], full: false };
}

// Serverga yuboriladigan ko'rinish
export const prefsOf = (form) => ({
  targets: form.all ? null : form.picked,
  own: form.own,
  ownTargets: form.own ? form.ownPicked : [],
});

// Saqlanmagan o'zgarish bormi
export const formChanged = (form, share) => JSON.stringify(prefsOf(form)) !== JSON.stringify(prefsOf(formOf(share)));

// Bitta e'lon jami nechta guruhga ketadi (sahifa pastidagi yozuv uchun)
export function totalOf(form, share) {
  const all = share?.targets?.length ?? 0;
  const max = share?.maxTargets ?? null;
  const ours = form.all ? (max == null ? all : Math.min(all, max)) : form.picked.length;
  return ours + (form.own ? form.ownPicked.length : 0);
}

export const membersText = (n) => (n == null ? "" : n >= 1000 ? `👥 ${(n / 1000).toFixed(n >= 10000 ? 0 : 1).replace(/\.0$/, "")}K` : `👥 ${n}`);
