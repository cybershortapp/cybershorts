import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { type MutableRefObject, useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Linking, StyleSheet, View } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import html from '../academy/psfHtml';
import signature from '../academy/signature';
import { account, signInWithGoogle, signOut, who } from '../lib/account';
import { buzz } from '../lib/buzz';
import { getDataOwner, openProfileSetup } from '../lib/sync';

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

/**
 * Vibrations for the course (Dec 2026). The page itself stays unchanged: this script, added before it loads,
 * watches it and asks the app for a haptic at the right moments. iPhones ignore the web vibrate call, so
 * that is passed to the app too.
 *  - a light tick on every tap of a button, option or message
 *  - success / error when an answer is marked right or wrong (green or red feedback), a softer one otherwise
 *  - an error buzz when something locked or a wrong part is tapped (the page's shake)
 *  - ticks while the big numbers count up
 */
const HAPTICS = `(function(){
  var send=function(k){try{window.ReactNativeWebView.postMessage(JSON.stringify({t:'buzz',k:k}))}catch(e){}};
  try{navigator.vibrate=function(){send('wrong');return true}}catch(e){}
  document.addEventListener('click',function(e){var b=e.target&&e.target.closest&&e.target.closest('button,.opt,.sms,.pch,.ph-b,a');if(b&&!b.disabled)send('tick')},true);
  var lastFb='';
  var watch=function(){
    var fb=document.getElementById('fb');
    if(fb&&fb.innerHTML!==lastFb){lastFb=fb.innerHTML;if(lastFb){send(lastFb.indexOf('--c:var(--sg)')>=0?'right':lastFb.indexOf('--c:var(--vm)')>=0?'wrong':'soft')}}
  };
  var seenCount=null;
  new MutationObserver(function(ms){
    watch();
    ms.forEach(function(m){
      if(m.type==='attributes'&&m.attributeName==='class'&&m.target.classList&&m.target.classList.contains('shake')&&!(m.oldValue||'').match(/\\bshake\\b/))send('wrong');
    });
    var c=document.querySelector('#slide [data-count]');
    if(c&&c!==seenCount){seenCount=c;send('count')}
  }).observe(document.documentElement,{subtree:true,childList:true,attributes:true,attributeFilter:['class'],attributeOldValue:true});
})();true;`;
type Msg = { id?: number; t: string; fn?: string; args?: Record<string, unknown>; done?: Done; html?: string; url?: string };

export function Academy({ backRef, onClose, start }: { backRef: MutableRefObject<() => boolean>; onClose: () => void; start?: 'check' }) {
  const web = useRef<WebView<object>>(null); // WebView's own typings need a props type here
  const [boot, setBoot] = useState<string | null>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lessonsDone = useRef(-1); // -1 until the first progress message, so opening the course doesn't buzz
  const lastBuzz = useRef(0);
  const lastKind = useRef('');
  const counting = useRef<ReturnType<typeof setInterval> | null>(null);
  useEffect(() => () => {
    if (counting.current) clearInterval(counting.current);
  }, []);
  const haptic = (k?: string) => {
    const now = Date.now();
    if (k === 'count') {
      // ticks while the number climbs (it takes about 1.6 seconds), then a firmer one as it lands
      if (counting.current) clearInterval(counting.current);
      let n = 0;
      counting.current = setInterval(() => {
        n++;
        if (n >= 12) {
          if (counting.current) clearInterval(counting.current);
          counting.current = null;
          buzz.medium();
        } else buzz.tick();
      }, 120);
      return;
    }
    // a tap is often followed by its result: let the result through, but not two of the same in a row
    if (now - lastBuzz.current < 60 && k === 'tick') return;
    // one tap can raise the same signal twice (a shake and the page's own vibrate): buzz once
    if (k === lastKind.current && now - lastBuzz.current < 300) return;
    lastBuzz.current = now;
    lastKind.current = k ?? 'tick';
    if (k === 'right') buzz.right();
    else if (k === 'wrong') buzz.wrong();
    else if (k === 'soft') buzz.soft();
    else buzz.tick();
  };

  const js = (code: string) => web.current?.injectJavaScript(`${code};true;`);
  const reply = (id: number | undefined, ok: boolean, data: unknown) =>
    id && js(`window.__psfReply(${id},${ok},${JSON.stringify(data ?? null)})`);

  // who is signed in, before the page starts (no tokens go to the page)
  useEffect(() => {
    account.auth.getSession().then(({ data }) => setBoot(`window.__PSF_AUTH=${JSON.stringify(who(data.session))};window.__PSF_SIG=${JSON.stringify(signature)};document.addEventListener('DOMContentLoaded',function(){${HAPTICS}});true;`));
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
      if (m.t === 'buzz') return haptic((m as { k?: string }).k);
      if (m.t === 'progress' && m.done) {
        // a lesson just finished: a little celebration
        const n = Object.keys(m.done).length;
        if (lessonsDone.current >= 0 && n > lessonsDone.current) buzz.right();
        lessonsDone.current = n;
        return saveProgress(m.done);
      }
      if (m.t === 'back') return void (!(m as { handled?: boolean }).handled && onClose());
      if (m.t === 'signin') {
        const s = await signInWithGoogle();
        openProfileSetup(); // first time for this account: name and picture next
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
        if (m.fn === 'academy_issue_certificate') {
          // passed and certified: the biggest moment gets the biggest buzz
          buzz.right();
          setTimeout(() => buzz.thump(), 350);
        }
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
