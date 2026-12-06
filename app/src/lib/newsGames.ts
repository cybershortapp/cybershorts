import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

import { gameSeen, newsBrief, type PoolGame } from './extras';
import { regionCountries } from './region';
import { supabase } from './supabase';
import type { ChainStep, Incident } from './types';

/**
 * Release 1.0.7: four news games built on the phone from the news the app already has, so the server
 * needs no changes and no new AI calls.
 *  - Cyberdle: guess today's cyber word in 6 tries (our own word list and meanings, never AI).
 *  - Chain Breaker: put a real attack from the news back in order, then pick where to break it.
 *  - Bigger or Smaller: which breach hit more people? Only numbers checked against the story text.
 *  - Most Wanted: name the hacker group from its redacted file, and collect its card.
 */

const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const dayNumber = () => Math.floor(new Date(`${dayKey()}T12:00:00Z`).getTime() / 86400000);
/** A number from a text, the same every time for the same text. */
function hash(s: string) {
  let h = 0;
  for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) | 0;
  return Math.abs(h);
}
export function shuffled<T>(items: T[], seed: string): T[] {
  const out = [...items];
  let h = hash(seed) || 1;
  for (let i = out.length - 1; i > 0; i--) {
    h = (h * 1103515245 + 12345) & 0x7fffffff;
    const j = h % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------
// Cyberdle: five-letter words, each with a plain meaning we wrote ourselves
// ---------------------------------------------------------------------------------------------------
export const WORDS: [string, string][] = [
  ['PATCH', 'A software update that fixes a security flaw.'],
  ['VIRUS', 'Harmful code that spreads by attaching itself to files or programs.'],
  ['PHISH', 'To trick someone with a fake message into giving away details.'],
  ['SPOOF', 'To fake a sender, number or website so it looks trusted.'],
  ['PROXY', 'A server that passes your traffic on, hiding where it came from.'],
  ['TOKEN', 'A digital key that proves you are already signed in.'],
  ['ADMIN', 'An account with full control over a system.'],
  ['LOGIN', 'Signing in to an account, the moment criminals most want to copy.'],
  ['AUDIT', 'A check of who did what on a system, and whether it was allowed.'],
  ['CRACK', 'To break a password or a protection.'],
  ['ALERT', 'A warning raised when security tools spot something odd.'],
  ['FRAUD', 'Deceiving someone to take their money or data.'],
  ['LEAKS', 'Data exposed by mistake or stolen and published.'],
  ['MACRO', 'A small script inside a document, often abused to run malware.'],
  ['PORTS', 'Numbered doors a computer uses for network traffic.'],
  ['SHELL', 'A command line. Getting one on your system is an attacker\'s goal.'],
  ['TRUST', 'What a scammer works hardest to win before asking for anything.'],
  ['VAULT', 'A secure store for passwords and secrets.'],
  ['WORMS', 'Malware that spreads from computer to computer by itself.'],
  ['CLOUD', 'Services and storage run on someone else\'s servers.'],
  ['EMAIL', 'Still the most common way scams arrive.'],
  ['SCAMS', 'Tricks designed to take your money or details.'],
  ['CODES', 'One-time codes prove it is you. Never share them.'],
  ['STEAL', 'What infostealer malware does with your saved passwords.'],
  ['BYTES', 'The small units every file and message is made of.'],
  ['CHAIN', 'The steps of an attack, from first contact to the damage done.'],
  ['DRIVE', 'A "drive-by" download infects you just by visiting a page.'],
  ['FLOOD', 'A denial of service attack floods a site until it falls over.'],
  ['GHOST', 'A ghost account is an old, forgotten login attackers love to use.'],
];

function cyberdleFor(texts: { headline: string; text: string }[]): PoolGame {
  const day = dayNumber();
  // prefer a word that is in the news right now, the same for everyone on the same day
  const inNews = WORDS.filter(([w]) => texts.some((t) => new RegExp(`\\b${w}`, 'i').test(`${t.headline} ${t.text}`)));
  const pool = inNews.length >= 4 ? inNews : WORDS;
  const [word, clue] = pool[day % pool.length];
  const story = texts.find((t) => new RegExp(`\\b${word}`, 'i').test(`${t.headline} ${t.text}`));
  return { id: `cyberdle-${dayKey()}`, story_id: '', style: 'cyberdle', headline: "Today's cyber word", data: { word, clue, news: story?.headline ?? '' } };
}

// ---------------------------------------------------------------------------------------------------
// Bigger or Smaller: people affected, read from the checked impact numbers or the story text
// ---------------------------------------------------------------------------------------------------
const PEOPLE = /\b(people|customers|users|patients|accounts|members|individuals|students|employees|staff|clients|subscribers|citizens|records|victims|residents|passengers|guests|policyholders|pupils|donors)\b/i;

/** "2.4m", "2.4 million", "1.2bn", "300,000", "40k" -> a number. Money is never a count of people. */
export function parseCount(value: string): number | null {
  const v = value.trim().toLowerCase().replace(/\+$/, '');
  if (/[£$€₹]/.test(v)) return null;
  const m = v.match(/^(?:over |more than |almost |nearly |about |around |up to )?(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)\s*(million|billion|thousand|mn|m|bn|b|k)?\b/);
  if (!m) return null;
  const n = parseFloat(m[1].replace(/,/g, ''));
  const mult = { million: 1e6, mn: 1e6, m: 1e6, billion: 1e9, bn: 1e9, b: 1e9, thousand: 1e3, k: 1e3 }[m[2] ?? ''] ?? 1;
  const out = Math.round(n * mult);
  return out >= 100 ? out : null;
}

export function formatCount(n: number) {
  if (n >= 1e9) return `${+(n / 1e9).toFixed(1)} billion`;
  if (n >= 1e6) return `${+(n / 1e6).toFixed(1)} million`;
  return n.toLocaleString('en-GB');
}

type Breach = { id: string; name: string; what: string; count: number; headline: string };

function breachFrom(s: NewsStory): Breach | null {
  const name = (s.incident?.victim ?? '').trim();
  const label = (x: string) => x.replace(/\s+/g, ' ').trim();
  for (const it of s.incident?.explainer?.impact ?? []) {
    const count = parseCount(it.value ?? '');
    if (count && PEOPLE.test(it.label ?? '')) {
      return { id: s.id, name: name && name.length <= 40 ? name : shortHeadline(s.headline), what: label(it.label), count, headline: s.headline };
    }
  }
  // no impact number: a count of people written in the story itself ("2.4 million customers")
  const m = (s.technical ?? '').match(/(?:^|[^£$€₹\d.,])(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)\s*(million|billion|thousand)?\s+((?:[a-z-]+\s){0,2}?)(people|customers|users|patients|accounts|members|individuals|students|employees|clients|subscribers|records|victims|pupils)\b/i);
  if (m) {
    const count = parseCount(`${m[1]} ${m[2] ?? ''}`);
    if (count) return { id: s.id, name: name && name.length <= 40 ? name : shortHeadline(s.headline), what: `${m[3] ?? ''}${m[4]}`.toLowerCase() + ' affected', count, headline: s.headline };
  }
  return null;
}
const shortHeadline = (h: string) => (h.length > 60 ? `${h.slice(0, 57).replace(/\s+\S*$/, '')}...` : h);

// ---------------------------------------------------------------------------------------------------
// Most Wanted: the reader's collection of hacker group cards (kept on the phone only)
// ---------------------------------------------------------------------------------------------------
const WANTED = 'wanted-v1';
type Wanted = Record<string, { name: string; date: string }>;
let wanted: Wanted = {};
const wantedListeners = new Set<() => void>();
AsyncStorage.getItem(WANTED)
  .then((v) => {
    if (v) wanted = JSON.parse(v);
    wantedListeners.forEach((l) => l());
  })
  .catch(() => {});

/** Collect a group's card: by naming it in Most Wanted, or by reading a story about it. */
export function collectGroup(id: string, name = '') {
  if (!id) return;
  const had = wanted[id];
  if (had && (had.name || !name)) return;
  wanted = { ...wanted, [id]: { name: name || had?.name || '', date: had?.date ?? dayKey() } };
  AsyncStorage.setItem(WANTED, JSON.stringify(wanted)).catch(() => {});
  wantedListeners.forEach((l) => l());
}
export function useWanted(): Wanted {
  return useSyncExternalStore(
    (l) => {
      wantedListeners.add(l);
      return () => wantedListeners.delete(l);
    },
    () => wanted,
  );
}

function redact(text: string, names: string[]) {
  let out = text;
  for (const n of names.filter((x) => x && x.length >= 3).sort((a, b) => b.length - a.length)) {
    out = out.replace(new RegExp(`\\b${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'gi'), '▇▇▇▇▇');
  }
  return out;
}
const firstSentences = (s: string, max: number) => {
  const parts = s.replace(/\s+/g, ' ').match(/[^.!?]+[.!?]*/g) ?? [s];
  let out = '';
  for (const raw of parts) {
    const p = raw.trim();
    if ((out + ' ' + p).trim().length > max) break;
    out = (out + ' ' + p).trim();
  }
  return out || s.slice(0, max);
};

// ---------------------------------------------------------------------------------------------------
// Fetch once per app session and build today's four games
// ---------------------------------------------------------------------------------------------------
type NewsStory = { id: string; headline: string; technical: string | null; incident: Incident | null; attack_chain: ChainStep[] | null; actor_group: string | null; created_at: string };
type Group = { id: string; name: string; aliases: string[] | null; summary?: string | null; methods?: string[] | null };
export type NewsGames = { games: PoolGame[]; groupNames: Record<string, string>; groupTotal: number };

let cache: { day: string; value: Promise<NewsGames> } | null = null;

/** Today's news games for these countries (the feed passes its region; the Play section uses the default). */
export function loadNewsGames(countries: string[] = regionCountries()): Promise<NewsGames> {
  const day = `${dayKey()}|${countries.join(',')}`;
  if (cache && cache.day === day) return cache.value;
  const value = build(countries).catch(() => ({ games: [cyberdleFor([])], groupNames: {}, groupTotal: 0 }));
  cache = { day, value };
  // a failed load (offline) is tried again next time the Play section opens
  value.then((v) => { if (v.games.length <= 1) cache = null; });
  return value;
}

async function build(countries: string[]): Promise<NewsGames> {
  const since = new Date(Date.now() - 45 * 24 * 3600 * 1000).toISOString();
  const { data, error } = await supabase
    .from('stories')
    .select('id,headline,technical,incident,attack_chain,actor_group,created_at,source')
    .gte('created_at', since)
    .in('country', countries)
    .order('created_at', { ascending: false })
    .limit(200);
  if (error || !Array.isArray(data)) throw new Error('no stories');
  const stories = (data as (NewsStory & { source: string })[]).filter((s) => s && s.id && s.headline && !(s.source ?? '').startsWith('CyberSid'));
  const games: PoolGame[] = [cyberdleFor(stories.slice(0, 80).map((s) => ({ headline: s.headline, text: s.technical ?? '' })))];

  // Chain Breaker: the newest story (not played already) whose chain has a plain title and a "how to stop it" for every step
  const chainStory = stories.find((s) => {
    if (gameSeen(`chain-${s.id}`)) return false;
    const steps = s.incident?.explainer?.steps ?? [];
    const chain = s.attack_chain ?? [];
    return chain.length >= 3 && chain.length <= 6 && steps.length === chain.length && steps.every((x) => x?.title && x?.stop);
  });
  if (chainStory) {
    const ex = chainStory.incident!.explainer!;
    games.push({
      id: `chain-${chainStory.id}`, story_id: chainStory.id, style: 'chain_breaker', headline: chainStory.headline, brief: newsBrief(null, chainStory.technical),
      data: { steps: ex.steps.map((x, i) => ({ title: x.title, stop: x.stop, stage: chainStory.attack_chain![i]?.stage ?? '' })), lesson: ex.lesson ?? '' },
    });
  }

  // Bigger or Smaller: at least four different breach sizes
  const seen = new Set<number>();
  const breaches: Breach[] = [];
  for (const s of stories) {
    const b = breachFrom(s);
    if (b && !seen.has(b.count)) {
      seen.add(b.count);
      breaches.push(b);
    }
  }
  if (breaches.length >= 4) {
    const items = shuffled(breaches, `bs-${dayKey()}`).slice(0, 6);
    games.push({ id: `bigger-${dayKey()}`, story_id: '', style: 'bigger_smaller', headline: `${breaches.length} breaches in the news`, data: { items } });
  }

  // Most Wanted: groups named in the news, with their MITRE profiles
  const { data: all } = await supabase.from('threat_groups').select('id,name,aliases').limit(500);
  const groupList = (Array.isArray(all) ? all : []) as Group[];
  const groupNames: Record<string, string> = Object.fromEntries(groupList.map((g) => [g.id, g.name]));
  const inNews: Record<string, NewsStory> = {};
  for (const s of stories) if (s.actor_group && !inNews[s.actor_group]) inNews[s.actor_group] = s;
  const ids = Object.keys(inNews).slice(0, 8);
  if (ids.length && groupList.length >= 3) {
    const { data: full } = await supabase.from('threat_groups').select('id,name,aliases,summary,methods').in('id', ids);
    const rounds = ((Array.isArray(full) ? full : []) as Group[])
      .filter((g) => g.summary && g.name)
      .map((g) => {
        const names = [g.name, ...(g.aliases ?? [])];
        const others = shuffled(groupList.filter((x) => x.id !== g.id && x.name), `mw-${g.id}-${dayKey()}`).slice(0, 2).map((x) => x.name);
        return {
          id: g.id, name: g.name, aliases: (g.aliases ?? []).filter((a) => a !== g.name).slice(0, 3),
          profile: redact(firstSentences(g.summary ?? '', 220), names),
          methods: (g.methods ?? []).slice(0, 3),
          news: redact(inNews[g.id].headline, names),
          options: shuffled([g.name, ...others], `mwo-${g.id}`),
        };
      })
      .slice(0, 3);
    if (rounds.length) games.push({ id: `wanted-${dayKey()}`, story_id: '', style: 'most_wanted', headline: `${ids.length} groups in the news`, data: { rounds } });
  }
  return { games, groupNames, groupTotal: groupList.length };
}
