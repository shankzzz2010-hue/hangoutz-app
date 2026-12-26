import { Platform, type ViewStyle } from 'react-native';

/** Whatever is behind shows through softly. Where it cannot blur, it is nearly solid instead. */
export function glassStyle(dark: boolean): ViewStyle {
  return Platform.OS === 'web'
    ? ({
        backgroundColor: dark ? 'rgba(30,28,26,0.86)' : 'rgba(255,255,255,0.88)',
        backdropFilter: 'blur(18px) saturate(1.6)',
        WebkitBackdropFilter: 'blur(18px) saturate(1.6)',
      } as ViewStyle)
    : { backgroundColor: dark ? 'rgba(30,28,26,0.97)' : 'rgba(255,255,255,0.97)' };
}
