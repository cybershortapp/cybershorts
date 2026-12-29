import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { buzz } from '../lib/buzz';
import { saveProfile, setAvatar, useAccount } from '../lib/sync';
import { F, useTheme } from '../theme';
import { Avatar, AVATARS } from './Brand';

/** A first name worth suggesting: Google's given name, unless it looks like an email handle or random letters. */
function suggest(name: string) {
  const first = name.trim().split(/\s+/)[0] ?? '';
  return /^[A-Za-zÀ-ÿ'-]{2,20}$/.test(first) ? first : '';
}

/**
 * The first time someone signs in: two quick steps before anything else.
 * 1. the name to show (Google's first name filled in, easy to change)  2. their picture. Both can be changed later in Account.
 */
export function ProfileSetup() {
  const C = useTheme();
  const { width } = useWindowDimensions();
  const { needsSetup, user } = useAccount();
  const [step, setStep] = useState<1 | 2>(1);
  const [name, setName] = useState('');
  const [pick, setPick] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');

  useEffect(() => {
    if (needsSetup) {
      setStep(1);
      setPick(null);
      setProblem('');
      setName(suggest(user?.name ?? ''));
    }
  }, [needsSetup]); // eslint-disable-line react-hooks/exhaustive-deps

  const W = Math.min(width, 560);
  const cols = 4;
  const cell = Math.floor((W - 40 - (cols - 1) * 8) / cols);
  const ok = name.trim().length >= 2;

  const finish = async () => {
    if (!pick) return;
    setBusy(true);
    setProblem('');
    try {
      setAvatar(pick);
      await saveProfile({ name, done: true });
      buzz.right();
    } catch (e) {
      setProblem(e instanceof Error ? e.message : 'Could not save. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible={needsSetup} animationType="slide" presentationStyle="fullScreen" onRequestClose={() => {
      if (step === 2) setStep(1);
    }}>
      <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top', 'bottom']}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <View style={[styles.top, { width: W }]}>
            <View style={styles.brandRow}>
              {step === 2 && (
                <Pressable onPress={() => setStep(1)} hitSlop={10} accessibilityRole="button" accessibilityLabel="Back to your name" style={{ marginLeft: -6 }}>
                  <MaterialCommunityIcons name="chevron-left" size={26} color={C.text} />
                </Pressable>
              )}
              <Image source={require('../../assets/logo-mark.png')} style={{ width: 28, height: 28 }} contentFit="contain" />
              <Text style={[styles.brand, { color: C.text }]}>CyberSid</Text>
              <Text style={[styles.step, { color: C.muted }]}>Step {step} of 2</Text>
            </View>
            <Text style={[styles.h1, { color: C.text }]}>{step === 1 ? 'Set up your profile' : 'Pick your picture'}</Text>
            <Text style={[styles.body, { color: C.muted }]}>
              {step === 1 ? `You're signed in as ${user?.email ?? ''}. You can change everything here later in Account.` : 'Choose the one that feels like you.'}
            </Text>
          </View>

          {step === 1 ? (
            <View style={[styles.fieldWrap, { width: W }]}>
              <Text style={[styles.label, { color: C.text }]}>What should we call you?</Text>
              <TextInput
                value={name}
                onChangeText={setName}
                placeholder="Your name"
                placeholderTextColor={C.muted}
                autoFocus
                autoCapitalize="words"
                autoCorrect={false}
                maxLength={40}
                returnKeyType="next"
                onSubmitEditing={() => ok && setStep(2)}
                style={[styles.input, { color: C.text, borderColor: C.brand, backgroundColor: C.dark ? '#161E2E' : '#FFFFFF' }]}
                accessibilityLabel="Your name"
              />
              <Text style={[styles.small, { color: C.muted }]}>Shown in your menu. Your certificate asks for your full name when you earn it.</Text>
            </View>
          ) : (
            <ScrollView style={{ flex: 1 }} contentContainerStyle={[styles.grid, { width: W }]}>
              {AVATARS.map((a) => {
                const on = a.id === pick;
                return (
                  <Pressable
                    key={a.id}
                    onPress={() => {
                      buzz.tick();
                      setPick(a.id);
                    }}
                    style={{ width: cell, alignItems: 'center', gap: 4, marginBottom: 6 }}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                    accessibilityLabel={a.name}
                  >
                    <View style={[styles.pickRing, { borderColor: on ? C.brand : 'transparent' }]}>
                      <Avatar id={a.id} size={cell - 16} />
                      {on && (
                        <View style={[styles.tick, { backgroundColor: C.brand }]}>
                          <MaterialCommunityIcons name="check" size={13} color="#FFFFFF" />
                        </View>
                      )}
                    </View>
                    <Text style={{ fontFamily: on ? F.head : F.label, fontSize: 12, color: on ? C.brandDark : C.text }}>{a.name}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          )}

          <View style={[styles.bottom, { width: W }]}>
            {!!problem && <Text style={[styles.small, { color: '#B42318', marginBottom: 8 }]}>{problem}</Text>}
            <Pressable
              onPress={step === 1 ? () => setStep(2) : finish}
              disabled={step === 1 ? !ok : !pick || busy}
              style={[styles.main, { backgroundColor: C.dark ? '#FFFFFF' : '#0A0F1F', opacity: (step === 1 ? ok : !!pick) ? 1 : 0.35 }]}
              accessibilityRole="button"
            >
              {busy ? <ActivityIndicator color={C.dark ? '#0A0F1F' : '#FFFFFF'} /> : <Text style={[styles.mainText, { color: C.dark ? '#0A0F1F' : '#FFFFFF' }]}>{step === 1 ? 'Next' : 'Finish'}</Text>}
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  top: { alignSelf: 'center', paddingHorizontal: 20, paddingTop: 18, gap: 6 },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  brand: { fontFamily: F.brand, fontSize: 17, letterSpacing: -0.4, flex: 1 },
  step: { fontFamily: F.label, fontSize: 12.5 },
  h1: { fontFamily: F.brand, fontSize: 24, letterSpacing: -0.4, marginTop: 12 },
  body: { fontFamily: F.body, fontSize: 14, lineHeight: 20 },
  fieldWrap: { alignSelf: 'center', paddingHorizontal: 20, paddingTop: 18, gap: 8, flex: 1 },
  label: { fontFamily: F.head, fontSize: 14 },
  input: { height: 50, borderRadius: 12, borderWidth: 1.5, paddingHorizontal: 14, fontFamily: F.medium, fontSize: 17 },
  small: { fontFamily: F.body, fontSize: 12.5, lineHeight: 17 },
  grid: { alignSelf: 'center', flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 20, paddingTop: 14, paddingBottom: 12 },
  pickRing: { borderWidth: 3, borderRadius: 20, padding: 3 },
  tick: { position: 'absolute', right: -4, top: -4, width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  bottom: { alignSelf: 'center', paddingHorizontal: 20, paddingTop: 10, paddingBottom: 14 },
  main: { height: 52, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  mainText: { fontFamily: F.head, fontSize: 16 },
});
