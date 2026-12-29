import { MaterialCommunityIcons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useRef, useState } from 'react';
import { Animated, Linking, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Svg, { Defs, Ellipse, G, Line, LinearGradient as SvgGradient, Path, Polygon, Rect, Stop, Text as SvgText } from 'react-native-svg';

import { buzz } from '../lib/buzz';
import { F, useTheme } from '../theme';
import { AcademyLogo } from './Brand';
import { PRIVACY_URL } from './Menu';

const LESSONS = 50;

/**
 * CyberSid Academy's own page: the free PSF course as a book, then blank locked books for what's coming.
 * The locked books have no titles on purpose, so the next courses can be decided later.
 */
export function AcademyHome({ onBack, onOpen, onCheck }: { onBack: () => void; onOpen: () => void; onCheck: () => void }) {
  const C = useTheme();
  const { width } = useWindowDimensions();
  const W = Math.min(width, 640);
  const [lessons, setLessons] = useState(0);
  useEffect(() => {
    AsyncStorage.getItem('psf-progress')
      .then((v) => setLessons(Math.min(LESSONS, Object.keys(JSON.parse(v || '{}')).length)))
      .catch(() => {});
  }, []);
  const bookW = Math.round(Math.min(170, W * 0.4));
  const lockedW = Math.floor((W - 32 - 24) / 3);
  const line = C.dark ? 'rgba(255,255,255,0.08)' : '#E3E8F2';

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <View style={[styles.head, { borderBottomColor: line, backgroundColor: C.dark ? C.bg : '#FFFFFF' }]}>
        <Pressable onPress={onBack} hitSlop={10} style={styles.back} accessibilityRole="button" accessibilityLabel="Back to the news">
          <MaterialCommunityIcons name="chevron-left" size={26} color={C.text} />
        </Pressable>
        <AcademyLogo size={32} />
        <Text style={[styles.title, { color: C.text }]}>CyberSid Academy</Text>
      </View>

      <ScrollView contentContainerStyle={{ paddingBottom: 24, alignSelf: 'center', width: W }}>
        <View style={styles.course}>
          <Pressable onPress={onOpen} accessibilityRole="button" accessibilityLabel="Open the Personal Security Foundation course">
            <PsfBook width={bookW} />
          </Pressable>
          <View style={{ flex: 1, gap: 8, paddingTop: 4 }}>
            <Text style={styles.free}>Free</Text>
            <Text style={[styles.courseTitle, { color: C.text }]}>Personal Security Foundation</Text>
            <Text style={[styles.body, { color: C.muted }]}>6 chapters, 50 lessons, a final check and a certificate.</Text>
            <View style={[styles.bar, { backgroundColor: C.dark ? '#26304A' : '#E3E8F2' }]}>
              <View style={{ width: `${Math.max(2, Math.round((lessons / LESSONS) * 100))}%`, height: 6, borderRadius: 3, backgroundColor: '#6A3FE0' }} />
            </View>
            <Text style={[styles.small, { color: C.muted }]}>{lessons ? `${lessons} of ${LESSONS} lessons done` : 'Not started yet'}</Text>
            <Pressable onPress={onOpen} style={[styles.go, { backgroundColor: C.dark ? '#FFFFFF' : '#0A0F1F' }]} accessibilityRole="button">
              <Text style={[styles.goText, { color: C.dark ? '#0A0F1F' : '#FFFFFF' }]}>{lessons ? 'Continue' : 'Start the course'}</Text>
            </Pressable>
          </View>
        </View>

        <Text style={[styles.h2, { color: C.text }]}>More great stuff is coming soon</Text>
        <Text style={[styles.body, { color: C.muted, marginHorizontal: 16, marginBottom: 14 }]}>New courses are on the way.</Text>
        <View style={styles.locked}>
          {LOCKED.map((g, i) => (
            <LockedBook key={i} colors={g} width={lockedW} />
          ))}
        </View>
      </ScrollView>

      <View style={[styles.foot, { borderTopColor: line, backgroundColor: C.dark ? C.bg : '#FFFFFF' }]}>
        <Pressable onPress={onCheck} hitSlop={8} accessibilityRole="button">
          <Text style={[styles.footText, { color: C.brandDark, fontFamily: F.label }]}>Check a certificate</Text>
        </Pressable>
        <Pressable onPress={() => Linking.openURL(PRIVACY_URL).catch(() => {})} hitSlop={8} accessibilityRole="link">
          <Text style={[styles.footText, { color: C.muted }]}>Privacy policy</Text>
        </Pressable>
      </View>
    </View>
  );
}

/** A locked course: shakes and buzzes when tapped, like the locked lessons inside the course. */
function LockedBook({ colors, width }: { colors: [string, string]; width: number }) {
  const x = useRef(new Animated.Value(0)).current;
  const [said, setSaid] = useState(false);
  const shake = () => {
    buzz.wrong();
    setSaid(true);
    x.setValue(0);
    Animated.sequence(
      [10, -10, 8, -8, 4, 0].map((v) => Animated.timing(x, { toValue: v, duration: 55, useNativeDriver: true })),
    ).start();
  };
  return (
    <Pressable onPress={shake} accessibilityRole="button" accessibilityLabel="Locked course, coming soon">
      <Animated.View style={{ transform: [{ translateX: x }] }}>
        <LinearGradient colors={colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.lockedBook, { width, height: Math.round(width * 1.36) }]}>
          <View style={styles.shine} />
          <Image source={require('../../assets/logo-mark.png')} style={{ width: width * 0.45, height: width * 0.45, opacity: 0.2 }} tintColor="#FFFFFF" contentFit="contain" />
          <View style={styles.lock}>
            <MaterialCommunityIcons name="lock" size={13} color="#0A0F1F" />
          </View>
          {said && (
            <View style={styles.soon}>
              <Text style={styles.soonText}>Coming soon</Text>
            </View>
          )}
        </LinearGradient>
      </Animated.View>
    </Pressable>
  );
}

const LOCKED: [string, string][] = [
  ['#2563F5', '#1F3A8A'],
  ['#6A3FE0', '#3B2399'],
  ['#22B8F0', '#1F55D8'],
];

/** The PSF course as a book: spine, page edges, faceted cover in CyberSid colours. */
function PsfBook({ width }: { width: number }) {
  const h = Math.round(width * (214 / 156));
  return (
    <Svg width={width} height={h} viewBox="0 0 156 214">
      <Defs>
        <SvgGradient id="pc1" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#1F3A8A" />
          <Stop offset="1" stopColor="#0B1838" />
        </SvgGradient>
        <SvgGradient id="pc2" x1="0" y1="0" x2="1" y2="0">
          <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0.22} />
          <Stop offset="1" stopColor="#FFFFFF" stopOpacity={0} />
        </SvgGradient>
      </Defs>
      <Ellipse cx={80} cy={209} rx={70} ry={4} fill="#0A0F1F" opacity={0.18} />
      <Polygon points="146,6 152,10 152,206 146,204" fill="#E8E2D0" />
      <Path d="M147 14v188M149.5 16v186" stroke="#CFC6AE" strokeWidth={0.8} />
      <Rect x={0} y={2} width={146} height={204} rx={6} fill="url(#pc1)" />
      <Polygon points="16,206 74,96 146,172 146,206" fill="#2563F5" opacity={0.55} />
      <Polygon points="70,206 126,70 146,96 146,206" fill="#2563F5" opacity={0.9} />
      <Polygon points="16,2 96,2 46,64" fill="#6A3FE0" opacity={0.9} />
      <Polygon points="104,2 146,2 146,54" fill="#22B8F0" opacity={0.85} />
      <Polygon points="96,2 104,2 146,54 146,70 120,40" fill="#6A3FE0" opacity={0.5} />
      <Polygon points="100,108 122,116 120,140 100,156 80,140 78,116" fill="#FFFFFF" opacity={0.14} />
      <Polygon points="100,108 122,116 120,140 100,156" fill="#FFFFFF" opacity={0.1} />
      <Path d="M92 131l6 6 11-12" stroke="#FFFFFF" strokeWidth={3.5} strokeLinecap="round" strokeLinejoin="round" fill="none" opacity={0.85} />
      <Rect x={0} y={2} width={16} height={204} rx={5} fill="#06102A" />
      <Rect x={16} y={2} width={10} height={204} fill="url(#pc2)" />
      <Line x1={16} y1={2} x2={16} y2={206} stroke="#22B8F0" strokeWidth={2} />
      <SvgText x={28} y={90} fontFamily={F.brand} fontSize={46} fill="#FFFFFF" letterSpacing={-1}>PSF</SvgText>
      <SvgText x={29} y={108} fontFamily={F.head} fontSize={8.5} fill="#BFEAFF" letterSpacing={0.4}>PERSONAL SECURITY</SvgText>
      <SvgText x={29} y={120} fontFamily={F.head} fontSize={8.5} fill="#BFEAFF" letterSpacing={0.4}>FOUNDATION</SvgText>
      <Rect x={29} y={128} width={48} height={14} rx={7} fill="#22B8F0" />
      <SvgText x={35} y={138} fontFamily={F.brand} fontSize={8} fill="#0A0F1F">Course 1</SvgText>
      {/* the Academy cap, small */}
      <G transform="translate(29 179) scale(0.3)">
        <Rect width={64} height={64} rx={16} fill="#0B1838" />
        <Polygon points="18,31 46,31 46,42 32,49 18,42" fill="#22B8F0" />
        <Polygon points="32,13 58,25 32,25" fill="#6A3FE0" />
        <Polygon points="32,13 6,25 32,25" fill="#8F6BF0" />
        <Polygon points="6,25 32,37 32,25" fill="#2563F5" />
        <Polygon points="58,25 32,37 32,25" fill="#1F55D8" />
        <Polygon points="49,40 55,40 54,47 50,47" fill="#F5B75F" />
      </G>
      <SvgText x={52} y={192} fontFamily={F.head} fontSize={9} fill="#FFFFFF">CyberSid Academy</SvgText>
    </Svg>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 8, height: 56, borderBottomWidth: 1 },
  back: { width: 40, height: 44, alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: F.brand, fontSize: 18, letterSpacing: -0.4 },
  course: { flexDirection: 'row', gap: 16, padding: 16, paddingTop: 20 },
  free: { alignSelf: 'flex-start', paddingHorizontal: 9, paddingVertical: 3, borderRadius: 999, backgroundColor: '#E3F7EC', color: '#0F6E3E', fontFamily: F.head, fontSize: 12, overflow: 'hidden' },
  courseTitle: { fontFamily: F.brand, fontSize: 19, lineHeight: 24 },
  body: { fontFamily: F.body, fontSize: 13.5, lineHeight: 19 },
  small: { fontFamily: F.body, fontSize: 12 },
  bar: { height: 6, borderRadius: 3, overflow: 'hidden' },
  go: { marginTop: 4, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  goText: { fontFamily: F.head, fontSize: 15 },
  h2: { fontFamily: F.brand, fontSize: 17, marginTop: 20, marginHorizontal: 16, marginBottom: 4 },
  locked: { flexDirection: 'row', gap: 12, paddingHorizontal: 16 },
  lockedBook: { borderTopLeftRadius: 4, borderBottomLeftRadius: 4, borderTopRightRadius: 10, borderBottomRightRadius: 10, borderLeftWidth: 9, borderLeftColor: 'rgba(6,16,42,0.35)', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  shine: { position: 'absolute', top: -40, left: -30, width: 70, height: 260, backgroundColor: 'rgba(255,255,255,0.12)', transform: [{ rotate: '25deg' }] },
  lock: { position: 'absolute', top: 8, right: 8, width: 26, height: 26, borderRadius: 13, backgroundColor: 'rgba(255,255,255,0.92)', alignItems: 'center', justifyContent: 'center' },
  soon: { position: 'absolute', bottom: 10, alignSelf: 'center', backgroundColor: 'rgba(10,15,31,0.75)', borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3 },
  soonText: { color: '#FFFFFF', fontFamily: F.label, fontSize: 11 },
  foot: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 14, borderTopWidth: 1 },
  footText: { fontSize: 14, fontFamily: F.medium },
});
