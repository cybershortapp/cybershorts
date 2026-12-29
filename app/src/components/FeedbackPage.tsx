import { MaterialCommunityIcons } from '@expo/vector-icons';
import Constants from 'expo-constants';
import { useEffect, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { account } from '../lib/account';
import { buzz } from '../lib/buzz';
import { supabase } from '../lib/supabase';
import { useAccount } from '../lib/sync';
import { F, useTheme } from '../theme';

export const TOPICS = ['General feedback', 'Problem with the app', 'Remove my certificate', 'Delete my data', 'Something else'] as const;
export type Topic = (typeof TOPICS)[number];

/**
 * Feedback from the menu: pick what it's about, write a message, send. It's saved for us (the app can add
 * feedback but never read it) and emailed to the CyberSid inbox, so we can reply. Signed-in people get the
 * reply at their account email; signed-out people can add an email if they want one.
 */
export function FeedbackPage({ open, topic: startTopic, onClose }: { open: boolean; topic?: Topic; onClose: () => void }) {
  const C = useTheme();
  const { width } = useWindowDimensions();
  const { session, user } = useAccount();
  const [topic, setTopic] = useState<Topic>('General feedback');
  const [message, setMessage] = useState('');
  const [email, setEmail] = useState('');
  const [state, setState] = useState<'' | 'busy' | 'sent' | 'error'>('');

  useEffect(() => {
    if (open) {
      setTopic(startTopic ?? 'General feedback');
      setMessage('');
      setEmail('');
      setState('');
    }
  }, [open, startTopic]);

  const W = Math.min(width, 640);
  const mail = session ? user?.email ?? '' : email.trim();
  const emailOk = !mail || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(mail);
  const ok = message.trim().length >= 3 && emailOk && state !== 'busy';
  const hint: Partial<Record<Topic, string>> = {
    'Remove my certificate': 'Tell us the certificate ID (for example PSF-26-ABCD-EFGH) and we will remove it and reply when it is done.',
    'Delete my data': 'If you still have your account, you can delete it yourself in Menu > Account. Otherwise tell us the email you signed in with.',
  };

  const send = async () => {
    setState('busy');
    const row = {
      topic,
      message: message.trim().slice(0, 2000),
      email: mail || null,
      app_version: Constants.expoConfig?.version ?? null,
      ...(session ? { user_id: session.user.id } : {}),
    };
    // signed in: sent as them (so we know which account); signed out: sent anonymously
    const { error } = await (session ? account : supabase).from('feedback').insert(row);
    if (error) {
      setState('error');
      return;
    }
    buzz.right();
    setState('sent');
  };

  return (
    <Modal visible={open} animationType="slide" presentationStyle="fullScreen" onRequestClose={onClose}>
      <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top', 'bottom']}>
        <View style={[styles.head, { borderBottomColor: C.border }]}>
          <Pressable onPress={onClose} hitSlop={10} style={styles.back} accessibilityRole="button" accessibilityLabel="Back">
            <MaterialCommunityIcons name="chevron-left" size={26} color={C.text} />
          </Pressable>
          <Text style={[styles.title, { color: C.text }]}>Feedback</Text>
        </View>
        {state === 'sent' ? (
          <View style={[styles.done, { width: W }]}>
            <MaterialCommunityIcons name="check-circle" size={44} color="#0F6E3E" />
            <Text style={[styles.h, { color: C.text }]}>Thanks, we've got it</Text>
            <Text style={[styles.body, { color: C.muted, textAlign: 'center' }]}>
              {mail ? `We'll reply to ${mail}.` : "You didn't add an email, so we can't reply, but we read every message."}
            </Text>
            <Pressable onPress={onClose} style={[styles.main, { backgroundColor: C.dark ? '#FFFFFF' : '#0A0F1F', alignSelf: 'stretch' }]} accessibilityRole="button">
              <Text style={[styles.mainText, { color: C.dark ? '#0A0F1F' : '#FFFFFF' }]}>Done</Text>
            </Pressable>
          </View>
        ) : (
          <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
            <ScrollView contentContainerStyle={{ padding: 16, gap: 14, alignSelf: 'center', width: W }} keyboardShouldPersistTaps="handled">
              <Text style={[styles.label, { color: C.text }]}>What is it about?</Text>
              <View style={styles.chips}>
                {TOPICS.map((t) => {
                  const on = t === topic;
                  return (
                    <Pressable
                      key={t}
                      onPress={() => setTopic(t)}
                      style={[styles.chip, on ? { backgroundColor: C.brand, borderColor: C.brand } : { borderColor: C.border, backgroundColor: C.dark ? '#161E2E' : '#FFFFFF' }]}
                      accessibilityRole="button"
                      accessibilityState={{ selected: on }}
                    >
                      <Text style={{ fontFamily: on ? F.label : F.medium, fontSize: 13.5, color: on ? '#FFFFFF' : C.text }}>{t}</Text>
                    </Pressable>
                  );
                })}
              </View>
              {!!hint[topic] && <Text style={[styles.small, { color: C.muted }]}>{hint[topic]}</Text>}
              <Text style={[styles.label, { color: C.text }]}>Your message</Text>
              <TextInput
                value={message}
                onChangeText={setMessage}
                multiline
                maxLength={2000}
                placeholder="Tell us what you think, or what went wrong"
                placeholderTextColor={C.muted}
                style={[styles.box, { color: C.text, borderColor: C.border, backgroundColor: C.dark ? '#161E2E' : '#FFFFFF' }]}
                accessibilityLabel="Your message"
              />
              {session ? (
                <Text style={[styles.small, { color: C.muted }]}>We'll reply to {user?.email}.</Text>
              ) : (
                <>
                  <Text style={[styles.label, { color: C.text }]}>Your email (optional)</Text>
                  <TextInput
                    value={email}
                    onChangeText={setEmail}
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoCorrect={false}
                    placeholder="Only if you'd like a reply"
                    placeholderTextColor={C.muted}
                    style={[styles.input, { color: C.text, borderColor: emailOk ? C.border : '#B42318', backgroundColor: C.dark ? '#161E2E' : '#FFFFFF' }]}
                    accessibilityLabel="Your email"
                  />
                </>
              )}
              {state === 'error' && <Text style={[styles.small, { color: '#B42318' }]}>Could not send. Check your connection and try again.</Text>}
              <Pressable onPress={send} disabled={!ok} style={[styles.main, { backgroundColor: C.dark ? '#FFFFFF' : '#0A0F1F', opacity: ok ? 1 : 0.35 }]} accessibilityRole="button">
                {state === 'busy' ? <ActivityIndicator color={C.dark ? '#0A0F1F' : '#FFFFFF'} /> : <Text style={[styles.mainText, { color: C.dark ? '#0A0F1F' : '#FFFFFF' }]}>Send</Text>}
              </Pressable>
              <Text style={[styles.small, { color: C.muted }]}>To report a mistake in a news story, use Report on that card instead.</Text>
            </ScrollView>
          </KeyboardAvoidingView>
        )}
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, height: 56, borderBottomWidth: 1 },
  back: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: F.head, fontSize: 18 },
  label: { fontFamily: F.head, fontSize: 14 },
  body: { fontFamily: F.body, fontSize: 14.5, lineHeight: 21 },
  small: { fontFamily: F.body, fontSize: 12.5, lineHeight: 17 },
  h: { fontFamily: F.brand, fontSize: 20 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7 },
  box: { minHeight: 140, borderWidth: 1, borderRadius: 12, padding: 12, fontFamily: F.body, fontSize: 15, textAlignVertical: 'top' },
  input: { height: 46, borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, fontFamily: F.medium, fontSize: 15 },
  main: { height: 50, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  mainText: { fontFamily: F.head, fontSize: 16 },
  done: { alignSelf: 'center', alignItems: 'center', gap: 12, padding: 24, paddingTop: 60 },
});
