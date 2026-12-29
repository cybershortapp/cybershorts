// only the five weights we use, imported one by one so the other weights aren't bundled into the app
import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import { Inter_700Bold } from '@expo-google-fonts/inter/700Bold';
import { Inter_800ExtraBold } from '@expo-google-fonts/inter/800ExtraBold';
import { JetBrainsMono_400Regular } from '@expo-google-fonts/jetbrains-mono/400Regular';
import { JetBrainsMono_700Bold } from '@expo-google-fonts/jetbrains-mono/700Bold';
import { LibreBaskerville_400Regular } from '@expo-google-fonts/libre-baskerville/400Regular';
import { LibreBaskerville_400Regular_Italic } from '@expo-google-fonts/libre-baskerville/400Regular_Italic';
import { LibreBaskerville_700Bold } from '@expo-google-fonts/libre-baskerville/700Bold';
import { PlayfairDisplay_900Black } from '@expo-google-fonts/playfair-display/900Black';
import { UnifrakturMaguntia_400Regular } from '@expo-google-fonts/unifrakturmaguntia/400Regular';
import { CormorantGaramond_700Bold } from '@expo-google-fonts/cormorant-garamond/700Bold';
import { Bangers_400Regular } from '@expo-google-fonts/bangers/400Regular';
import { ComicNeue_700Bold } from '@expo-google-fonts/comic-neue/700Bold';
import { Rye_400Regular } from '@expo-google-fonts/rye/400Regular';
import { SpecialElite_400Regular } from '@expo-google-fonts/special-elite/400Regular';
import { PressStart2P_400Regular } from '@expo-google-fonts/press-start-2p/400Regular';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Image } from 'expo-image';
import { useFonts } from 'expo-font';
import * as ScreenOrientation from 'expo-screen-orientation';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  AppState,
  BackHandler,
  Dimensions,
  FlatList,
  Platform,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
  type ListViewToken,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import { ParticleIntro } from './src/components/ParticleIntro';
import { DeckCard } from './src/components/DeckCard';
import { ErrorBoundary } from './src/components/ErrorBoundary';
import { Header } from './src/components/Header';
import { Academy } from './src/components/Academy';
import { AccountPages } from './src/components/AccountPages';
import { AcademyHome } from './src/components/AcademyHome';
import { AcademyLogo } from './src/components/Brand';
import { FeedbackPage, type Topic } from './src/components/FeedbackPage';
import { Menu } from './src/components/Menu';
import { ProfileSetup } from './src/components/ProfileSetup';
import { SearchList } from './src/components/SearchList';
import { handleBack } from './src/lib/back';
import { Preferences } from './src/components/Preferences';
import { Welcome, welcomeDone } from './src/components/Welcome';
import { StoryCard } from './src/components/StoryCard';
import { alertsAvailable, enableAlerts, onAlertTapped, refreshAlerts } from './src/lib/notifications';
import { cleanStories } from './src/lib/clean';
import { type Deck, extrasAllReady, fetchDailyCards, fetchDeck, markCardRead, markDeckSeen, markPinnedSeen, pinnedSeen } from './src/lib/extras';
import { useCardLayout } from './src/lib/layout';
import { installCrashHandler } from './src/lib/crash';
import { cleanTerm, getPrefs, prefsLoaded, usePrefs } from './src/lib/prefs';
import { getRegion, regionCountries } from './src/lib/region';
import { useSaved } from './src/lib/saved';
import { configMissing, supabase } from './src/lib/supabase';
import { useAccountSync } from './src/lib/sync';
import { storyFields, tintMissing, type Filter, type Story } from './src/lib/types';
import { deepen, F, type Palette, storyTint, useCardStyle, useTheme } from './src/theme';

const FIRST_PAGE = 20; // small first page so opening and pull-to-refresh are quick
const PAGE_SIZE = 40; // then 40 at a time, loaded quietly as the reader nears the end
const LOAD_MORE_AT = 8; // start fetching the next page this many cards before the end
const MAX_CARDS = 600; // about 3 weeks of news in one sitting; keeps memory use low
const REFRESH_AFTER_MS = 30 * 60 * 1000; // back after 30+ minutes away: start again from the newest
const SEEN_KEY = 'seen-upto'; // newest story the reader has been shown, for the NEW tags

/** One page of the feed: a story or a trending deck. Games live only inside attack chains now (Dec 2026). */
type FeedItem =
  | { kind: 'story'; key: string; story: Story }
  | { kind: 'deck'; key: string; deck: Deck };

const EMPTY_TEXT: Partial<Record<Filter, string>> = {
  'Zero-day': "No zero-days right now. Stay tuned: we'll flag the next one the moment it's reported.",
  'For you': "Nothing about your products yet. Stay tuned: we'll show it here the moment it's reported.",
  Critical: 'No critical stories right now. Stay tuned.',
  Saved: 'Tap the bookmark on any story to save it here.',
};

/** "For you": stories tagged with the reader's products, or mentioning their own keywords. */
function forYouFilter() {
  const p = getPrefs();
  const conds: string[] = [];
  if (p.products.length) conds.push(`products.ov.{${p.products.map((x) => `"${x.replace(/"/g, '')}"`).join(',')}}`);
  for (const t of p.terms) {
    const v = cleanTerm(t);
    if (v) conds.push(`headline.ilike."*${v}*"`, `technical.ilike."*${v}*"`);
  }
  return conds.join(',');
}

function Main() {
  const C = useTheme();
  const cardStyle = useCardStyle();
  const styles = useMemo(() => makeStyles(C), [C]);
  const { savedIds, toggleSaved } = useSaved();
  const prefs = usePrefs();
  useAccountSync(); // saved stories, preferences and the profile picture follow a signed-in person
  // the app opens straight on the news; the Academy page and the course open on top of it
  const [view, setView] = useState<'feed' | 'prefs' | 'academy' | 'course'>('feed');
  const [courseStart, setCourseStart] = useState<'check' | undefined>(undefined);
  const academyBack = useRef<() => boolean>(() => false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [accountPage, setAccountPage] = useState<'account' | 'avatar' | null>(null);
  const [feedback, setFeedback] = useState<{ topic?: Topic } | null>(null);
  // a story opened from the search list, shown on its own over the list
  const [opened, setOpened] = useState<Story | null>(null);
  // first open: a short welcome (null while we check whether it was already seen)
  const [welcome, setWelcome] = useState<boolean | null>(null);
  useEffect(() => {
    welcomeDone().then((done) => setWelcome(!done));
  }, []);
  const [filter, setFilter] = useState<Filter>('All');
  const [ready, setReady] = useState(prefsLoaded());
  const [stories, setStories] = useState<Story[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pageHeight, setPageHeight] = useState(0);
  const [index, setIndex] = useState(0);
  // search: the box in the header; results show as normal cards
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const beforeSearch = useRef<Filter>('All');
  const lastLoaded = useRef(0);
  const listRef = useRef<FlatList<FeedItem>>(null);
  const [chainOpen, setChainOpen] = useState(false);
  useEffect(() => setChainOpen(false), [index]); // moved to another card (Latest, a tab): the feed scrolls again
  // the chain opened or closed: put the card exactly back in place (a half-moved feed would get stuck while it's locked)
  useEffect(() => {
    if (pageHeight > 0) listRef.current?.scrollToOffset({ offset: index * pageHeight, animated: true });
  }, [chainOpen]); // eslint-disable-line react-hooks/exhaustive-deps
  const latestRef = useRef<() => void>(() => {});
  const pendingJump = useRef<string | null>(null);
  const savedKey = filter === 'Saved' ? savedIds.join(',') : '';
  const prefsKey = filter === 'For you' ? [...prefs.products, ...prefs.terms].join('|') : '';
  const searchKey = filter === 'Search' ? searchTerm : '';
  const region = prefs.region || getRegion(); // changes when they pick another region in Preferences
  const seenBefore = useRef<string | null>(null); // stories newer than this get a NEW tag
  // each tab remembers its cards and position while the app stays open; cleared on a fresh start
  const tabMemory = useRef(new Map<Filter, { stories: Story[]; index: number }>());
  const shownFilter = useRef<Filter | null>(null);
  const indexRef = useRef(0);
  const storiesRef = useRef<Story[]>([]);
  const firstLoad = useRef(true);
  const loadingMore = useRef(false);
  const noMore = useRef(new Set<Filter>()); // tabs where every story is already loaded
  // the trending deck and today's tip and history cards
  const [daily, setDaily] = useState<{ tip: Story | null; history: Story | null }>({ tip: null, history: null });
  const pinnedNow = useRef(new Set<string>()); // tip/history pinned near the top in this visit
  const [deck, setDeck] = useState<Deck | null>(null);
  const [extrasLoaded, setExtrasLoaded] = useState(false);
  const placedDeck = useRef<string | null>(null);
  const feedRef = useRef<FeedItem[]>([]);

  // once saved preferences are read: start on "For you" if they follow products, otherwise "All"
  useEffect(() => {
    if (ready || !prefsLoaded()) return;
    if (prefs.products.length + prefs.terms.length > 0) setFilter('For you');
    setReady(true);
  }, [prefs, ready]);
  useEffect(() => {
    if (!ready && prefsLoaded()) {
      if (getPrefs().products.length + getPrefs().terms.length > 0) setFilter('For you');
      setReady(true);
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // one page of stories for the current tab, starting at card number `from`
  const pageQuery = useCallback(
    (from: number, size = PAGE_SIZE) => {
      // newest PUBLISHED first, so the order always matches the "x min ago" shown on each card
      let query = supabase
        .from('stories')
        .select(storyFields())
        .order('published_at', { ascending: false })
        .order('created_at', { ascending: false })
        .range(from, from + size - 1);
      // news for everyone plus the reader's own country (UK readers don't get Indian UPI scams, and the other way round)
      if (filter !== 'Saved') query = query.in('country', regionCountries(region));
      if (filter === 'Search') {
        if (searchTerm.length < 2) return null;
        query = query.or(`headline.ilike.*${searchTerm}*,technical.ilike.*${searchTerm}*,source.ilike.*${searchTerm}*`);
      } else if (filter === 'Saved') query = query.in('id', savedIds);
      else if (filter === 'Critical') query = query.eq('severity', 'Critical');
      else if (filter === 'Zero-day') query = query.eq('zero_day', true);
      else if (filter === 'For you') {
        const f = forYouFilter();
        if (!f) return null;
        query = query.or(f);
      } else if (filter !== 'All') query = query.eq('category', filter);
      return query;
    },
    [filter, savedKey, prefsKey, searchKey, region], // eslint-disable-line react-hooks/exhaustive-deps
  );

  const load = useCallback(async (opts?: { markSeen?: boolean }) => {
    if (configMissing) {
      setError('App settings are missing. Check the .env file in the app folder.');
      return;
    }
    if (filter === 'Saved' && savedIds.length === 0) {
      setError(null);
      setStories([]);
      return;
    }
    const query = pageQuery(0, FIRST_PAGE);
    if (!query) {
      setError(null);
      setStories([]);
      return;
    }
    const { data, error: err } = await query;
    if (tintMissing(err)) return load(opts); // database without the colour column yet: ask again without it
    if (err) {
      setError("Couldn't load stories. Check your connection and try again.");
      return;
    }
    let rows = cleanStories(data as unknown as Story[]);
    lastLoaded.current = Date.now();
    if (rows.length < FIRST_PAGE) noMore.current.add(filter);
    else noMore.current.delete(filter);
    if (opts?.markSeen) {
      // remember the newest story that exists now; anything newer than the previous visit gets a NEW tag
      const { data: newest } = await supabase.from('stories').select('created_at').order('created_at', { ascending: false }).limit(1);
      const top = (newest as { created_at: string }[] | null)?.[0]?.created_at;
      if (top) {
        seenBefore.current = await AsyncStorage.getItem(SEEN_KEY).catch(() => null);
        AsyncStorage.setItem(SEEN_KEY, top).catch(() => {});
      }
    }
    setError(null);
    setStories(rows);
  }, [filter, savedKey, prefsKey, searchKey, pageQuery]); // eslint-disable-line react-hooks/exhaustive-deps

  // search as you type, once the typing pauses
  useEffect(() => {
    const t = setTimeout(() => setSearchTerm(cleanTerm(query)), 400);
    return () => clearTimeout(t);
  }, [query]);

  // near the end of the loaded cards: quietly fetch the next page and add it to the bottom
  const loadMore = useCallback(async () => {
    const f = filter;
    if (loadingMore.current || noMore.current.has(f) || filter === 'Saved') return;
    const have = storiesRef.current.length;
    if (have === 0 || have >= MAX_CARDS) return;
    const query = pageQuery(have);
    if (!query) return;
    loadingMore.current = true;
    try {
      const { data, error: err } = await query;
      if (tintMissing(err)) noMore.current.delete(f); // asked for the colour column; the next scroll asks without it
      if (err || shownFilter.current !== f) return;
      const rows = cleanStories(data as unknown as Story[]);
      if (rows.length < PAGE_SIZE) noMore.current.add(f);
      if (rows.length) {
        setStories((cur) => {
          const ids = new Set(cur.map((x) => x.id));
          const extra = rows.filter((x) => !ids.has(x.id)); // skip any that moved pages while reading
          return extra.length ? [...cur, ...extra] : cur;
        });
      }
    } finally {
      loadingMore.current = false;
    }
  }, [filter, pageQuery]);

  // jump to a card without ever asking for one that doesn't exist (that throws and closes the app)
  const safeScrollTo = (i: number) => {
    const n = feedRef.current.length;
    if (!listRef.current || n === 0) return;
    try {
      listRef.current.scrollToIndex({ index: Math.max(0, Math.min(i, n - 1)), animated: false });
    } catch {}
  };

  const toTop = () => {
    setIndex(0);
    listRef.current?.scrollToOffset({ offset: 0, animated: false });
  };
  useEffect(() => {
    indexRef.current = index;
  }, [index]);
  useEffect(() => {
    storiesRef.current = stories;
  }, [stories]);

  // a remembered tab is out of date once its contents change (new bookmark, new products)
  useEffect(() => {
    tabMemory.current.delete('Saved');
  }, [savedIds]);
  useEffect(() => {
    tabMemory.current.delete('For you');
  }, [prefs.products, prefs.terms]);
  useEffect(() => {
    tabMemory.current.clear();
  }, [region]);

  // switching tabs: remember where the reader was on the tab they are leaving
  const changeFilter = useCallback(
    (f: Filter) => {
      if (f === shownFilter.current) {
        latestRef.current(); // tap the tab you're on: back to the newest cards
        return;
      }
      if (shownFilter.current && storiesRef.current.length) {
        tabMemory.current.set(shownFilter.current, { stories: storiesRef.current, index: indexRef.current });
      }
      setFilter(f);
    },
    [],
  );

  useEffect(() => {
    if (!ready) return;
    const tabChanged = shownFilter.current !== filter;
    shownFilter.current = filter;
    const saved = tabChanged ? tabMemory.current.get(filter) : undefined;
    if (saved) {
      // back to a tab visited earlier: same cards, same position, no reload
      setStories(saved.stories);
      setIndex(saved.index);
      setLoading(false);
      storiesRef.current = saved.stories;
      setTimeout(() => safeScrollTo(saved.index), 0);
      return;
    }
    setLoading(true);
    toTop();
    const markSeen = firstLoad.current;
    firstLoad.current = false;
    load({ markSeen }).finally(() => setLoading(false));
  }, [load, ready]); // eslint-disable-line react-hooks/exhaustive-deps

  // readers who skipped the welcome (or had the app before it): after a moment, Android asks once
  // "Allow CyberSid to send notifications?" (the welcome's last screen asks itself)
  useEffect(() => {
    if (!ready || welcome !== false || getPrefs().alertsAsked || !alertsAvailable || !getPrefs().alerts) return;
    const t = setTimeout(() => enableAlerts(), 2500);
    return () => clearTimeout(t);
  }, [ready, welcome]);

  // Android back button: settings or search close first, then back to the latest story, then the app closes
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (welcome) return false;
      if (menuOpen) {
        setMenuOpen(false);
        return true;
      }
      // an open attack chain (or a game or sheet on it) closes first
      if ((view === 'feed' || opened) && handleBack()) return true;
      if (opened) {
        setOpened(null);
        return true;
      }
      // the course steps back through itself, and returns to the Academy page when there is nowhere left to go back to
      if (view === 'course' && academyBack.current()) return true;
      if (view === 'course') {
        setView('academy');
        return true;
      }
      if (view === 'prefs' || view === 'academy') {
        setView('feed');
        return true;
      }
      if (searching) {
        setSearching(false);
        tabMemory.current.delete('Search');
        changeFilter(beforeSearch.current);
        return true;
      }
      if (index > 0) {
        latestRef.current();
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [welcome, view, searching, index, menuOpen, opened]); // eslint-disable-line react-hooks/exhaustive-deps


  // back in the app after being AWAY for 30+ minutes: fresh stories, starting from the newest.
  // It used to compare with when the stories were loaded, so after 5 minutes of reading, anything that
  // briefly pauses the app on an iPhone (Control Center, a notification, a system prompt, Face ID)
  // threw the reader back to the first card. Now only real time in the background counts.
  const awaySince = useRef<number | null>(null);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background') {
        if (awaySince.current === null) awaySince.current = Date.now();
        return;
      }
      if (state !== 'active') return;
      const away = awaySince.current;
      awaySince.current = null;
      if (away !== null && Date.now() - away > REFRESH_AFTER_MS) {
        tabMemory.current.clear();
        load({ markSeen: true }).then(toTop);
      }
    });
    return () => sub.remove();
  }, [load]);

  // phone alerts: refresh the push address quietly, and open the story when an alert is tapped
  useEffect(() => {
    refreshAlerts();
    return onAlertTapped(async (id) => {
      pendingJump.current = id;
      setView('feed');
      changeFilter('All');
      const { data } = await supabase.from('stories').select(storyFields()).eq('id', id).maybeSingle();
      const [story] = cleanStories(data ? [data as unknown as Story] : []);
      if (story) setStories((cur) => (cur.some((x) => x.id === id) ? cur : [story, ...cur]));
    });
  }, []);


  // what this phone has already played and seen
  useEffect(() => {
    extrasAllReady.then(() => setExtrasLoaded(true));
  }, []);
  // on each fresh load: the trending deck and today's tip and history for this region
  useEffect(() => {
    if (loading || (filter !== 'All' && filter !== 'For you')) return;
    const countries = regionCountries(region);
    fetchDeck(countries).then(setDeck);
    fetchDailyCards(countries, storyFields()).then((d) => {
      const [tip, history] = cleanStories([d.tip, d.history].filter(Boolean) as Story[]).reduce<(Story | null)[]>(
        (acc, s) => (s.source === 'CyberSid Tips' ? [s, acc[1]] : [acc[0], s]), [null, null]);
      setDaily({ tip, history });
    });
  }, [filter, loading, region]);

  // The feed, built from the stories:
  // - after 9am, today's cyber tip comes after the 2nd card and today's history card after the 4th,
  //   until they've been read once today (before 9am they aren't out yet)
  // - the trending deck after the 3rd story (All and For you), for as long as it's trending
  // - no games between the cards any more (Dec 2026): they live inside the attack chains
  const feed = useMemo<FeedItem[]>(() => {
    const out: FeedItem[] = [];
    const extrasOn = (filter === 'All' || filter === 'For you') && extrasLoaded;
    const afterNine = new Date().getHours() >= 9;
    const pin = (s: Story | null) => !!s && extrasOn && filter === 'All' && afterNine && (pinnedNow.current.has(s.id) || !pinnedSeen(s.id));
    const pinTip = pin(daily.tip) ? daily.tip : null;
    const pinHistory = pin(daily.history) ? daily.history : null;
    if (pinTip) pinnedNow.current.add(pinTip.id);
    if (pinHistory) pinnedNow.current.add(pinHistory.id);
    const skip = new Set([pinTip?.id, pinHistory?.id].filter(Boolean) as string[]);
    let n = 0; // stories so far
    for (const s of stories) {
      if (skip.has(s.id)) continue;
      out.push({ kind: 'story', key: s.id, story: s });
      n++;
      if (n === 2 && pinTip) out.push({ kind: 'story', key: pinTip.id, story: pinTip });
      if (n === 4 && pinHistory) out.push({ kind: 'story', key: pinHistory.id, story: pinHistory });
      if (n === 3 && extrasOn && deck) {
        placedDeck.current = deck.id;
        out.push({ kind: 'deck', key: `deck-${deck.id}`, deck });
      }
    }
    return out;
  }, [stories, deck, daily, filter, extrasLoaded]);
  useEffect(() => {
    feedRef.current = feed;
  }, [feed]);
  useEffect(() => setChainOpen(false), [filter]); // a new tab starts on a card, never on a chain
  // what's been on screen: the deck counts as seen, tips and history as read today
  useEffect(() => {
    const it = feed[index];
    if (!it) return;
    markCardRead();
    if (it.kind === 'deck') markDeckSeen(it.deck.id);
    if (it.kind === 'story' && (it.story.source === 'CyberSid Tips' || it.story.source === 'CyberSid History')) markPinnedSeen(it.story.id);
  }, [index, feed]);

  // back from Games or Preferences: make sure the same card is on screen (even if the list was rebuilt)
  useEffect(() => {
    if (view !== 'feed' || !resumeKey.current) return;
    const key = resumeKey.current;
    resumeKey.current = null;
    const i = feedRef.current.findIndex((it) => it.key === key);
    if (i >= 0 && i !== indexRef.current) {
      setIndex(i);
      setTimeout(() => safeScrollTo(i), 0);
    }
  }, [view]); // eslint-disable-line react-hooks/exhaustive-deps

  // jump to the story picked in the brief once the feed is on screen
  useEffect(() => {
    if (view !== 'feed' || !pendingJump.current || pageHeight === 0 || filter !== 'All') return;
    const i = feed.findIndex((it) => it.kind === 'story' && it.story.id === pendingJump.current);
    pendingJump.current = null;
    if (i > 0) setTimeout(() => safeScrollTo(i), 50);
  }, [view, feed, pageHeight, filter]);

  const onViewable = useRef(({ viewableItems }: { viewableItems: ListViewToken[] }) => {
    const i = viewableItems[0]?.index;
    if (i != null && i >= 0) setIndex(i);
  }).current;

  useEffect(() => {
    if (view === 'feed' && feed.length && index >= feed.length - LOAD_MORE_AT) loadMore();
  }, [index, feed.length, view, loadMore]);
  // Sitting on the last cards and the next page hasn't come (a dropped connection, a slow phone): keep asking
  // every few seconds instead of stopping there for good. It used to try once, so the feed could end at card 20.
  useEffect(() => {
    if (view !== 'feed' || filter === 'Search' || !feed.length || index < feed.length - 3 || noMore.current.has(filter)) return;
    const t = setInterval(() => {
      if (noMore.current.has(filter)) clearInterval(t);
      else loadMore();
    }, 3000);
    return () => clearInterval(t);
  }, [index, feed.length, view, filter, loadMore]);

  // download the next few pictures while the reader is still on this card, so they appear instantly
  useEffect(() => {
    const next = feed
      .slice(index + 1, index + 4)
      .flatMap((it) => (it.kind === 'story' ? [it.story.image_url] : it.kind === 'deck' ? it.deck.slides.map((s) => s.image) : []))
      .filter((u): u is string => !!u);
    if (next.length) Image.prefetch(next, 'memory-disk').catch(() => {});
  }, [index, feed]);

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    toTop();
    setRefreshing(false);
  };
  // "Latest" button and tapping the current tab: jump to the first card and check for new stories
  const goLatest = () => {
    toTop();
    onRefresh();
  };
  latestRef.current = goLatest;

  // stable list props, so only the cards that actually changed are redrawn
  const savedSet = useMemo(() => new Set(savedIds), [savedIds]);
  // NEW tags, and a "caught up" note on the first story they had already seen
  const marker = seenBefore.current;
  const firstOld = marker ? feed.findIndex((x) => x.kind === 'story' && x.story.created_at <= marker) : -1;
  // Vivid: the screen takes a deep shade of the colour of the story on screen
  const onScreen = feed[index];
  const screenColour = C.mode === 'vivid' && view === 'feed' && onScreen?.kind === 'story' ? deepen(storyTint(onScreen.story)) : C.mode === 'vivid' && onScreen ? '#0A0F1F' : C.bg;
  const goNext = (i: number) => {
    const n = feedRef.current.length;
    if (i + 1 < n) listRef.current?.scrollToIndex({ index: i + 1, animated: true });
  };
  const renderItem = useCallback(
    ({ item, index: i }: { item: FeedItem; index: number }) => {
      if (item.kind === 'deck') {
        return (
          <ErrorBoundary resetKey={item.key} fallback={() => <BrokenCard height={pageHeight} />}>
            <ExtraPage height={pageHeight}>
              {(w, h) => <DeckCard deck={item.deck} width={w} height={h} active={index === i} onDone={() => goNext(i)} />}
            </ExtraPage>
          </ErrorBoundary>
        );
      }
      return (
        <ErrorBoundary resetKey={item.key} fallback={() => <BrokenCard height={pageHeight} />}>
          <StoryCard
            story={item.story}
            height={pageHeight}
            active={index === i}
            saved={savedSet.has(item.story.id)}
            onToggleSave={toggleSaved}
            isNew={!!marker && item.story.created_at > marker}
            caughtUp={i === firstOld && i > 0}
            onNext={() => goNext(i)}
            onChainOpen={setChainOpen}
          />
        </ErrorBoundary>
      );
    },
    [pageHeight, index, savedSet, toggleSaved, marker, firstOld], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const extraData = `${index}|${savedIds.length}|${savedIds[0] ?? ''}|${marker}|${firstOld}`;

  const focusCards = cardStyle === 'focus';

  // Preferences and the Academy open on top of the news, which stays exactly where the reader left it
  const prefsAtOpen = useRef('');
  const prefsSig = [...prefs.products, '|', ...prefs.terms].join(',');
  // the card on screen when Preferences or the Academy opened: coming back always lands on it again
  const resumeKey = useRef<string | null>(null);
  const leaveFeed = (to: 'prefs' | 'academy') => {
    if (view === 'feed') resumeKey.current = feedRef.current[indexRef.current]?.key ?? null;
    setView(to);
  };
  const openPrefs = () => {
    prefsAtOpen.current = prefsSig;
    leaveFeed('prefs');
  };
  const closePrefs = () => {
    setView('feed');
    // only new products or keywords change the news: then show them in For you; otherwise stay put
    if (prefsSig !== prefsAtOpen.current && prefs.products.length + prefs.terms.length && filter !== 'For you') {
      resumeKey.current = null;
      changeFilter('For you');
    }
  };
  let overlay = null;
  if (view === 'prefs') {
    overlay = (
      <Preferences
        onShowWelcome={() => setWelcome(true)}
        onDone={closePrefs}
      />
    );
  }

  let content;
  if (filter === 'Search') {
    content = (
      <View style={{ flex: 1, width: '100%', maxWidth: 760, alignSelf: 'center' }}>
        <SearchList stories={stories} term={searchTerm} loading={loading} more={!noMore.current.has('Search') && stories.length > 0} onEnd={loadMore} onOpen={setOpened} />
      </View>
    );
  } else if (loading && stories.length === 0) {
    content = <ActivityIndicator style={styles.center} color={C.brand} />;
  } else if (error) {
    content = (
      <View style={styles.center}>
        <Text style={styles.message}>{error}</Text>
        <Pressable onPress={onRefresh} style={styles.retry}>
          <Text style={{ color: C.text, fontFamily: F.label }}>Try again</Text>
        </Pressable>
      </View>
    );
  } else if (stories.length === 0) {
    const noPrefs = filter === 'For you' && prefs.products.length + prefs.terms.length === 0;
    content = (
      <View style={styles.center}>
        <Text style={styles.message}>
          {noPrefs
            ? 'Tell us which products you use (Defender, Mimecast, Fortinet...) and their news will show up here.'
            : EMPTY_TEXT[filter] ?? `No ${filter === 'All' ? '' : filter + ' '}stories right now. Stay tuned.`}
        </Text>
        {noPrefs && (
          <Pressable onPress={openPrefs} style={[styles.retry, { backgroundColor: C.brand, borderColor: C.brand }]}>
            <Text style={{ color: C.onBrand, fontFamily: F.label }}>Choose my products</Text>
          </Pressable>
        )}
      </View>
    );
  } else if (pageHeight > 0) {
    content = (
      <FlatList
        ref={listRef}
        // exactly as tall as one card: a list a fraction of a pixel taller than its cards pages by its own
        // height, so after a few dozen swipes the cards drifted and the next picture showed at the bottom
        style={{ flexGrow: 0, height: pageHeight }}
        data={feed}
        keyExtractor={(it) => it.key}
        renderItem={renderItem}
        extraData={extraData}
        pagingEnabled
        // while a story's attack chain is open, up and down swipes stay on it; swipe it away to the left
        scrollEnabled={!chainOpen}
        showsVerticalScrollIndicator={false}
        decelerationRate="fast"
        // iPhones keep a couple more cards ready (pictures already loaded when they arrive); removing off-screen
        // cards is Android only, because on iPhones it can leave cards and pictures blank
        windowSize={Platform.OS === 'ios' ? 5 : 3}
        initialNumToRender={2}
        maxToRenderPerBatch={2}
        removeClippedSubviews={Platform.OS === 'android'}
        onEndReached={() => loadMore()}
        onEndReachedThreshold={3}
        onViewableItemsChanged={onViewable}
        viewabilityConfig={{ itemVisiblePercentThreshold: 60 }}
        getItemLayout={(_, i) => ({ length: pageHeight, offset: pageHeight * i, index: i })}
        onScrollToIndexFailed={() => {}}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={C.brand} colors={[C.glass ? '#000000' : C.brand]} progressBackgroundColor={C.glass ? '#FFFFFF' : C.surface} />}
      />
    );
  }

  if (welcome) return <Welcome onDone={() => setWelcome(false)} />;

  const leaveSearch = () => {
    if (!searching) return;
    setSearching(false);
    setOpened(null);
    tabMemory.current.delete('Search');
    changeFilter(beforeSearch.current);
  };
  const header = (
    <Header
      view={view === 'prefs' ? 'prefs' : 'feed'}
      onMenu={() => setMenuOpen(true)}
      hasPrefs={prefs.products.length + prefs.terms.length > 0}
      filter={filter}
      onFilterChange={changeFilter}
      onLeaveSaved={() => changeFilter(prefs.products.length + prefs.terms.length ? 'For you' : 'All')}
      progress={focusCards && feed.length > 1 && stories.length > 0 ? (index + 1) / feed.length : undefined}
      searching={searching}
      query={query}
      onQueryChange={setQuery}
      onSearchOpen={() => {
        setView('feed');
        if (filter !== 'Search') beforeSearch.current = filter;
        setQuery('');
        setSearchTerm('');
        tabMemory.current.delete('Search');
        setSearching(true);
        changeFilter('Search');
      }}
      onSearchClose={leaveSearch}
    />
  );

  const menu = (
    <Menu
      open={menuOpen}
      onClose={() => setMenuOpen(false)}
      onAcademy={() => {
        leaveSearch();
        leaveFeed('academy');
      }}
      onSaved={() => {
        leaveSearch();
        setView('feed');
        changeFilter('Saved');
      }}
      onPrefs={() => {
        leaveSearch();
        if (view !== 'prefs') openPrefs();
      }}
      onAccount={() => setAccountPage('account')}
      onAvatar={() => setAccountPage('avatar')}
      onFeedback={() => setFeedback({})}
    />
  );
  const accountPages = (
    <>
      <AccountPages
        page={accountPage}
        onClose={() => setAccountPage(null)}
        onPage={setAccountPage}
        onFeedback={(topic) => {
          setAccountPage(null);
          setFeedback({ topic });
        }}
      />
      <FeedbackPage open={!!feedback} topic={feedback?.topic} onClose={() => setFeedback(null)} />
    </>
  );

  // the Academy page and the course take the whole screen (they have their own top bars)
  if (view === 'academy' || view === 'course') {
    return (
      <SafeAreaView style={[styles.root, { backgroundColor: view === 'course' ? '#FFFFFF' : C.bg }]} edges={['top', 'bottom']}>
        {view === 'academy' ? (
          <AcademyHome
            onBack={() => setView('feed')}
            onOpen={() => {
              setCourseStart(undefined);
              setView('course');
            }}
            onCheck={() => {
              setCourseStart('check');
              setView('course');
            }}
          />
        ) : (
          // the PSF course is bundled with the app, so it opens offline too. iPhones have no back button,
          // so a slim bar above the course always leads back to the Academy page
          <View style={{ flex: 1 }}>
            <Pressable onPress={() => setView('academy')} style={styles.courseBar} hitSlop={6} accessibilityRole="button" accessibilityLabel="Back to CyberSid Academy">
              <MaterialCommunityIcons name="chevron-left" size={24} color="#0A0F1F" />
              <AcademyLogo size={22} />
              <Text style={styles.courseBarText}>CyberSid Academy</Text>
            </Pressable>
            <Academy key={courseStart ?? 'course'} backRef={academyBack} start={courseStart} onClose={() => setView('academy')} />
          </View>
        )}
        <ProfileSetup />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: C.mode === 'aurora' ? '#0A0F2C' : C.bg }]} edges={['top', 'bottom']}>
      {C.mode === 'aurora' && (
        <Image source={require('./assets/aurora.jpg')} style={StyleSheet.absoluteFill} contentFit="cover" />
      )}
      {C.mode === 'vivid' && <ScreenColour colour={screenColour} />}
      {header}
      {/* the header is shorter on Preferences: only the news view sets the card height,
          so the news underneath keeps its size and its place */}
      <View style={styles.feed} onLayout={(e) => view === 'feed' && setPageHeight(Math.floor(e.nativeEvent.layout.height))}>
        <View style={{ flex: 1, opacity: overlay ? 0 : 1 }} pointerEvents={overlay ? 'none' : 'auto'} importantForAccessibility={overlay ? 'no-hide-descendants' : 'auto'} accessibilityElementsHidden={!!overlay}>
          {content}
          {/* not on the trending deck: it has its own controls up there */}
          {view === 'feed' && filter !== 'Search' && index >= 2 && !chainOpen && stories.length > 0 && !loading && feed[index]?.kind === 'story' && (
            <Pressable onPress={goLatest} style={styles.latest} hitSlop={8} accessibilityRole="button" accessibilityLabel="Back to the latest stories">
              <MaterialCommunityIcons name="arrow-up" size={15} color={C.glass || C.dark ? '#FFFFFF' : '#14161F'} />
              <Text style={[styles.latestText, { color: C.glass || C.dark ? '#FFFFFF' : '#14161F' }]}>Latest</Text>
            </Pressable>
          )}
        </View>
        {overlay && <View style={StyleSheet.absoluteFill}>{overlay}</View>}
        {opened && pageHeight > 0 && (
          // a story picked from the search list: its full card, with a way back to the list
          <View style={[StyleSheet.absoluteFill, { backgroundColor: C.bg }]}>
            <ErrorBoundary resetKey={opened.id} fallback={() => <BrokenCard height={pageHeight} />}>
              <StoryCard
                story={opened}
                height={pageHeight}
                active
                saved={savedSet.has(opened.id)}
                onToggleSave={toggleSaved}
                isNew={false}
                caughtUp={false}
                onNext={() => setOpened(null)}
                onChainOpen={() => {}}
              />
            </ErrorBoundary>
            <Pressable onPress={() => setOpened(null)} style={styles.latest} hitSlop={8} accessibilityRole="button" accessibilityLabel="Back to the search results">
              <MaterialCommunityIcons name="arrow-left" size={15} color={C.glass || C.dark ? '#FFFFFF' : '#14161F'} />
              <Text style={[styles.latestText, { color: C.glass || C.dark ? '#FFFFFF' : '#14161F' }]}>Results</Text>
            </Pressable>
          </View>
        )}
      </View>
      {menu}
      {accountPages}
      <ProfileSetup />
    </SafeAreaView>
  );
}

/** Vivid: the screen behind the cards fades smoothly to the colour of the story on screen. */
function ScreenColour({ colour }: { colour: string }) {
  const [shown, setShown] = useState({ from: colour, to: colour });
  const fade = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (colour === shown.to) return;
    setShown((cur) => ({ from: cur.to, to: colour }));
    fade.setValue(0);
    Animated.timing(fade, { toValue: 1, duration: 320, useNativeDriver: true }).start();
  }, [colour]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <View style={[StyleSheet.absoluteFill, { backgroundColor: shown.from }]} />
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: shown.to, opacity: fade }]} />
    </View>
  );
}

/** A full page in the feed for a deck or a game, the same size as a story card. */
function ExtraPage({ height, children }: { height: number; children: (width: number, height: number) => React.ReactNode }) {
  const L = useCardLayout(height);
  return <View style={{ height, alignItems: 'center', paddingVertical: 8 }}>{children(L.cardWidth, height - 16)}</View>;
}

/** Shown in place of one story that couldn't be drawn, so the rest of the feed keeps working. */
function BrokenCard({ height }: { height: number }) {
  const C = useTheme();
  return (
    <View style={{ height, alignItems: 'center', justifyContent: 'center', padding: 32 }}>
      <Text style={{ color: C.muted, textAlign: 'center', fontSize: 15, lineHeight: 22 }}>
        This story couldn't be shown. Swipe on for the next one.
      </Text>
    </View>
  );
}

/** Last safety net: never a blank white screen. */
function AppCrashed({ onReload, message }: { onReload: () => void; message?: string }) {
  const C = useTheme();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center', padding: 32 }}>
      <Text style={{ color: C.text, fontFamily: F.head, fontSize: 18, textAlign: 'center' }}>Something went wrong</Text>
      <Text style={{ color: C.muted, textAlign: 'center', marginTop: 8, fontSize: 14.5, lineHeight: 21 }}>
        Sorry about that. Tap below to reload the news.
      </Text>
      {!!message && (
        <Text style={{ color: C.muted, textAlign: 'center', marginTop: 14, fontSize: 11.5, lineHeight: 16, opacity: 0.8 }} selectable>
          {message}
        </Text>
      )}
      <Pressable onPress={onReload} style={{ marginTop: 18, backgroundColor: C.brand, borderRadius: 12, paddingHorizontal: 22, paddingVertical: 11 }}>
        <Text style={{ color: C.onBrand, fontFamily: F.label }}>Reload</Text>
      </Pressable>
    </SafeAreaView>
  );
}

// keep the splash screen up until the logo fonts are ready, so text is never measured with the wrong font
SplashScreen.preventAutoHideAsync().catch(() => {});

// Phones stay upright (the cards are made for it). Tablets and foldables can turn, which Google asks for
// on large screens, so the lock is only applied when the shorter side is under 600dp.
{
  const { width, height } = Dimensions.get('screen');
  if (Math.min(width, height) < 600) {
    ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP).catch(() => {});
  }
}

export default function App() {
  const [fontsLoaded, fontError] = useFonts({
    Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold, Inter_800ExtraBold,
    // card styles: Newspaper (Baskerville, Playfair, the masthead) and Terminal (JetBrains Mono)
    LibreBaskerville_400Regular, LibreBaskerville_400Regular_Italic, LibreBaskerville_700Bold, PlayfairDisplay_900Black,
    UnifrakturMaguntia_400Regular, JetBrainsMono_400Regular, JetBrainsMono_700Bold,
    CormorantGaramond_700Bold, // Ronin
    Rye_400Regular, SpecialElite_400Regular, Bangers_400Regular, ComicNeue_700Bold, // trending deck looks
    PressStart2P_400Regular, // the 8-bit deck look
  });
  const [timedOut, setTimedOut] = useState(false);
  const C = useTheme();
  useEffect(() => {
    const t = setTimeout(() => setTimedOut(true), 3000); // never wait more than 3 seconds
    return () => clearTimeout(t);
  }, []);
  const ready = fontsLoaded || !!fontError || timedOut;
  const [fatal, setFatal] = useState<string | null>(null);
  const [run, setRun] = useState(0); // bumping this rebuilds every screen from scratch
  const [intro, setIntro] = useState(true); // the ash opening, once per start; the news loads underneath
  useEffect(() => installCrashHandler(setFatal), []);
  const reload = () => {
    setFatal(null);
    setRun((r) => r + 1);
  };
  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => {});
  }, [ready]);
  if (!ready) return null;
  return (
    <SafeAreaProvider style={{ backgroundColor: C.bg }}>
      <StatusBar style={C.dark ? 'light' : 'dark'} />
      {fatal ? (
        <AppCrashed onReload={reload} message={fatal} />
      ) : (
        <ErrorBoundary key={run} fallback={() => <AppCrashed onReload={reload} />}>
          <Main />
        </ErrorBoundary>
      )}
      {intro && <ParticleIntro onDone={() => setIntro(false)} />}
    </SafeAreaProvider>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
  feed: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  message: { fontSize: 15, textAlign: 'center', lineHeight: 22, color: C.muted, fontFamily: F.body },
  retry: { marginTop: 16, paddingHorizontal: 18, paddingVertical: 10, borderRadius: 10, borderWidth: 1, borderColor: C.border, backgroundColor: C.surface },
  // see-through "frosted glass", so the picture underneath still shows
  latest: {
    position: 'absolute', top: 10, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 4,
    paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999,
    backgroundColor: C.glass || C.dark ? 'rgba(20,22,31,0.38)' : 'rgba(255,255,255,0.55)',
    borderWidth: 1, borderColor: C.glass || C.dark ? 'rgba(255,255,255,0.28)' : 'rgba(255,255,255,0.75)',
  },
  latestText: { fontFamily: F.label, fontSize: 13 },
  courseBar: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 46, paddingHorizontal: 8, backgroundColor: '#FFFFFF', borderBottomWidth: 1, borderBottomColor: '#E3E8F2' },
  courseBarText: { fontFamily: F.head, fontSize: 15, color: '#0A0F1F' },
});
