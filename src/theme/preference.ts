import { create } from 'zustand';

import { kv } from '@/lib/storage';

export type ThemePreference = 'system' | 'light' | 'dark';

const KEY = 'hangoutz.theme';

type State = { preference: ThemePreference; set: (p: ThemePreference) => void };

/** The user's choice in Profile > Appearance. Saved on the device only. */
export const useThemePreference = create<State>((set) => ({
  // Light is how Hangoutz looks (founder, 2026-12-31, ADR-099). Profile changes it.
  preference: 'light',
  set: (preference) => {
    set({ preference });
    void kv.set(KEY, preference);
  },
}));

/** Read the saved choice once at startup (async storage on native, localStorage on web). */
export function loadThemePreference(): void {
  void kv.get(KEY).then((v) => {
    if (v === 'light' || v === 'dark' || v === 'system')
      useThemePreference.setState({ preference: v });
  });
}
