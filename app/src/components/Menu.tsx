import { MaterialCommunityIcons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { BlurView } from 'expo-blur';
import Constants from 'expo-constants';
import { Image } from 'expo-image';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Easing, Linking, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { signInWithGoogle, signOut } from '../lib/account';
import { openProfileSetup, useAccount } from '../lib/sync';
import { F, useTheme } from '../theme';
import { AcademyLogo, Avatar, GoogleG } from './Brand';

export const PRIVACY_URL = 'https://cybershortapp.github.io/cybershorts/';
const LESSONS = 50;

type Props = {
  open: boolean;
  onClose: () => void;
  onAcademy: () => void;
  onSaved: () => void;
  onPrefs: () => void;
  onAccount: () => void;
  onAvatar: () => void;
  onFeedback: () => void;
};

/**
 * The menu: slides in from the left to about half the screen, with the news blurred behind it.
 * Signed out it offers Google sign-in (which also creates the account the first time);
 * signed in it shows the person's picture, name and email.
 */
export function Menu({ open, onClose, onAcademy, onSaved, onPrefs, onAccount, onAvatar, onFeedback }: Props) {
  const C = useTheme();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const W = Math.round(Math.min(360, Math.max(232, width * 0.56)));
  const slide = useRef(new Animated.Value(0)).current;
  const [shown, setShown] = useState(open);
  const { session, user, avatar, profileDone } = useAccount();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [lessons, setLessons] = useState(0);

  useEffect(() => {
    if (open) {
      setShown(true);
      setProblem('');
      AsyncStorage.getItem('psf-progress')
        .then((v) => setLessons(Math.min(LESSONS, Object.keys(JSON.parse(v || '{}')).length)))
        .catch(() => {});
    }
    Animated.timing(slide, { toValue: open ? 1 : 0, duration: open ? 260 : 200, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start(() => {
      if (!open) setShown(false);
    });
  }, [open, slide]);

  if (!shown) return null;

  const signIn = async () => {
    setBusy(true);
    setProblem('');
    try {
      await signInWithGoogle();
      openProfileSetup(); // first time for this account: name and picture next
    } catch (e) {
      setProblem(e instanceof Error ? e.message : 'Sign-in did not finish. Please try again.');
    } finally {
      setBusy(false);
    }
  };
  const go = (fn: () => void) => () => {
    onClose();
    fn();
  };
  const ink = C.text;
  const line = C.dark ? 'rgba(255,255,255,0.08)' : '#E3E8F2';
  const panel = C.dark ? '#111827' : '#FFFFFF';

  return (
    <View style={StyleSheet.absoluteFill} accessibilityViewIsModal>
      {/* the news behind, blurred and dimmed; tap it to close */}
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: slide }]}>
        <BlurView intensity={28} tint={C.dark ? 'dark' : 'light'} style={StyleSheet.absoluteFill} />
        <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(10,15,31,0.28)' }]} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close menu" />
      </Animated.View>

      <Animated.View
        style={[
          styles.panel,
          { width: W, backgroundColor: panel, paddingTop: insets.top + 12, paddingBottom: insets.bottom + 10, borderRightColor: line },
          { transform: [{ translateX: slide.interpolate({ inputRange: [0, 1], outputRange: [-W - 20, 0] }) }] },
        ]}
      >
        <ScrollView contentContainerStyle={{ flexGrow: 1 }} showsVerticalScrollIndicator={false}>
          <View style={[styles.top, { borderBottomColor: line }]}>
            <View style={styles.brandRow}>
              <Image source={require('../../assets/logo-mark.png')} style={{ width: 28, height: 28 }} contentFit="contain" />
              <Text style={[styles.brand, { color: ink }]}>CyberSid</Text>
            </View>

            {session && user ? (
              <>
                <Pressable onPress={go(onAvatar)} accessibilityRole="button" accessibilityLabel="Change profile picture" style={{ alignSelf: 'flex-start' }}>
                  <Avatar id={avatar} size={68} />
                </Pressable>
                <View>
                  <Text style={[styles.name, { color: ink }]} numberOfLines={1}>{user.name || 'Your account'}</Text>
                  <Text style={[styles.small, { color: C.muted }]} numberOfLines={1}>{user.email}</Text>
                  {!profileDone && (
                    <Pressable onPress={go(openProfileSetup)} hitSlop={6} accessibilityRole="button" style={{ marginTop: 6 }}>
                      <Text style={[styles.small, { color: C.brandDark, fontFamily: F.label }]}>Finish your profile</Text>
                    </Pressable>
                  )}
                </View>
                <View style={styles.twoBtns}>
                  <Pressable onPress={go(onAccount)} style={[styles.softBtn, { backgroundColor: C.dark ? '#1E2638' : '#EEF1F6' }]} accessibilityRole="button">
                    <Text style={[styles.softText, { color: ink }]}>Account</Text>
                  </Pressable>
                  <Pressable onPress={go(onAvatar)} style={[styles.softBtn, { backgroundColor: C.dark ? '#1E2638' : '#EEF1F6' }]} accessibilityRole="button">
                    <Text style={[styles.softText, { color: ink }]}>Avatar</Text>
                  </Pressable>
                </View>
              </>
            ) : (
              <>
                <View style={[styles.placeholder, { backgroundColor: C.dark ? '#1E2638' : '#EEF1F6' }]}>
                  <MaterialCommunityIcons name="account-outline" size={26} color={C.muted} />
                </View>
                <Text style={[styles.body, { color: C.muted }]}>Sign in to keep your saved stories, course progress and certificates.</Text>
                <Pressable onPress={signIn} disabled={busy} style={[styles.google, { borderColor: C.dark ? '#3A4560' : '#0A0F1F', backgroundColor: panel }]} accessibilityRole="button" accessibilityLabel="Continue with Google">
                  {busy ? <ActivityIndicator size="small" color={C.brand} /> : <GoogleG size={16} />}
                  <Text style={[styles.googleText, { color: ink }]} numberOfLines={1}>Continue with Google</Text>
                </Pressable>
                <Text style={[styles.tiny, { color: C.muted }]}>{problem || 'First time? This also creates your account.'}</Text>
              </>
            )}
          </View>

          <View style={{ paddingVertical: 8 }}>
            <Pressable onPress={go(onAcademy)} style={styles.row} accessibilityRole="button">
              <AcademyLogo size={28} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.rowText, { color: ink }]}>CyberSid Academy</Text>
                {lessons > 0 && (
                  <>
                    <View style={[styles.bar, { backgroundColor: C.dark ? '#26304A' : '#E3E8F2' }]}>
                      <View style={{ width: `${Math.round((lessons / LESSONS) * 100)}%`, height: 4, borderRadius: 2, backgroundColor: '#6A3FE0' }} />
                    </View>
                    <Text style={[styles.tiny, { color: C.muted, marginTop: 3 }]}>PSF: {lessons} of {LESSONS} lessons</Text>
                  </>
                )}
              </View>
            </Pressable>
            <Pressable onPress={go(onSaved)} style={styles.row} accessibilityRole="button">
              <View style={styles.iconBox}><MaterialCommunityIcons name="bookmark-outline" size={22} color={ink} /></View>
              <Text style={[styles.rowText, { color: ink }]}>Saved</Text>
            </Pressable>
            <Pressable onPress={go(onPrefs)} style={styles.row} accessibilityRole="button">
              <View style={styles.iconBox}><MaterialCommunityIcons name="tune-variant" size={22} color={ink} /></View>
              <Text style={[styles.rowText, { color: ink }]}>Preferences</Text>
            </Pressable>
            <Pressable onPress={go(onFeedback)} style={styles.row} accessibilityRole="button">
              <View style={styles.iconBox}><MaterialCommunityIcons name="message-text-outline" size={22} color={ink} /></View>
              <Text style={[styles.rowText, { color: ink }]}>Feedback</Text>
            </Pressable>
          </View>

          <View style={[styles.bottom, { borderTopColor: line }]}>
            <Pressable onPress={() => Linking.openURL(PRIVACY_URL).catch(() => {})} hitSlop={6} accessibilityRole="link">
              <Text style={[styles.bottomText, { color: C.muted }]}>Privacy policy</Text>
            </Pressable>
            {session && (
              <Pressable onPress={() => signOut().catch(() => {})} hitSlop={6} accessibilityRole="button">
                <Text style={[styles.bottomText, { color: C.muted }]}>Sign out</Text>
              </Pressable>
            )}
            <Text style={[styles.tiny, { color: C.muted }]}>Version {Constants.expoConfig?.version ?? ''}</Text>
          </View>
        </ScrollView>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { position: 'absolute', left: 0, top: 0, bottom: 0, borderRightWidth: 1, shadowColor: '#0A0F1F', shadowOpacity: 0.18, shadowRadius: 18, shadowOffset: { width: 6, height: 0 }, elevation: 12 },
  top: { paddingHorizontal: 16, paddingBottom: 16, gap: 12, borderBottomWidth: 1 },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 },
  brand: { fontFamily: F.brand, fontSize: 18, letterSpacing: -0.4 },
  name: { fontFamily: F.head, fontSize: 16 },
  small: { fontFamily: F.body, fontSize: 12.5, marginTop: 1 },
  body: { fontFamily: F.body, fontSize: 13.5, lineHeight: 19 },
  tiny: { fontFamily: F.body, fontSize: 11.5, lineHeight: 15 },
  twoBtns: { flexDirection: 'row', gap: 8 },
  softBtn: { flex: 1, borderRadius: 10, paddingVertical: 9, alignItems: 'center' },
  softText: { fontFamily: F.label, fontSize: 13.5 },
  placeholder: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  google: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderWidth: 1.5, borderRadius: 12, paddingVertical: 11, paddingHorizontal: 8 },
  googleText: { fontFamily: F.label, fontSize: 13.5, flexShrink: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12, minHeight: 48 },
  iconBox: { width: 28, alignItems: 'center' },
  rowText: { fontFamily: F.medium, fontSize: 15.5 },
  bar: { height: 4, borderRadius: 2, marginTop: 6, overflow: 'hidden' },
  bottom: { marginTop: 'auto', borderTopWidth: 1, paddingHorizontal: 16, paddingTop: 14, gap: 12 },
  bottomText: { fontFamily: F.medium, fontSize: 13.5 },
});
