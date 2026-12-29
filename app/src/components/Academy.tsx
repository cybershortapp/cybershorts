import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { type MutableRefObject, useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Linking, StyleSheet, View } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import html from '../academy/psfHtml';
import signature from '../academy/signature';
import { account, signInWithGoogle, signOut, who } from '../lib/account';
import { getDataOwner } from '../lib/sync';

/**
 * CyberSid Academy: the free PSF course, bundled with the app so it works offline.
 * The course page asks the app for four things: sign in or out, save progress,
 * call one of the Academy database functions, and make the certificate PDF.
 */
const COURSE = 'PSF';
const BASE = 'https://academy.cybersid.co.uk/';
const LOCAL = 'psf-progress';
// the only database functions the course page may call (all check the signed-in person themselves)
const RPC = new Set([
  'academy_start_attempt',
  'academy_answer',
  'academy_issue_certificate',
  'academy_rename_certificate',
  'academy_set_certificate_hidden',
  'academy_verify_certificate',
]);
const SAFE_LINK = /^https:\/\/(www\.linkedin\.com|cybersid\.co\.uk)\//;

type Done = Record<string, number>;
type Msg = { id?: number; t: string; fn?: string; args?: Record<string, unknown>; done?: Done; html?: string; url?: string };

export function Academy({ backRef, onClose, start }: { backRef: MutableRefObject<() => boolean>; onClose: () => void; start?: 'check' }) {
  const web = useRef<WebView<object>>(null); // WebView's own typings need a props type here
  const [boot, setBoot] = useState<string | null>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const js = (code: string) => web.current?.injectJavaScript(`${code};true;`);
  const reply = (id: number | undefined, ok: boolean, data: unknown) =>
    id && js(`window.__psfReply(${id},${ok},${JSON.stringify(data ?? null)})`);

  // who is signed in, before the page starts (no tokens go to the page)
  useEffect(() => {
    account.auth.getSession().then(({ data }) => setBoot(`window.__PSF_AUTH=${JSON.stringify(who(data.session))};window.__PSF_SIG=${JSON.stringify(signature)};true;`));
  }, []);

  // hardware back: the course's own Back first; leave the Academy only when the page has nowhere to go back to
  useEffect(() => {
    backRef.current = () => {
      js(`(function(){var b=document.getElementById('back');var ok=b&&!b.disabled&&!b.hidden&&b.offsetParent!==null;if(ok)b.click();window.ReactNativeWebView.postMessage(JSON.stringify({t:'back',handled:!!ok}))})()`);
      return true;
    };
    return () => {
      backRef.current = () => false;
    };
  }, [backRef]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Progress: kept on the phone, and in the account when signed in (both merged, nothing is lost). */
  const syncFromAccount = useCallback(async () => {
    let local: Done = JSON.parse((await AsyncStorage.getItem(LOCAL)) || '{}');
    let done = local;
    let cert = null;
    const { data } = await account.auth.getSession();
    if (data.session) {
      const uid = data.session.user.id;
      // progress on the phone is only merged if it was made signed out or by this same account
      const owner = await getDataOwner();
      if (owner !== 'guest' && owner !== uid) local = {};
      const [p, c] = await Promise.all([
        account.from('academy_progress').select('done').eq('course', COURSE).maybeSingle(),
        account.from('academy_certificates').select('id,name,issued_on,hidden').eq('course', COURSE).maybeSingle(),
      ]);
      done = { ...(p.data?.done ?? {}), ...local };
      cert = c.data ?? null;
      await account.from('academy_progress').upsert({ user_id: uid, course: COURSE, done, updated_at: new Date().toISOString() });
      await AsyncStorage.setItem(LOCAL, JSON.stringify(done));
    }
    js(`window.__psfSync(${JSON.stringify({ done, cert })})`);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const saveProgress = (done: Done) => {
    AsyncStorage.setItem(LOCAL, JSON.stringify(done)).catch(() => {});
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(async () => {
      const { data } = await account.auth.getSession();
      if (data.session) {
        await account.from('academy_progress').upsert({ user_id: data.session.user.id, course: COURSE, done, updated_at: new Date().toISOString() });
      }
    }, 1500);
  };

  const onMessage = async (e: WebViewMessageEvent) => {
    let m: Msg;
    try {
      m = JSON.parse(e.nativeEvent.data);
    } catch {
      return;
    }
    try {
      if (m.t === 'progress' && m.done) return saveProgress(m.done);
      if (m.t === 'back') return void (!(m as { handled?: boolean }).handled && onClose());
      if (m.t === 'signin') {
        const s = await signInWithGoogle();
        reply(m.id, true, who(s));
        return syncFromAccount();
      }
      if (m.t === 'signout') {
        await signOut();
        return reply(m.id, true, null);
      }
      if (m.t === 'rpc' && m.fn && RPC.has(m.fn)) {
        const { data, error } = await account.rpc(m.fn, m.args ?? {});
        if (error) return reply(m.id, false, friendly(error.message));
        return reply(m.id, true, data);
      }
      if (m.t === 'pdf' && m.html) {
        const { uri } = await Print.printToFileAsync({ html: m.html, width: 842, height: 595 });
        if (await Sharing.isAvailableAsync()) {
          await Sharing.shareAsync(uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: 'Your PSF certificate' });
        }
        return reply(m.id, true, null);
      }
      if (m.t === 'open' && m.url && SAFE_LINK.test(m.url)) {
        await Linking.openURL(m.url);
        return reply(m.id, true, null);
      }
      reply(m.id, false, 'That is not available here.');
    } catch (err) {
      reply(m.id, false, err instanceof Error ? friendly(err.message) : 'Something went wrong. Please try again.');
    }
  };

  if (!boot) return <ActivityIndicator style={{ flex: 1 }} />;
  return (
    <View style={styles.wrap}>
      <WebView
        ref={web}
        source={{ html, baseUrl: BASE }}
        originWhitelist={['*']}
        injectedJavaScriptBeforeContentLoaded={boot}
        onMessage={onMessage}
        onLoadEnd={() => {
          // opened from "Check a certificate" on the Academy page: go straight to the check
          if (start === 'check') js("typeof nav==='function'&&nav({t:'check'})");
          syncFromAccount().catch(() => {});
        }}
        // the course is one page: any other link opens outside the app, and only our own safe links
        onShouldStartLoadWithRequest={(r: { url: string }) => {
          if (r.url === BASE || r.url.startsWith('about:') || r.url.startsWith('data:')) return true;
          if (SAFE_LINK.test(r.url)) Linking.openURL(r.url).catch(() => {});
          return false;
        }}
        setSupportMultipleWindows={false}
        javaScriptEnabled
        domStorageEnabled
        allowFileAccess={false}
        textZoom={100}
        style={styles.wrap}
      />
    </View>
  );
}

/** Plain words for the errors people might see. */
function friendly(msg: string) {
  if (/network|fetch|Failed to/i.test(msg)) return 'No connection. Check your internet and try again.';
  if (/JWT|not authenticated|Sign in first|permission denied/i.test(msg)) return 'Please sign in again.';
  return msg.length < 140 ? msg : 'Something went wrong. Please try again.';
}

const styles = StyleSheet.create({ wrap: { flex: 1, backgroundColor: '#FFFFFF' } });
