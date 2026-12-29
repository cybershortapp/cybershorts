import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useSyncExternalStore } from 'react';

const KEY = 'saved-story-ids';

/**
 * Saved stories: kept on the phone, and in the account when signed in (see sync.ts),
 * so they come back after signing out and in again, or on a new phone.
 */
let ids: string[] = [];
const listeners = new Set<() => void>();
const changed = new Set<(ids: string[]) => void>(); // told when the reader saves or unsaves

AsyncStorage.getItem(KEY)
  .then((raw) => {
    if (raw) ids = JSON.parse(raw);
  })
  .catch(() => {})
  .finally(() => listeners.forEach((l) => l()));

export const getSaved = () => ids;

/** Replace the list (used when the account's list is merged in). */
export function setSaved(next: string[]) {
  ids = next;
  AsyncStorage.setItem(KEY, JSON.stringify(ids)).catch(() => {});
  listeners.forEach((l) => l());
}

export function onSavedChange(fn: (ids: string[]) => void) {
  changed.add(fn);
  return () => changed.delete(fn);
}

export function useSaved() {
  const savedIds = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => ids,
  );
  const toggle = useCallback((id: string) => {
    setSaved(ids.includes(id) ? ids.filter((x) => x !== id) : [id, ...ids]);
    changed.forEach((fn) => fn(ids));
  }, []);
  return { savedIds, isSaved: (id: string) => savedIds.includes(id), toggleSaved: toggle };
}
