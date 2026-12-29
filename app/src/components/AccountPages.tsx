import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { signOut } from '../lib/account';
import { deleteMyAccount, saveProfile, setAvatar, useAccount } from '../lib/sync';
import { F, useTheme } from '../theme';
import { Avatar, AVATARS } from './Brand';

/** Two small pages from the menu: the account, and picking a profile picture. */
export function AccountPages({ page, onClose, onPage, onFeedback }: { page: 'account' | 'avatar' | null; onClose: () => void; onPage: (p: 'avatar') => void; onFeedback: (topic: 'Remove my certificate') => void }) {
  const C = useTheme();
  const { width } = useWindowDimensions();
  const { session, user, avatar } = useAccount();
  const cols = width >= 600 ? 5 : 3;
  const cell = Math.floor((Math.min(width, 640) - 32 - (cols - 1) * 12) / cols);
  const card = C.dark ? '#161E2E' : '#FFFFFF';
  // the name shown in the menu: change it here any time
  const [name, setName] = useState(user?.name ?? '');
  const [saving, setSaving] = useState<'' | 'busy' | 'saved' | 'error'>('');
  useEffect(() => {
    if (page === 'account') {
      setName(user?.name ?? '');
      setSaving('');
    }
  }, [page]); // eslint-disable-line react-hooks/exhaustive-deps
  // delete my account: ask once more, then delete
  const [del, setDel] = useState<'' | 'ask' | 'busy' | 'done'>('');
  const [delProblem, setDelProblem] = useState('');
  useEffect(() => {
    if (page === 'account') {
      setDel('');
      setDelProblem('');
    }
  }, [page]);
  const deleteNow = async () => {
    setDel('busy');
    setDelProblem('');
    try {
      await deleteMyAccount();
      setDel('done');
    } catch (e) {
      setDel('ask');
      setDelProblem(e instanceof Error ? e.message : 'Could not delete the account. Please try again.');
    }
  };
  const saveName = async () => {
    setSaving('busy');
    try {
      await saveProfile({ name });
      setSaving('saved');
    } catch {
      setSaving('error');
    }
  };

  return (
    <Modal visible={page !== null} animationType="slide" onRequestClose={onClose} presentationStyle="fullScreen">
      <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top', 'bottom']}>
        <View style={[styles.head, { borderBottomColor: C.border }]}>
          <Pressable onPress={onClose} hitSlop={10} style={styles.back} accessibilityRole="button" accessibilityLabel="Back">
            <MaterialCommunityIcons name="chevron-left" size={26} color={C.text} />
          </Pressable>
          <Text style={[styles.title, { color: C.text }]}>{page === 'avatar' ? 'Profile picture' : 'Account'}</Text>
        </View>

        {page === 'avatar' ? (
          <ScrollView contentContainerStyle={{ padding: 16, alignSelf: 'center', width: Math.min(width, 640) }}>
            <Text style={[styles.body, { color: C.muted, marginBottom: 14 }]}>Pick the one that feels like you. You can change it any time.</Text>
            <View style={styles.grid}>
              {AVATARS.map((a) => {
                const on = a.id === avatar;
                return (
                  <Pressable key={a.id} onPress={() => setAvatar(a.id)} style={{ width: cell, alignItems: 'center', gap: 6 }} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={a.name}>
                    <View style={[styles.pick, { borderColor: on ? C.brand : 'transparent' }]}>
                      <Avatar id={a.id} size={cell - 14} />
                      {on && (
                        <View style={[styles.tick, { backgroundColor: C.brand }]}>
                          <MaterialCommunityIcons name="check" size={14} color="#FFFFFF" />
                        </View>
                      )}
                    </View>
                    <Text style={[styles.label, { color: C.text }]}>{a.name}</Text>
                  </Pressable>
                );
              })}
            </View>
          </ScrollView>
        ) : (
          del === 'done' ? (
          <View style={{ padding: 24, paddingTop: 60, gap: 12, alignItems: 'center', alignSelf: 'center', width: Math.min(width, 640) }}>
            <MaterialCommunityIcons name="check-circle" size={44} color="#0F6E3E" />
            <Text style={[styles.name, { color: C.text, fontSize: 20 }]}>Your account has been deleted</Text>
            <Text style={[styles.body, { color: C.muted, textAlign: 'center' }]}>Everything kept with it is gone, and you're signed out. You can keep reading the news as before.</Text>
            <Pressable onPress={onClose} style={[styles.btn, { backgroundColor: C.dark ? '#FFFFFF' : '#0A0F1F', alignSelf: 'stretch' }]} accessibilityRole="button">
              <Text style={[styles.btnText, { color: C.dark ? '#0A0F1F' : '#FFFFFF' }]}>Done</Text>
            </Pressable>
          </View>
          ) : (
          <ScrollView contentContainerStyle={{ padding: 16, gap: 14, alignSelf: 'center', width: Math.min(width, 640) }}>
            <View style={[styles.card, { backgroundColor: card, borderColor: C.border }]}>
              <Pressable onPress={() => onPage('avatar')} accessibilityRole="button" accessibilityLabel="Change profile picture">
                <Avatar id={avatar} size={64} />
              </Pressable>
              <View style={{ flex: 1 }}>
                <Text style={[styles.name, { color: C.text }]} numberOfLines={1}>{user?.name || 'Your account'}</Text>
                <Text style={[styles.body, { color: C.muted }]} numberOfLines={1}>{user?.email}</Text>
                <Text style={[styles.small, { color: C.muted, marginTop: 4 }]}>Signed in with Google</Text>
              </View>
            </View>
            <View style={{ gap: 6 }}>
              <Text style={[styles.label, { color: C.text, fontFamily: F.head, fontSize: 14 }]}>Your name</Text>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <TextInput
                  value={name}
                  onChangeText={(v) => {
                    setName(v);
                    setSaving('');
                  }}
                  maxLength={40}
                  autoCapitalize="words"
                  autoCorrect={false}
                  style={[styles.input, { color: C.text, borderColor: C.border, backgroundColor: card }]}
                  accessibilityLabel="Your name"
                />
                <Pressable
                  onPress={saveName}
                  disabled={name.trim().length < 2 || name.trim() === (user?.name ?? '') || saving === 'busy'}
                  style={[styles.save, { backgroundColor: C.brand, opacity: name.trim().length < 2 || name.trim() === (user?.name ?? '') ? 0.4 : 1 }]}
                  accessibilityRole="button"
                >
                  {saving === 'busy' ? <ActivityIndicator color="#FFFFFF" /> : <Text style={[styles.btnText, { color: '#FFFFFF' }]}>Save</Text>}
                </Pressable>
              </View>
              {saving === 'saved' && <Text style={[styles.small, { color: '#0F6E3E' }]}>Saved.</Text>}
              {saving === 'error' && <Text style={[styles.small, { color: '#B42318' }]}>Could not save. Check your connection and try again.</Text>}
            </View>
            <Text style={[styles.body, { color: C.text }]}>
              Your saved stories, the products you follow, your course progress and your certificate are kept with this account, so they come back when you sign in on any phone.
            </Text>
            <Pressable onPress={() => onPage('avatar')} style={[styles.btn, { backgroundColor: C.dark ? '#1E2638' : '#EEF1F6' }]} accessibilityRole="button">
              <Text style={[styles.btnText, { color: C.text }]}>Change profile picture</Text>
            </Pressable>
            {session && (
              <Pressable
                onPress={() => {
                  signOut().catch(() => {});
                  onClose();
                }}
                style={[styles.btn, { backgroundColor: C.dark ? '#1E2638' : '#EEF1F6' }]}
                accessibilityRole="button"
              >
                <Text style={[styles.btnText, { color: C.text }]}>Sign out</Text>
              </Pressable>
            )}
            <Text style={[styles.small, { color: C.muted }]}>Signing out takes your saved stories, picture and course progress off this phone. They come back when you sign in again.</Text>
            {del === '' && session && (
              <Pressable onPress={() => setDel('ask')} hitSlop={6} accessibilityRole="button" style={{ marginTop: 8 }}>
                <Text style={[styles.small, { color: '#B42318', fontFamily: F.label }]}>Delete my account</Text>
              </Pressable>
            )}
            {(del === 'ask' || del === 'busy') && (
              <View style={[styles.danger, { backgroundColor: C.dark ? '#2A1416' : '#FDF1F0' }]}>
                <Text style={[styles.name, { color: C.text }]}>Delete your CyberSid account?</Text>
                <Text style={[styles.body, { color: C.text }]}>
                  This deletes your saved stories, the products you follow, your picture and your course progress, straight away. It can't be undone. Your Google account is not affected.
                </Text>
                <Text style={[styles.small, { color: C.muted }]}>
                  If you earned a certificate, it stays valid so anyone you shared it with can still check it. To have it removed too, send us a request.
                </Text>
                <Pressable onPress={() => onFeedback('Remove my certificate')} hitSlop={6} accessibilityRole="button">
                  <Text style={[styles.small, { color: C.brandDark, fontFamily: F.label }]}>Ask us to remove my certificate</Text>
                </Pressable>
                {!!delProblem && <Text style={[styles.small, { color: '#B42318' }]}>{delProblem}</Text>}
                <Pressable onPress={deleteNow} disabled={del === 'busy'} style={[styles.btn, { backgroundColor: '#B42318' }]} accessibilityRole="button">
                  {del === 'busy' ? <ActivityIndicator color="#FFFFFF" /> : <Text style={[styles.btnText, { color: '#FFFFFF' }]}>Yes, delete my account</Text>}
                </Pressable>
                <Pressable onPress={() => setDel('')} disabled={del === 'busy'} style={[styles.btn, { backgroundColor: C.dark ? '#1E2638' : '#EEF1F6' }]} accessibilityRole="button">
                  <Text style={[styles.btnText, { color: C.text }]}>Keep my account</Text>
                </Pressable>
              </View>
            )}
          </ScrollView>
          )
        )}
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, height: 56, borderBottomWidth: 1 },
  back: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: F.head, fontSize: 18 },
  body: { fontFamily: F.body, fontSize: 14.5, lineHeight: 21 },
  small: { fontFamily: F.body, fontSize: 12.5, lineHeight: 17 },
  name: { fontFamily: F.head, fontSize: 17 },
  label: { fontFamily: F.label, fontSize: 13 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  pick: { borderWidth: 3, borderRadius: 22, padding: 4 },
  tick: { position: 'absolute', right: -2, top: -2, width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  danger: { borderRadius: 14, padding: 14, gap: 10 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, borderRadius: 16, borderWidth: 1 },
  btn: { borderRadius: 12, paddingVertical: 13, alignItems: 'center' },
  btnText: { fontFamily: F.label, fontSize: 14.5 },
  input: { flex: 1, height: 46, borderRadius: 12, borderWidth: 1, paddingHorizontal: 12, fontFamily: F.medium, fontSize: 15.5 },
  save: { borderRadius: 12, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center' },
});
