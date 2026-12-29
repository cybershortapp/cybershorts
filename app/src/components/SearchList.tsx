import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { memo } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import { timeAgo } from '../lib/time';
import type { Story } from '../lib/types';
import { F, severityOf, storyTint, useTheme } from '../theme';

type Props = { stories: Story[]; term: string; loading: boolean; more: boolean; onEnd: () => void; onOpen: (s: Story) => void };

/** Search results as a list of headlines: picture, headline, severity and time. Tap one to open its card. */
export function SearchList({ stories, term, loading, more, onEnd, onOpen }: Props) {
  const C = useTheme();
  const line = C.dark ? 'rgba(255,255,255,0.08)' : '#E3E8F2';
  if (term.length < 2) {
    return (
      <View style={styles.center}>
        <Text style={[styles.note, { color: C.muted }]}>Search every story: try a product, a company or a CVE number.</Text>
      </View>
    );
  }
  if (loading && !stories.length) return <ActivityIndicator style={{ flex: 1 }} color={C.brand} />;
  if (!stories.length) {
    return (
      <View style={styles.center}>
        <Text style={[styles.note, { color: C.muted }]}>No stories match "{term}".</Text>
      </View>
    );
  }
  return (
    <FlatList
      data={stories}
      keyExtractor={(s) => s.id}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      onEndReached={onEnd}
      onEndReachedThreshold={0.5}
      ListHeaderComponent={
        <Text style={[styles.count, { color: C.muted }]}>
          {stories.length}
          {more ? '+' : ''} {stories.length === 1 && !more ? 'story matches' : 'stories match'} "{term}"
        </Text>
      }
      ListFooterComponent={more ? <ActivityIndicator style={{ margin: 16 }} color={C.brand} /> : undefined}
      renderItem={({ item }) => <Row story={item} line={line} onOpen={onOpen} />}
    />
  );
}

const Row = memo(function Row({ story, line, onOpen }: { story: Story; line: string; onOpen: (s: Story) => void }) {
  const C = useTheme();
  const history = story.category === 'History';
  const sev = severityOf(story.severity, C);
  return (
    <Pressable onPress={() => onOpen(story)} style={({ pressed }) => [styles.row, { borderBottomColor: line, backgroundColor: pressed ? (C.dark ? '#1A2233' : '#F0F3FA') : C.dark ? C.bg : '#FFFFFF' }]} accessibilityRole="button" accessibilityLabel={story.headline}>
      <View style={[styles.thumb, { backgroundColor: storyTint(story) }]}>
        {story.image_url ? (
          <Image source={{ uri: story.image_url }} style={StyleSheet.absoluteFill} contentFit="cover" recyclingKey={story.id} cachePolicy="memory-disk" />
        ) : (
          <Image source={require('../../assets/logo-mark.png')} style={{ width: 26, height: 26, opacity: 0.5 }} contentFit="contain" />
        )}
      </View>
      <View style={{ flex: 1, gap: 5 }}>
        <Text style={[styles.headline, { color: C.text }]} numberOfLines={2}>{story.headline}</Text>
        <View style={styles.meta}>
          {history ? (
            <Text style={[styles.pill, { backgroundColor: '#EEE8FF', color: '#5B32C8' }]}>Cyber History</Text>
          ) : story.severity ? (
            <Text style={[styles.pill, { backgroundColor: sev.bg, color: sev.fg }]}>{story.severity}</Text>
          ) : null}
          <Text style={[styles.when, { color: C.muted }]} numberOfLines={1}>{timeAgo(story.published_at)}</Text>
        </View>
      </View>
      <MaterialCommunityIcons name="chevron-right" size={18} color={C.muted} />
    </Pressable>
  );
});

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  note: { fontFamily: F.body, fontSize: 15, lineHeight: 22, textAlign: 'center' },
  count: { fontFamily: F.body, fontSize: 13, paddingHorizontal: 4, paddingTop: 4, paddingBottom: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingHorizontal: 12, borderBottomWidth: 1, minHeight: 76 },
  thumb: { width: 56, height: 56, borderRadius: 10, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  headline: { fontFamily: F.label, fontSize: 14.5, lineHeight: 19 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  pill: { fontFamily: F.head, fontSize: 11, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6, overflow: 'hidden' },
  when: { fontFamily: F.body, fontSize: 12, flexShrink: 1 },
});
