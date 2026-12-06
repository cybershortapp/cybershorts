import { MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useMemo, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';

import { buzz } from '../lib/buzz';
import type { Game } from '../lib/extras';
import { collectGroup, formatCount, shuffled } from '../lib/newsGames';
import { F } from '../theme';
import { Feedback, INK, useHud, usePop, useShake } from './GameKit';

/**
 * The four news games of release 1.0.7 (data built on the phone in lib/newsGames.ts). They sit inside the
 * shared GameCard, so they get the same top bar, hearts, XP and win screen as the other games.
 */
type GameProps = { game: Game; active: boolean; image?: string | null };

function NextBtn({ label, onPress, dark }: { label: string; onPress: () => void; dark?: boolean }) {
  return (
    <Pressable onPress={onPress} style={[styles.next, dark && { backgroundColor: '#FDE68A' }]} accessibilityRole="button">
      <Text style={[styles.nextText, dark && { color: '#14163A' }]}>{label}</Text>
    </Pressable>
  );
}

// ---------------------------------------------------------------------------------------------------
// Cyberdle: guess the five-letter cyber word in six tries
// ---------------------------------------------------------------------------------------------------
type Mark = 'hit' | 'near' | 'miss';
function marks(guess: string, word: string): Mark[] {
  const out: Mark[] = Array(word.length).fill('miss');
  const left: Record<string, number> = {};
  for (let i = 0; i < word.length; i++) {
    if (guess[i] === word[i]) out[i] = 'hit';
    else left[word[i]] = (left[word[i]] ?? 0) + 1;
  }
  for (let i = 0; i < word.length; i++) {
    if (out[i] !== 'hit' && left[guess[i]]) {
      out[i] = 'near';
      left[guess[i]]--;
    }
  }
  return out;
}
const MARK_BG: Record<Mark, string> = { hit: '#16A34A', near: '#E8A317', miss: '#7C8396' };
const TRIES = 6;
const KEYS = ['QWERTYUIOP', 'ASDFGHJKL', '<ZXCVBNM>'];

export function Cyberdle({ game }: GameProps) {
  const hud = useHud();
  const word: string = String(game.data?.word ?? 'PATCH').toUpperCase();
  const clue: string = game.data?.clue ?? '';
  const news: string = game.data?.news ?? '';
  const [guesses, setGuesses] = useState<string[]>([]);
  const [cur, setCur] = useState('');
  const [bad, setBad] = useState(0);
  const shake = useShake(bad || null);
  const won = guesses[guesses.length - 1] === word;
  const over = won || guesses.length >= TRIES;
  useEffect(() => hud.step(0, TRIES), []); // eslint-disable-line react-hooks/exhaustive-deps

  // the best thing known about each letter, for the keyboard colours
  const known = useMemo(() => {
    const k: Record<string, Mark> = {};
    for (const g of guesses) {
      marks(g, word).forEach((m, i) => {
        const was = k[g[i]];
        if (m === 'hit' || (m === 'near' && was !== 'hit') || !was) k[g[i]] = m;
      });
    }
    return k;
  }, [guesses, word]);

  const press = (key: string) => {
    if (over) return;
    if (key === '<') {
      setCur((c) => c.slice(0, -1));
      buzz.tick();
    } else if (key === '>') {
      if (cur.length < word.length) {
        setBad((b) => b + 1);
        buzz.wrong();
        return;
      }
      const next = [...guesses, cur];
      setGuesses(next);
      setCur('');
      hud.step(next.length, TRIES);
      if (cur === word) buzz.right();
      else buzz.tap();
    } else if (cur.length < word.length) {
      setCur((c) => c + key);
      buzz.tick();
    }
  };

  const rows = Array.from({ length: TRIES }, (_, r) => (r < guesses.length ? guesses[r] : r === guesses.length ? cur : ''));
  return (
    <View style={{ flexGrow: 1 }}>
      {!over && (
        <View style={{ gap: 6, marginBottom: 10 }}>
          <View style={styles.clue}>
            <MaterialCommunityIcons name="lightbulb-on-outline" size={16} color="#92600A" />
            <Text style={styles.clueText}>Clue: {clue}{guesses.length >= 3 ? ` It starts with ${word[0]}.` : ''}</Text>
          </View>
          <View style={styles.legend}>
            <Text style={styles.legendText}>Type a {word.length}-letter word, tap</Text>
            <MaterialCommunityIcons name="keyboard-return" size={14} color="rgba(21,23,43,0.6)" />
            <Text style={styles.legendText}> </Text>
            <View style={[styles.dot, { backgroundColor: MARK_BG.hit }]} /><Text style={styles.legendText}>right place</Text>
            <View style={[styles.dot, { backgroundColor: MARK_BG.near }]} /><Text style={styles.legendText}>wrong place</Text>
            <View style={[styles.dot, { backgroundColor: MARK_BG.miss }]} /><Text style={styles.legendText}>not in word</Text>
          </View>
        </View>
      )}
      <Animated.View style={{ gap: 4, alignSelf: 'center', transform: [{ translateX: shake }] }}>
        {rows.map((g, r) => {
          const m = r < guesses.length ? marks(g, word) : null;
          return (
            <View key={r} style={{ flexDirection: 'row', gap: 4 }}>
              {Array.from({ length: word.length }, (_, i) => (
                <View key={i} style={[styles.tile, m ? { backgroundColor: MARK_BG[m[i]], borderColor: MARK_BG[m[i]] } : g[i] ? { borderColor: INK } : null]}>
                  <Text style={[styles.tileText, m && { color: '#FFFFFF' }]}>{g[i] ?? ''}</Text>
                </View>
              ))}
            </View>
          );
        })}
      </Animated.View>
      {over ? (
        <View style={{ marginTop: 12, gap: 10 }}>
          <Feedback good={won} title={won ? `You got it: ${word}` : `It was ${word}`} text={`${clue}${news ? `\nIn the news: ${news}` : ''}`} k={guesses.length} />
          <NextBtn
            label="See my score"
            onPress={() => hud.finish({
              won, score: won ? TRIES + 1 - guesses.length : 0, total: TRIES,
              xp: won ? 40 + (TRIES - guesses.length) * 20 : 10, badge: won ? 'cyberdle' : undefined,
              line: 'A new cyber word every day. Come back tomorrow.',
            })}
          />
        </View>
      ) : (
        <View style={{ marginTop: 10, gap: 5 }}>
          {KEYS.map((row) => (
            <View key={row} style={{ flexDirection: 'row', gap: 4, justifyContent: 'center' }}>
              {row.split('').map((k) => {
                const wide = k === '<' || k === '>';
                const m = known[k];
                return (
                  <Pressable
                    key={k}
                    onPress={() => press(k)}
                    style={[styles.key, wide && { flex: 1.6 }, m && { backgroundColor: MARK_BG[m] }]}
                    accessibilityRole="button"
                    accessibilityLabel={k === '<' ? 'Delete' : k === '>' ? 'Enter' : k}
                  >
                    {k === '<' ? (
                      <MaterialCommunityIcons name="backspace-outline" size={18} color={INK} />
                    ) : k === '>' ? (
                      <MaterialCommunityIcons name="keyboard-return" size={18} color={INK} />
                    ) : (
                      <Text style={[styles.keyText, m && { color: '#FFFFFF' }]}>{k}</Text>
                    )}
                  </Pressable>
                );
              })}
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

// ---------------------------------------------------------------------------------------------------
// Chain Breaker: put today's real attack back in order, then pick where to break it
// ---------------------------------------------------------------------------------------------------
type Step = { title: string; stop: string; stage: string };
export function ChainBreaker({ game }: GameProps) {
  const hud = useHud();
  const steps: Step[] = (game.data?.steps ?? []).filter((s: Step) => s?.title);
  const lesson: string = game.data?.lesson ?? '';
  const order = useMemo(() => {
    const idx = steps.map((_, i) => i);
    let o = shuffled(idx, game.id);
    if (o.every((v, i) => v === i)) o = [...o].reverse(); // never already in order
    return o;
  }, [game.id, steps.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const [placed, setPlaced] = useState(0);
  const [misses, setMisses] = useState(0);
  const [wrong, setWrong] = useState<{ i: number; n: number } | null>(null);
  const [broke, setBroke] = useState<number | null>(null);
  const shake = useShake(wrong?.n ?? null);
  const pop = usePop(placed || null, 0.85);
  const all = placed >= steps.length;
  useEffect(() => hud.step(0, steps.length), []); // eslint-disable-line react-hooks/exhaustive-deps

  const tap = (i: number) => {
    if (all) return;
    if (i === placed) {
      setPlaced(placed + 1);
      hud.step(placed + 1, steps.length);
      buzz.right();
    } else {
      setMisses((m) => m + 1);
      setWrong({ i, n: (wrong?.n ?? 0) + 1 });
      hud.miss();
      buzz.wrong();
    }
  };

  return (
    <View style={{ flexGrow: 1 }}>
      <Text style={styles.help}>{all ? (broke == null ? 'Now tap the step where you would break the chain.' : 'Chain broken.') : 'Tap the steps in the order the attack happened.'}</Text>
      <View style={{ marginTop: 8 }}>
        <View style={styles.rail} />
        {steps.map((s, i) => {
          const on = i < placed;
          const chosen = broke === i;
          return (
            <Pressable
              key={i}
              disabled={!all || broke != null}
              onPress={() => {
                setBroke(i);
                buzz.thump();
              }}
              style={styles.slotRow}
              accessibilityRole={all ? 'button' : undefined}
            >
              <View style={[styles.slotNum, on ? { backgroundColor: chosen ? '#E5243B' : '#0E9F6E', borderColor: chosen ? '#E5243B' : '#0E9F6E' } : null]}>
                {chosen ? <MaterialCommunityIcons name="content-cut" size={15} color="#FFFFFF" /> : <Text style={[styles.slotNumText, on && { color: '#FFFFFF' }]}>{i + 1}</Text>}
              </View>
              <Animated.View style={[styles.slot, on ? styles.slotOn : null, chosen && { borderColor: '#E5243B', backgroundColor: '#FFF1F2' }, on && i === placed - 1 && !all ? { transform: [{ scale: pop }] } : null]}>
                <Text style={[styles.slotText, !on && { color: 'rgba(21,23,43,0.35)' }]} numberOfLines={2}>{on ? s.title : 'Next step?'}</Text>
              </Animated.View>
            </Pressable>
          );
        })}
      </View>
      {!all && (
        <View style={styles.chips}>
          {order.filter((i) => i >= placed).map((i) => (
            <Animated.View key={i} style={wrong?.i === i ? { transform: [{ translateX: shake }] } : null}>
              <Pressable onPress={() => tap(i)} style={styles.chip} accessibilityRole="button">
                <Text style={styles.chipText}>{steps[i].title}</Text>
              </Pressable>
            </Animated.View>
          ))}
        </View>
      )}
      {broke != null && (
        <View style={{ marginTop: 12, gap: 10 }}>
          <Feedback good title={broke === 0 ? 'Best spot: stopped at the way in' : 'That would have helped'} text={steps[broke].stop} k={broke} />
          <NextBtn
            label="See my score"
            onPress={() => hud.finish({
              won: true, score: Math.max(0, steps.length - misses), total: steps.length,
              xp: steps.length * 20 + (broke === 0 ? 40 : 20), badge: misses === 0 ? 'chain_breaker' : undefined,
              line: lesson || 'Stop an attack at its first step and the rest never happens.',
            })}
          />
        </View>
      )}
    </View>
  );
}

// ---------------------------------------------------------------------------------------------------
// Bigger or Smaller: did this breach hit more people or fewer?
// ---------------------------------------------------------------------------------------------------
type Item = { name: string; what: string; count: number; headline: string };
export function BiggerSmaller({ game }: GameProps) {
  const hud = useHud();
  const items: Item[] = (game.data?.items ?? []).filter((x: Item) => x?.count > 0);
  const rounds = Math.min(5, items.length - 1);
  const [r, setR] = useState(0);
  const [pick, setPick] = useState<'more' | 'fewer' | null>(null);
  const [score, setScore] = useState(0);
  const pop = usePop(pick, 0.7);
  useEffect(() => hud.step(0, rounds), []); // eslint-disable-line react-hooks/exhaustive-deps
  const a = items[r];
  const b = items[r + 1];
  if (!a || !b) return null;
  const truth: 'more' | 'fewer' = b.count > a.count ? 'more' : 'fewer';
  const right = pick === truth;

  const choose = (p: 'more' | 'fewer') => {
    if (pick) return;
    setPick(p);
    if (p === truth) {
      setScore((s) => s + 1);
      buzz.right();
    } else {
      hud.miss();
      buzz.wrong();
    }
    hud.step(r + 1, rounds);
  };
  const last = r >= rounds - 1;

  const Card = ({ it, colors, hide }: { it: Item; colors: [string, string]; hide: boolean }) => (
    <LinearGradient colors={colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.bsCard}>
      <Text style={styles.bsName} numberOfLines={2}>{it.name}</Text>
      {hide ? (
        <Text style={styles.bsCount}>? ? ?</Text>
      ) : (
        <Animated.Text style={[styles.bsCount, it === b ? { transform: [{ scale: pop }] } : null]}>{formatCount(it.count)}</Animated.Text>
      )}
      <Text style={styles.bsWhat} numberOfLines={1}>{it.what}</Text>
    </LinearGradient>
  );

  return (
    <View style={{ flexGrow: 1 }}>
      <View style={{ gap: 8 }}>
        <Card it={a} colors={['#F97316', '#EF4444']} hide={false} />
        <View style={styles.vs}><Text style={styles.vsText}>VS</Text></View>
        <Card it={b} colors={['#6366F1', '#A855F7']} hide={!pick} />
      </View>
      {!pick ? (
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
          <Pressable onPress={() => choose('more')} style={[styles.bsBtn, { backgroundColor: '#15172B' }]} accessibilityRole="button">
            <MaterialCommunityIcons name="arrow-up-bold" size={18} color="#FFFFFF" />
            <Text style={styles.bsBtnText}>More people</Text>
          </Pressable>
          <Pressable onPress={() => choose('fewer')} style={[styles.bsBtn, { backgroundColor: '#15172B' }]} accessibilityRole="button">
            <MaterialCommunityIcons name="arrow-down-bold" size={18} color="#FFFFFF" />
            <Text style={styles.bsBtnText}>Fewer people</Text>
          </Pressable>
        </View>
      ) : (
        <View style={{ marginTop: 12, gap: 10 }}>
          <Feedback good={right} title={right ? 'Correct' : 'Not quite'} text={`${b.name}: ${formatCount(b.count)} ${b.what}, ${truth === 'more' ? 'more' : 'fewer'} than ${a.name}.`} k={r} />
          <NextBtn
            label={last ? 'See my score' : 'Next breach'}
            onPress={() => {
              if (last) {
                hud.finish({ won: score >= Math.ceil(rounds * 0.6), score, total: rounds, xp: score * 30, badge: score === rounds ? 'bigger_smaller' : undefined, line: 'Every one of these breaches is in the news right now. Check if your details were caught up.' });
                return;
              }
              setR(r + 1);
              setPick(null);
            }}
          />
        </View>
      )}
    </View>
  );
}

// ---------------------------------------------------------------------------------------------------
// Most Wanted: name the hacker group from its redacted file, and collect its card
// ---------------------------------------------------------------------------------------------------
type Round = { id: string; name: string; aliases: string[]; profile: string; methods: string[]; news: string; options: string[] };
export function MostWanted({ game }: GameProps) {
  const hud = useHud();
  const rounds: Round[] = (game.data?.rounds ?? []).filter((x: Round) => x?.name && x.options?.length);
  const [r, setR] = useState(0);
  const [pick, setPick] = useState<string | null>(null);
  const [score, setScore] = useState(0);
  useEffect(() => hud.step(0, rounds.length), []); // eslint-disable-line react-hooks/exhaustive-deps
  const q = rounds[r];
  if (!q) return null;
  const right = pick === q.name;
  const last = r >= rounds.length - 1;

  const choose = (name: string) => {
    if (pick) return;
    setPick(name);
    if (name === q.name) {
      setScore((s) => s + 1);
      collectGroup(q.id, q.name);
      buzz.right();
    } else {
      hud.miss();
      buzz.wrong();
    }
    hud.step(r + 1, rounds.length);
  };

  return (
    <View style={{ flexGrow: 1 }}>
      <LinearGradient colors={['#1E1B4B', '#0B1020']} style={styles.file}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Text style={styles.fileKick}>WANTED FILE {r + 1} OF {rounds.length}</Text>
          <Text style={[styles.fileKick, { color: '#F0ABFC' }]}>{pick ? (right ? 'IDENTIFIED' : 'ESCAPED') : 'NAME REDACTED'}</Text>
        </View>
        <Text style={styles.fileText}>{q.profile}</Text>
        {q.methods.length > 0 && (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
            {q.methods.map((m) => <Text key={m} style={styles.method}>{m}</Text>)}
          </View>
        )}
        <Text style={styles.fileNews} numberOfLines={2}>In the news: {q.news}</Text>
      </LinearGradient>
      <View style={{ gap: 8, marginTop: 10 }}>
        {q.options.map((o) => {
          const isRight = pick && o === q.name;
          const isWrong = pick === o && !right;
          return (
            <Pressable key={o} onPress={() => choose(o)} style={[styles.opt, isRight && styles.optRight, isWrong && styles.optWrong]} accessibilityRole="button">
              <Text style={styles.optText}>{o}</Text>
            </Pressable>
          );
        })}
      </View>
      {pick && (
        <View style={{ marginTop: 10, gap: 10 }}>
          <Feedback good={right} title={right ? `Card collected: ${q.name}` : `It was ${q.name}`} text={q.aliases.length ? `Also known as ${q.aliases.join(', ')}.` : ''} k={r} />
          <NextBtn
            label={last ? 'See my score' : 'Next file'}
            onPress={() => {
              if (last) {
                hud.finish({ won: score >= Math.ceil(rounds.length / 2), score, total: rounds.length, xp: score * 40, badge: score === rounds.length ? 'most_wanted' : undefined, line: 'Read a story that names a group to collect its card too.' });
                return;
              }
              setR(r + 1);
              setPick(null);
            }}
          />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  next: { alignSelf: 'center', minHeight: 46, borderRadius: 23, paddingHorizontal: 24, backgroundColor: INK, justifyContent: 'center' },
  nextText: { color: '#FFFFFF', fontFamily: F.head, fontSize: 14.5 },
  tile: { width: 34, height: 34, borderRadius: 7, borderWidth: 2, borderColor: 'rgba(21,23,43,0.15)', backgroundColor: 'rgba(255,255,255,0.75)', alignItems: 'center', justifyContent: 'center' },
  tileText: { color: INK, fontFamily: F.brand, fontSize: 17 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 4 },
  legendText: { color: 'rgba(21,23,43,0.6)', fontFamily: F.label, fontSize: 11.5 },
  dot: { width: 10, height: 10, borderRadius: 3, marginLeft: 4 },
  clue: { flexDirection: 'row', gap: 8, alignItems: 'flex-start', padding: 10, borderRadius: 12, backgroundColor: '#FEF3C7' },
  clueText: { flex: 1, color: '#3D2E00', fontFamily: F.label, fontSize: 13, lineHeight: 18 },
  key: { flex: 1, maxWidth: 32, height: 38, borderRadius: 7, backgroundColor: 'rgba(255,255,255,0.9)', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(21,23,43,0.1)' },
  keyText: { color: INK, fontFamily: F.head, fontSize: 15 },
  help: { color: 'rgba(21,23,43,0.65)', fontFamily: F.label, fontSize: 13 },
  rail: { position: 'absolute', left: 15, top: 18, bottom: 18, width: 2, backgroundColor: 'rgba(14,159,110,0.3)' },
  slotRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4 },
  slotNum: { width: 32, height: 32, borderRadius: 16, borderWidth: 2, borderStyle: 'dashed', borderColor: 'rgba(21,23,43,0.25)', backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  slotNumText: { color: 'rgba(21,23,43,0.45)', fontFamily: F.head, fontSize: 13 },
  slot: { flex: 1, minHeight: 40, borderRadius: 12, borderWidth: 1.5, borderStyle: 'dashed', borderColor: 'rgba(21,23,43,0.18)', paddingHorizontal: 12, paddingVertical: 8, justifyContent: 'center' },
  slotOn: { borderStyle: 'solid', borderColor: '#99F6E4', backgroundColor: '#F0FDFA' },
  slotText: { color: INK, fontFamily: F.label, fontSize: 13.5, lineHeight: 18 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  chip: { borderRadius: 12, borderWidth: 2, borderColor: '#0F766E', backgroundColor: '#FFFFFF', paddingHorizontal: 12, paddingVertical: 9 },
  chipText: { color: INK, fontFamily: F.head, fontSize: 13.5 },
  bsCard: { borderRadius: 20, padding: 14 },
  bsName: { color: '#FFFFFF', fontFamily: F.head, fontSize: 16, lineHeight: 20 },
  bsCount: { color: '#FFFFFF', fontFamily: F.brand, fontSize: 30, lineHeight: 36, marginTop: 4 },
  bsWhat: { color: 'rgba(255,255,255,0.88)', fontFamily: F.medium, fontSize: 13 },
  vs: { position: 'absolute', alignSelf: 'center', top: '50%', marginTop: -22, width: 44, height: 44, borderRadius: 22, backgroundColor: INK, borderWidth: 3, borderColor: '#FFF6EE', alignItems: 'center', justifyContent: 'center', zIndex: 2 },
  vsText: { color: '#FFFFFF', fontFamily: F.brand, fontSize: 14 },
  bsBtn: { flex: 1, minHeight: 50, borderRadius: 16, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center' },
  bsBtnText: { color: '#FFFFFF', fontFamily: F.head, fontSize: 15 },
  file: { borderRadius: 20, padding: 14 },
  fileKick: { color: '#C4B5FD', fontFamily: F.brand, fontSize: 10.5, letterSpacing: 1.2 },
  fileText: { color: '#FFFFFF', fontFamily: F.label, fontSize: 14, lineHeight: 20, marginTop: 8 },
  method: { color: '#DDD6FE', fontFamily: F.medium, fontSize: 11.5, backgroundColor: 'rgba(196,181,253,0.16)', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3, overflow: 'hidden' },
  fileNews: { color: 'rgba(255,255,255,0.65)', fontFamily: F.body, fontSize: 12, lineHeight: 16, marginTop: 10 },
  opt: { minHeight: 48, borderRadius: 14, borderWidth: 2, borderColor: 'rgba(21,23,43,0.14)', backgroundColor: '#FFFFFF', paddingHorizontal: 14, justifyContent: 'center' },
  optRight: { borderColor: '#16A34A', backgroundColor: '#ECFDF3' },
  optWrong: { borderColor: '#E5243B', backgroundColor: '#FFF1F2' },
  optText: { color: INK, fontFamily: F.head, fontSize: 15 },
});
