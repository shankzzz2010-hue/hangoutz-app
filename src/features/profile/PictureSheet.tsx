import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import {
  Avatar,
  BottomSheet,
  Camera,
  PillButton,
  PressableScale,
  Shuffle,
  Text,
  errorMessage,
  toggleA11y,
  useToast,
} from '@/components';
import {
  FACE_PARTS,
  faceCode,
  faceFrom,
  isFace,
  parseFace,
  type FacePart,
} from '@/components/face';
import { Face } from '@/components/Face';
import type { Profile } from '@/lib/backend';
import { useAvatarActions } from '@/lib/queries';
import { palette, space, useTheme } from '@/theme';

import { pickAvatar } from './avatarImage';

/**
 * Your picture (founder request 2026-12-26): draw a face piece by piece, or use a photo. The face
 * is eight numbers, so there is nothing to upload and nothing to check.
 */
export function PictureSheet({
  profile,
  visible,
  onClose,
}: {
  profile: Profile;
  visible: boolean;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  const toast = useToast();
  const avatar = useAvatarActions();
  const [look, setLook] = useState(() =>
    isFace(profile.avatarUrl) ? parseFace(profile.avatarUrl) : faceFrom(profile.id),
  );
  const [part, setPart] = useState<FacePart>('hair');
  const [busy, setBusy] = useState<'face' | 'photo' | 'remove' | null>(null);
  const code = faceCode(look);
  const now = FACE_PARTS.find((p) => p.key === part)!;

  const run = async (what: NonNullable<typeof busy>, job: () => Promise<string | null>) => {
    setBusy(what);
    try {
      const said = await job();
      if (said) {
        toast(said);
        onClose();
      }
    } catch (e) {
      toast(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <BottomSheet visible={visible} onClose={onClose} title="Your picture">
      <View style={styles.top}>
        <Avatar name="Your drawn face" url={code} size={116} ringColor={colors.line} />
        <View style={styles.side}>
          <PillButton
            label="Use this face"
            variant="signal"
            loading={busy === 'face'}
            disabled={!!busy}
            onPress={() =>
              void run('face', async () => {
                await avatar.setFace(code);
                return 'That is you now';
              })
            }
          />
          <PillButton
            label="Surprise me"
            size="sm"
            variant="ghost"
            iconLeft={Shuffle}
            onPress={() => setLook(faceFrom(String(Math.random())))}
          />
        </View>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.tabs}
      >
        {FACE_PARTS.map((p) => {
          const on = p.key === part;
          return (
            <PressableScale
              key={p.key}
              onPress={() => setPart(p.key)}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              aria-selected={on}
              style={[
                styles.tab,
                { borderColor: on ? palette.signal : colors.line },
                on && { backgroundColor: palette.signal },
              ]}
            >
              <Text variant="caption" tone={on ? 'white' : undefined} style={styles.bold}>
                {p.label}
              </Text>
            </PressableScale>
          );
        })}
      </ScrollView>
      <View style={styles.grid}>
        {Array.from({ length: now.count }, (_, i) => {
          const on = look[part] === i;
          return (
            <PressableScale
              key={i}
              onPress={() => setLook({ ...look, [part]: i })}
              accessibilityLabel={`${now.label} ${i + 1}`}
              {...toggleA11y(on)}
              style={[styles.option, { borderColor: on ? palette.signal : 'transparent' }]}
            >
              <View style={styles.face}>
                <Face code={faceCode({ ...look, [part]: i })} />
              </View>
            </PressableScale>
          );
        })}
      </View>

      <View style={[styles.photo, { borderTopColor: colors.line }]}>
        <PillButton
          label="Use a photo instead"
          size="sm"
          variant="ghost"
          iconLeft={Camera}
          loading={busy === 'photo'}
          disabled={!!busy}
          onPress={() =>
            void run('photo', async () => {
              const uri = await pickAvatar();
              if (!uri) return null;
              await avatar.set(uri);
              return 'Profile picture updated';
            })
          }
        />
        {profile.avatarUrl ? (
          <PillButton
            label="Remove picture"
            size="sm"
            variant="ghost"
            loading={busy === 'remove'}
            disabled={!!busy}
            onPress={() =>
              void run('remove', async () => {
                await avatar.remove();
                return 'Back to your illustration';
              })
            }
          />
        ) : null}
        <Text variant="caption" tone="secondary">
          Photos: JPEG, PNG or WebP up to 5 MB, cropped square on your phone. Anyone who sees your
          profile sees your picture.
        </Text>
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  side: { flex: 1, gap: space.xs, alignItems: 'flex-start' },
  tabs: { gap: space.xs, paddingVertical: space.xxs },
  tab: {
    minHeight: 40,
    justifyContent: 'center',
    paddingHorizontal: space.sm,
    borderRadius: 999,
    borderWidth: 1,
  },
  bold: { fontWeight: '700' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs, minHeight: 148 },
  option: { width: 66, height: 66, borderRadius: 20, borderWidth: 3, padding: 2 },
  face: { flex: 1, borderRadius: 14, overflow: 'hidden' },
  photo: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.xs,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: space.sm,
  },
});
