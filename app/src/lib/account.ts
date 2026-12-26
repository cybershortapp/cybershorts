import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type Session } from '@supabase/supabase-js';
import * as WebBrowser from 'expo-web-browser';
import { AppState } from 'react-native';

/**
 * Sign-in for CyberSid Academy (Google, through the database's own sign-in service).
 * Kept apart from the news client in supabase.ts, which never signs in.
 * Only the PUBLISHABLE key is used here, as everywhere in the app.
 */
const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_KEY;

export const account = createClient(url ?? 'https://missing.supabase.co', key ?? 'missing', {
  auth: {
    storage: AsyncStorage,
    storageKey: 'cybersid-account',
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
    flowType: 'pkce',
  },
});

// refresh the sign-in only while the app is open
AppState.addEventListener('change', (s) => (s === 'active' ? account.auth.startAutoRefresh() : account.auth.stopAutoRefresh()));

/** Where Google sends people back to: must match Authentication > URL Configuration > Redirect URLs. */
export const REDIRECT = 'cybersid://auth-callback';

const param = (u: string, name: string) => {
  const m = u.match(new RegExp(`[?&#]${name}=([^&#]*)`));
  return m ? decodeURIComponent(m[1].replace(/\+/g, ' ')) : null;
};

export async function signInWithGoogle(): Promise<Session> {
  const { data, error } = await account.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: REDIRECT, skipBrowserRedirect: true, queryParams: { prompt: 'select_account' } },
  });
  if (error || !data?.url) throw new Error('Google sign-in could not start. Please try again.');
  const res = await WebBrowser.openAuthSessionAsync(data.url, REDIRECT);
  if (res.type !== 'success') throw new Error('Sign-in was cancelled.');
  const problem = param(res.url, 'error_description');
  if (problem) throw new Error(problem);
  const code = param(res.url, 'code');
  if (!code) throw new Error('Sign-in did not finish. Please try again.');
  const done = await account.auth.exchangeCodeForSession(code);
  if (done.error || !done.data.session) throw new Error('Sign-in did not finish. Please try again.');
  return done.data.session;
}

export async function signOut() {
  await account.auth.signOut();
}

/** What the course page is told about the person: no tokens, just name and email. */
export const who = (s: Session | null | undefined) =>
  s ? { email: s.user.email ?? '', name: String(s.user.user_metadata?.full_name ?? s.user.user_metadata?.name ?? '') } : null;
