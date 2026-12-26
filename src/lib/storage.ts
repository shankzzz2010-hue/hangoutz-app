import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

/**
 * Tiny async key-value store: localStorage on web (a no-op during server rendering, where
 * there is no window), AsyncStorage on iOS and Android.
 */
const hasWindow = typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';

export const kv = {
  async get(key: string): Promise<string | null> {
    if (Platform.OS === 'web') return hasWindow ? window.localStorage.getItem(key) : null;
    return AsyncStorage.getItem(key);
  },
  async set(key: string, value: string): Promise<void> {
    if (Platform.OS === 'web') {
      if (hasWindow) window.localStorage.setItem(key, value);
      return;
    }
    await AsyncStorage.setItem(key, value);
  },
  async remove(key: string): Promise<void> {
    if (Platform.OS === 'web') {
      if (hasWindow) window.localStorage.removeItem(key);
      return;
    }
    await AsyncStorage.removeItem(key);
  },
};

/** Storage adapter in the shape supabase-js expects for its session. */
export const supabaseAuthStorage = {
  getItem: (key: string) => kv.get(key),
  setItem: (key: string, value: string) => kv.set(key, value),
  removeItem: (key: string) => kv.remove(key),
};
