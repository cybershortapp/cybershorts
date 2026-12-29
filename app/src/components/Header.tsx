import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useMemo } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';

import { FILTERS, type Filter } from '../lib/types';
import { F, type Palette, tabColour, useTheme } from '../theme';

type IconName = keyof typeof MaterialCommunityIcons.glyphMap;

type Props = {
  view: 'feed' | 'prefs' | 'academy';
  onMenu: () => void;
  hasPrefs: boolean;
  filter: Filter;
  onFilterChange: (f: Filter) => void;
  onLeaveSaved: () => void;
  progress?: number; // 0..1, how far through the loaded stories (Focus cards show it as a thin line)
  searching: boolean;
  query: string;
  onSearchOpen: () => void;
  onSearchClose: () => void;
  onQueryChange: (q: string) => void;
};

const TAB_ICON: Partial<Record<Filter, IconName>> = {
  'For you': 'star-four-points',
  Critical: 'alert-octagon',
  'Zero-day': 'lightning-bolt',
  Saved: 'bookmark',
};

/** The top bar: the menu on the left; search and the CyberSid logo on the right (Dec 2026 redesign). */
export function Header({ view, onMenu, hasPrefs, filter, onFilterChange, onLeaveSaved, progress, searching, query, onSearchOpen, onSearchClose, onQueryChange }: Props) {
  const C = useTheme();
  const styles = useMemo(() => makeStyles(C), [C]);
  const { width } = useWindowDimensions();
  const isTablet = width >= 600;
  const contentWidth = Math.min(width - (isTablet ? 48 : 24), 760);
  const k = isTablet ? 1.3 : 1;

  return (
    <View style={{ width: contentWidth, alignSelf: 'center' }}>
      {searching ? (
        <View style={styles.topRow}>
          <Pressable onPress={onSearchClose} hitSlop={8} style={styles.plainBtn} accessibilityRole="button" accessibilityLabel="Close search">
            <MaterialCommunityIcons name="chevron-left" size={26 * k} color={C.text} />
          </Pressable>
          <View style={styles.searchRow}>
            <MaterialCommunityIcons name="magnify" size={18 * k} color={C.muted} />
            <TextInput
              value={query}
              onChangeText={onQueryChange}
              placeholder="Search stories, products, CVEs..."
              placeholderTextColor={C.muted}
              autoFocus
              autoCorrect={false}
              autoCapitalize="none"
              returnKeyType="search"
              style={[styles.searchInput, { fontSize: 15 * k, color: C.text }]}
              accessibilityLabel="Search stories"
            />
            {!!query && (
              <Pressable onPress={() => onQueryChange('')} hitSlop={10} accessibilityRole="button" accessibilityLabel="Clear search">
                <MaterialCommunityIcons name="close-circle" size={17 * k} color={C.muted} />
              </Pressable>
            )}
          </View>
        </View>
      ) : (
        <View style={styles.topRow}>
          <Pressable onPress={onMenu} hitSlop={8} style={styles.plainBtn} accessibilityRole="button" accessibilityLabel="Open menu">
            <MaterialCommunityIcons name="menu" size={26 * k} color={C.text} />
          </Pressable>
          <View style={[styles.row, { flexShrink: 0 }]}>
            {view === 'feed' && (
              <Pressable onPress={onSearchOpen} hitSlop={8} style={styles.plainBtn} accessibilityRole="button" accessibilityLabel="Search stories">
                <MaterialCommunityIcons name="magnify" size={24 * k} color={C.text} />
              </Pressable>
            )}
            {/* logo first, then the name; the name never shrinks, so "CyberSid" is always shown in full */}
            <Image source={require('../../assets/logo-mark.png')} style={{ width: 30 * k, height: 30 * k }} resizeMode="contain" accessibilityIgnoresInvertColors />
            <Text style={[styles.brand, { fontSize: 21 * k }]} numberOfLines={1}>
              Cyber<Text style={{ color: C.dark ? '#3FB6FF' : '#149BFF' }}>S</Text>
              <Text style={{ color: C.dark ? '#6F95FF' : '#3A6FFF' }}>i</Text>
              <Text style={{ color: C.dark ? '#9C86FF' : '#6A4DF8' }}>d</Text>
            </Text>
          </View>
        </View>
      )}

      {view === 'feed' && !searching && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          {filter === 'Saved' && (
            <Pressable onPress={onLeaveSaved} style={[styles.chip, { backgroundColor: C.brand, borderColor: C.brand }]} accessibilityRole="button" accessibilityLabel="Leave saved stories">
              <MaterialCommunityIcons name="bookmark" size={13 * k} color={C.onBrand} />
              <Text style={{ fontSize: 13 * k, color: C.onBrand, fontFamily: F.label }}>Saved</Text>
              <MaterialCommunityIcons name="close" size={13 * k} color={C.onBrand} />
            </Pressable>
          )}
          {FILTERS.map((f) => {
            const on = f === filter;
            const tint = tabColour(f, C);
            const icon = TAB_ICON[f];
            // selected tab: white text on the deep light-mode colours, dark text on the softer dark-mode colours
            const onText = C.glass ? '#000000' : C.dark ? '#0A0E17' : '#FFFFFF';
            const onBg = C.glass ? '#FFFFFF' : tint;
            return (
              <Pressable
                key={f}
                onPress={() => onFilterChange(f)}
                style={[styles.chip, on ? { backgroundColor: onBg, borderColor: onBg } : { borderColor: C.chipBorder, backgroundColor: C.surface }]}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
              >
                {icon ? (
                  <MaterialCommunityIcons name={f === 'For you' && !hasPrefs ? 'star-four-points-outline' : icon} size={13 * k} color={on ? onText : C.glass ? '#FFFFFF' : tint} />
                ) : (
                  <View style={[styles.dot, { backgroundColor: on ? onText : C.glass ? 'rgba(255,255,255,0.85)' : tint }]} />
                )}
                <Text style={{ fontSize: 13 * k, color: on ? onText : C.text, fontFamily: on ? F.label : F.medium }}>{f}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      )}
      {view === 'feed' && !searching && progress != null && (
        // a visible finish line keeps people going (and shows how far they've read)
        <View style={[styles.progress, { backgroundColor: C.dark || C.glass ? 'rgba(255,255,255,0.14)' : '#E6E3DC' }]}>
          <View style={{ width: `${Math.round(Math.min(1, Math.max(0.02, progress)) * 100)}%`, height: '100%', borderRadius: 2, backgroundColor: C.glass ? '#FFFFFF' : C.text }} />
        </View>
      )}
    </View>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingTop: 6, paddingBottom: 8, marginLeft: -8 },
    row: { flexDirection: 'row', alignItems: 'center', gap: 7 },
    brand: { fontFamily: F.brand, color: C.text, paddingRight: 2, letterSpacing: -0.5 },
    chips: { paddingBottom: 10, gap: 8 },
    chip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 13, paddingVertical: 6, borderRadius: 999, borderWidth: 1 },
    dot: { width: 7, height: 7, borderRadius: 4 },
    plainBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
    searchRow: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, borderColor: C.chipBorder, backgroundColor: C.surface },
    searchInput: { flex: 1, paddingVertical: 8, fontFamily: F.medium },
    progress: { height: 3, borderRadius: 2, overflow: 'hidden', marginTop: -2, marginBottom: 6 },
  });
