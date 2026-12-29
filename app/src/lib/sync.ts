import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Session } from '@supabase/supabase-js';
import { useEffect, useSyncExternalStore } from 'react';

import { account, who } from './account';
import { getPrefs, onPrefsChange, setPrefs } from './prefs';
import { getSaved, onSavedChange, setSaved } from './saved';

/**
 * The signed-in person, and what follows them between phones: saved stories, followed products and
 * keywords, region, and their profile picture. Everything still works signed out (kept on the phone);
 * signing in merges the phone's copy with the account's, so nothing is lost either way.
 * Needs the account_settings table (supabase/account/01-settings.sql). Until it exists, sync quietly does nothing.
 */
const AVATAR_KEY = 'avatar';

type State = { session: Session | null; avatar: string; ready: boolean };
let state: State = { session: null, avatar: 'operator', ready: false };
const listeners = new Set<() => void>();
const set = (change: Partial<State>) => {
  state = { ...state, ...change };
  listeners.forEach((l) => l());
};

export const getAccount = () => state;
export function useAccount() {
  const s = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
  );
  return { ...s, user: who(s.session) };
}

const union = (a: string[], b: string[]) => [...a, ...b.filter((x) => !a.includes(x))];

/** Pull the account's copy, merge it with the phone's, and save the result in both places. */
async function pullAndMerge(session: Session) {
  try {
    const { data, error } = await account.from('account_settings').select('saved,prefs,avatar').eq('user_id', session.user.id).maybeSingle();
    if (error) return; // table not created yet: stay on the phone's copy
    const remote = (data ?? {}) as { saved?: string[]; prefs?: { products?: string[]; terms?: string[]; region?: string }; avatar?: string | null };
    const saved = union(getSaved(), Array.isArray(remote.saved) ? remote.saved : []).slice(0, 1000);
    if (saved.join() !== getSaved().join()) setSaved(saved);
    const p = getPrefs();
    const rp = remote.prefs ?? {};
    const products = union(p.products, rp.products ?? []);
    const terms = union(p.terms, rp.terms ?? []);
    const region = (p.region || rp.region || '') as typeof p.region;
    if (products.join() !== p.products.join() || terms.join() !== p.terms.join() || region !== p.region) setPrefs({ products, terms, region });
    if (remote.avatar) {
      set({ avatar: remote.avatar });
      AsyncStorage.setItem(AVATAR_KEY, remote.avatar).catch(() => {});
    }
    await push();
  } catch {}
}

let timer: ReturnType<typeof setTimeout> | null = null;
/** Save the phone's copy to the account (a moment after the last change). */
async function push() {
  const s = state.session;
  if (!s) return;
  const p = getPrefs();
  await account.from('account_settings').upsert({
    user_id: s.user.id,
    saved: getSaved().slice(0, 1000),
    prefs: { products: p.products, terms: p.terms, region: p.region },
    avatar: state.avatar,
    updated_at: new Date().toISOString(),
  });
}
const pushSoon = () => {
  if (!state.session) return;
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => push().catch(() => {}), 1500);
};

export function setAvatar(id: string) {
  set({ avatar: id });
  AsyncStorage.setItem(AVATAR_KEY, id).catch(() => {});
  pushSoon();
}

let started = false;
/** Start once, when the app opens. */
export function useAccountSync() {
  useEffect(() => {
    if (started) return;
    started = true;
    AsyncStorage.getItem(AVATAR_KEY).then((a) => a && set({ avatar: a })).catch(() => {});
    account.auth.getSession().then(({ data }) => {
      set({ session: data.session, ready: true });
      if (data.session) pullAndMerge(data.session);
    });
    account.auth.onAuthStateChange((event, session) => {
      const wasIn = !!state.session;
      set({ session, ready: true });
      // run outside the callback: calling the database from inside it can stall the sign-in library
      if (session && (!wasIn || event === 'SIGNED_IN')) setTimeout(() => pullAndMerge(session), 0);
    });
    onSavedChange(pushSoon);
    onPrefsChange(pushSoon);
  }, []);
}
