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
// whose data is on this phone: 'guest' (made while signed out) or the account's id.
// Only a guest's data is merged into an account; another account's data is never carried over.
const OWNER_KEY = 'data-owner';
const DEFAULT_AVATAR = 'operator';
export const getDataOwner = async () => (await AsyncStorage.getItem(OWNER_KEY).catch(() => null)) || 'guest';

/** Take everything personal off this phone (on sign-out, or before another account's data comes in). */
function clearLocal() {
  setSaved([]);
  setPrefs({ products: [], terms: [] });
  set({ avatar: DEFAULT_AVATAR });
  AsyncStorage.multiRemove([AVATAR_KEY, 'psf-progress']).catch(() => {});
}

type State = { session: Session | null; avatar: string; ready: boolean; setupNow: boolean };
let state: State = { session: null, avatar: DEFAULT_AVATAR, ready: false, setupNow: false };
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
  const base = who(s.session);
  const meta = (s.session?.user.user_metadata ?? {}) as { display_name?: string; profile_done?: boolean };
  return {
    ...s,
    // the name they chose in setup (or later in Account), else Google's
    user: base ? { ...base, name: meta.display_name || base.name } : null,
    // profile setup is offered right after they sign in (or when they tap "Finish your profile"),
    // never by itself when the app opens
    needsSetup: !!s.session && !meta.profile_done && s.setupNow,
    profileDone: !!meta.profile_done,
  };
}

/** Show the profile setup now: called after a sign-in the person just did, or from "Finish your profile". */
export const openProfileSetup = () => set({ setupNow: true });

/** Save the name they want shown (and mark setup as done). Kept with the sign-in itself, so it follows them. */
export async function saveProfile(change: { name?: string; done?: boolean }) {
  const data: Record<string, unknown> = {};
  if (change.name !== undefined) data.display_name = change.name.trim().slice(0, 40);
  if (change.done) {
    data.profile_done = true;
    set({ setupNow: false });
  }
  if (state.avatar) data.avatar = state.avatar;
  const { data: res, error } = await account.auth.updateUser({ data });
  if (error) throw new Error('Could not save. Check your connection and try again.');
  if (res.user && state.session) set({ session: { ...state.session, user: res.user } });
}

const union = (a: string[], b: string[]) => [...a, ...b.filter((x) => !a.includes(x))];

/**
 * Pull the account's copy and bring it onto the phone. What's already on the phone is merged in only if it
 * was made while signed out (or by this same account); if it belonged to a different account it is replaced.
 */
async function pullAndMerge(session: Session) {
  try {
    const uid = session.user.id;
    const owner = await getDataOwner();
    const mine = owner === 'guest' || owner === uid;
    if (!mine) clearLocal(); // someone else's saved stories, picture and course progress never carry over
    await AsyncStorage.setItem(OWNER_KEY, uid).catch(() => {});
    const { data, error } = await account.from('account_settings').select('saved,prefs,avatar').eq('user_id', uid).maybeSingle();
    if (error) {
      // settings table not created yet: the picture still comes back from the sign-in itself
      const a = (session.user.user_metadata as { avatar?: string } | undefined)?.avatar;
      if (a) set({ avatar: a });
      return;
    }
    const remote = (data ?? {}) as { saved?: string[]; prefs?: { products?: string[]; terms?: string[]; region?: string }; avatar?: string | null };
    const saved = union(getSaved(), Array.isArray(remote.saved) ? remote.saved : []).slice(0, 1000);
    if (saved.join() !== getSaved().join()) setSaved(saved);
    const p = getPrefs();
    const rp = remote.prefs ?? {};
    const products = union(p.products, rp.products ?? []);
    const terms = union(p.terms, rp.terms ?? []);
    const region = (p.region || rp.region || '') as typeof p.region;
    if (products.join() !== p.products.join() || terms.join() !== p.terms.join() || region !== p.region) setPrefs({ products, terms, region });
    const metaAvatar = (session.user.user_metadata as { avatar?: string } | undefined)?.avatar;
    const pick = remote.avatar || metaAvatar;
    if (pick) {
      set({ avatar: pick });
      AsyncStorage.setItem(AVATAR_KEY, pick).catch(() => {});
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
  if (state.session) account.auth.updateUser({ data: { avatar: id } }).catch(() => {});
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
      if (event === 'SIGNED_OUT') {
        set({ setupNow: false });
        // signed out: the account keeps everything; the phone goes back to a clean, signed-out state
        clearLocal();
        AsyncStorage.setItem(OWNER_KEY, 'guest').catch(() => {});
        return;
      }
      // run outside the callback: calling the database from inside it can stall the sign-in library
      if (session && (!wasIn || event === 'SIGNED_IN')) setTimeout(() => pullAndMerge(session), 0);
    });
    onSavedChange(pushSoon);
    onPrefsChange(pushSoon);
  }, []);
}

/**
 * Delete the signed-in person's CyberSid account and everything kept with it (their certificate stays valid,
 * unlinked, and is only removed on request). Then the phone is cleared, as on sign-out.
 */
export async function deleteMyAccount() {
  const { error } = await account.rpc('delete_my_account');
  if (error) throw new Error(/network|fetch/i.test(error.message) ? 'No connection. Check your internet and try again.' : 'Could not delete the account. Please try again.');
  await account.auth.signOut({ scope: 'local' }).catch(() => {});
}

