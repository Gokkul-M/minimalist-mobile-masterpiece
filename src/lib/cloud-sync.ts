import { useLedger } from '@/store/ledger';
import { firebase } from '@/lib/firebase';

// Financial data fields mirrored to the signed-in user's Firestore document.
const KEYS = ['onboarded', 'walkthroughSeen', 'theme', 'entries', 'goals', 'holdings', 'recurring', 'rules', 'budgets', 'monthlyIncome', 'dailyCap', 'globalCap', 'rollover', 'customCategories', 'hiddenCategories', 'categoryIcons', 'rates', 'notifications', 'otherAssets', 'borrowedBalance', 'borrows', 'loans', 'assets', 'deletedIds'] as const;
const RECORD_KEYS = ['entries', 'goals', 'holdings', 'recurring', 'rules', 'borrows', 'loans', 'assets'];
const SET_KEYS = ['customCategories', 'hiddenCategories', 'deletedIds'];
const MAP_KEYS = ['budgets', 'categoryIcons', 'rates'];

type Snapshot = Record<string, unknown>;
type Rec = { id: string } & Snapshot;

/** Marks that this device has changes the cloud copy has not confirmed yet. */
const pendingKey = (uid: string) => `ledgerly-sync-pending-${uid}`;
const storage = {
  get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* storage full or blocked */ } },
  del: (k: string) => { try { localStorage.removeItem(k); } catch { /* ignore */ } },
};

const pick = (): Snapshot => {
  const s = useLedger.getState() as unknown as Snapshot;
  const out: Snapshot = {};
  for (const k of KEYS) out[k] = s[k];
  // Receipt images can push the document past Firestore's 1 MB limit, which makes every save fail.
  out['entries'] = (s['entries'] as { receipt?: string }[]).map(({ receipt: _r, ...e }) => e);
  const p = useLedger.getState().profile;
  if (p) out['profile'] = { name: p.name, email: p.email, currency: p.currency };
  return JSON.parse(JSON.stringify(out)); // strip undefined for Firestore
};

/**
 * Merge the cloud copy with this device's data.
 * - Records are matched by id; anything deleted on either side (deletedIds) stays deleted.
 * - Missing or empty cloud lists never wipe local records.
 * - When this device has unsynced edits (`preferLocal`), its values win conflicts; otherwise the cloud copy does.
 */
export function mergeSnapshots(local: Snapshot, cloud: Snapshot, preferLocal = false): Snapshot {
  const out: Snapshot = {};
  const deleted = new Set([...((local['deletedIds'] as string[]) ?? []), ...((cloud['deletedIds'] as string[]) ?? [])]);
  for (const k of KEYS) {
    const c = cloud[k];
    if (c === undefined || c === null) continue;
    const l = local[k];
    if (SET_KEYS.includes(k) && Array.isArray(c)) {
      out[k] = [...new Set([...((l as unknown[]) ?? []), ...c])];
      continue;
    }
    if (RECORD_KEYS.includes(k) && Array.isArray(c)) {
      const map = new Map<string, Rec>();
      for (const item of (l as Rec[]) ?? []) map.set(item.id, item);
      for (const item of c as Rec[]) {
        const prev = map.get(item.id);
        // Keep local-only fields (e.g. receipt images, which are not uploaded).
        map.set(item.id, prev ? (preferLocal ? { ...item, ...prev } : { ...prev, ...item }) : item);
      }
      out[k] = [...map.values()].filter((item) => !deleted.has(item.id));
      continue;
    }
    if (MAP_KEYS.includes(k)) {
      out[k] = preferLocal ? { ...(c as object), ...(l as object) } : { ...(l as object), ...(c as object) };
      continue;
    }
    out[k] = preferLocal && l !== undefined ? l : c;
  }
  if (deleted.size) out['deletedIds'] = [...deleted].slice(-2000);
  return out;
}

let paused = false;
/** Stop all uploads (used while an account is being deleted, so nothing re-creates the cloud copy). */
export function pauseSync(value: boolean) {
  paused = value;
}
/** Forget this device's unsynced-changes marker for an account. */
export function clearPending(uid: string) {
  storage.del(pendingKey(uid));
}

let flushNow: (() => Promise<void>) | null = null;
/** Push any pending change to the cloud right away (used before signing out). Resolves within `timeoutMs`. */
export async function flushSync(timeoutMs = 4000) {
  if (!flushNow) return;
  await Promise.race([flushNow(), new Promise((r) => setTimeout(r, timeoutMs))]);
}

/** Load the user's cloud copy (or upload local data on first login), then keep pushing changes. */
export async function startSync(uid: string, email: string, onError: (msg: string) => void) {
  const { db } = await firebase();
  const { doc, getDoc, setDoc } = await import('firebase/firestore');
  const ref = doc(db, 'users', uid);
  const snap = await getDoc(ref);
  const local = useLedger.getState();
  const preferLocal = storage.get(pendingKey(uid)) === '1';
  if (snap.exists()) {
    const data = snap.data() as Snapshot;
    const cloudProfile = (data['profile'] ?? {}) as { name?: string; currency?: string };
    const keepLocalProfile = preferLocal && local.profile?.email === email;
    useLedger.getState().set({
      ...(mergeSnapshots(local as unknown as Snapshot, data, preferLocal) as object),
      profile: {
        name: (keepLocalProfile && local.profile?.name) || cloudProfile.name || email.split('@')[0] || 'You',
        email,
        currency: (keepLocalProfile && local.profile?.currency) || cloudProfile.currency || 'USD',
        pinHash: local.profile?.pinHash ?? '',
      },
      session: true,
    });
  } else {
    useLedger.getState().set({
      profile: { name: local.profile?.name && local.profile.name !== 'Guest' ? local.profile.name : email.split('@')[0] || 'You', email, currency: local.profile?.currency || 'USD', pinHash: local.profile?.pinHash ?? '' },
      session: true,
    });
  }
  let stopped = false;
  const push = async () => {
    // Never upload a cleared device (log out / delete all) or another account's data over this user's copy.
    const p = useLedger.getState().profile;
    if (paused || stopped || !p || p.email !== email) return;
    try {
      await setDoc(ref, { ...pick(), updatedAt: Date.now() });
      storage.del(pendingKey(uid));
    } catch (e) {
      onError(e instanceof Error ? e.message : 'Could not save to the cloud');
    }
  };
  let timer: ReturnType<typeof setTimeout> | undefined;
  flushNow = () => { clearTimeout(timer); return push(); };
  storage.set(pendingKey(uid), '1');
  await push();
  const unsub = useLedger.subscribe((next, prev) => {
    if (!next.profile || next.profile.email !== email) return;
    if (next === prev) return;
    storage.set(pendingKey(uid), '1');
    clearTimeout(timer);
    timer = setTimeout(() => void push(), 800);
  });
  const flush = () => {
    if (document.visibilityState === 'hidden') {
      clearTimeout(timer);
      if (storage.get(pendingKey(uid)) === '1') void push();
    }
  };
  document.addEventListener('visibilitychange', flush);
  return () => {
    stopped = true;
    flushNow = null;
    clearTimeout(timer);
    unsub();
    document.removeEventListener('visibilitychange', flush);
  };
}
