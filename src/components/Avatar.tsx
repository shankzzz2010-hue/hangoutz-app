import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';

import { palette, radius } from '@/theme';

import { DEFAULT_AVATARS } from './defaultAvatars';
import { Face } from './Face';
import { isFace } from './face';
import { Text } from './primitives/Text';

type Props = {
  name: string;
  url?: string | null;
  size?: number;
  /** Ring colour matching the surface behind, so overlapping avatars read as separate. */
  ringColor?: string;
  /**
   * Picks the default picture for someone with no photo (their id, so it never changes).
   * Falls back to the name. Pass `initialsOnly` for things that are not people (a group chat).
   */
  seed?: string;
  initialsOnly?: boolean;
};

/** The same illustrated default picture for the same person, every time and on every device. */
export function defaultAvatar(seed: string) {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return DEFAULT_AVATARS[h % DEFAULT_AVATARS.length]!;
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const first = parts[0]?.[0] ?? '?';
  const second = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? '') : '';
  return (first + second).toUpperCase();
}

/**
 * Round avatar: the person's photo or drawn face, else an illustrated default picked from their id
 * (scripts/build-avatars.py), else initials for things that are not people.
 */
export function Avatar({
  name,
  url,
  size = 32,
  ringColor = palette.paper,
  seed,
  initialsOnly = false,
}: Props) {
  const source = url ?? (initialsOnly ? null : defaultAvatar(seed ?? name));
  const ring = Math.max(2, Math.round(size / 16));
  return (
    <View
      role="img"
      accessibilityLabel={name}
      style={[
        styles.base,
        { width: size, height: size, borderWidth: ring, borderColor: ringColor },
      ]}
    >
      {isFace(url) ? (
        <View style={StyleSheet.absoluteFill}>
          <Face code={url} />
        </View>
      ) : source ? (
        <Image
          source={source}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          accessible={false}
          accessibilityLabel=""
        />
      ) : (
        <Text
          variant="caption"
          tone="white"
          style={{ fontSize: size * 0.36, lineHeight: size * 0.44 }}
          maxFontSizeMultiplier={1}
        >
          {initials(name)}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  base: {
    borderRadius: radius.pill,
    backgroundColor: palette.blushDeep,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
});
