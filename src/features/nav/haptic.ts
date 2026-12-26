import * as Haptics from 'expo-haptics';

/** The lightest tick there is. Phones that cannot, or have it off, do nothing. */
export const tick = () => void Haptics.selectionAsync().catch(() => undefined);
export const bump = () =>
  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
