import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  BottomSheet,
  Camera,
  errorMessage,
  Flag,
  PillButton,
  Text,
  Trash2,
  useToast,
} from '@/components';
import { useAuth } from '@/features/auth/AuthProvider';
import { useRequireSignIn } from '@/features/auth/useRequireSignIn';
import { PHOTO_REASONS } from '@/features/places/PlacePhotoActions';
import { useAddPhoto } from '@/features/places/useAddPhoto';
import type { Listing } from '@/lib/backend';
import { confirm } from '@/lib/confirm';
import { useListingPhoto } from '@/lib/queries';
import { space } from '@/theme';

/**
 * The picture of an event (ADR-079): whoever posted it adds, changes or takes down the photo, with
 * their username on it. Anyone else can report one that a person added.
 */
export function EventPhoto({ listing: l }: { listing: Listing }) {
  const toast = useToast();
  const { profile } = useAuth();
  const { guard } = useRequireSignIn();
  const photo = useListingPhoto(l.id);
  const { stage, add } = useAddPhoto();
  const [reporting, setReporting] = useState(false);
  const run = async (what: Promise<unknown>, done: string) => {
    try {
      await what;
      toast(done);
    } catch (e) {
      toast(errorMessage(e));
    }
  };
  const { mine } = photo;
  if (!mine && !l.photoAdded) return null;
  if (!mine)
    return (
      <>
        <PillButton
          label="Report this photo"
          size="sm"
          variant="ghost"
          iconLeft={Flag}
          onPress={guard('report photos', () => setReporting(true))}
          style={styles.start}
        />
        <BottomSheet
          visible={reporting}
          onClose={() => setReporting(false)}
          title="What is wrong with this photo?"
        >
          {PHOTO_REASONS.map((r) => (
            <PillButton
              key={r.value}
              label={r.value === 'wrong' ? 'Not this event' : r.label}
              variant="ghost"
              onPress={() => {
                setReporting(false);
                void run(photo.report(r.value), 'Thank you. We will look at it.');
              }}
            />
          ))}
          <Text variant="caption" tone="secondary">
            Nobody is told who reported it.
          </Text>
        </BottomSheet>
      </>
    );
  return (
    <View style={styles.gap}>
      {mine === 'none' ? <Text variant="bodyStrong">Your event has no photo yet</Text> : null}
      {mine === 'waiting' ? (
        <Text tone="secondary">Someone will look at your photo before it shows.</Text>
      ) : null}
      <View style={styles.row}>
        <PillButton
          label={stage ?? (mine === 'none' ? 'Add a photo' : 'Change the photo')}
          size="sm"
          variant={mine === 'none' ? 'signal' : 'ghost'}
          iconLeft={Camera}
          disabled={!!stage}
          onPress={() => void add(photo.add)}
        />
        {mine === 'none' ? null : (
          <PillButton
            label="Take it down"
            size="sm"
            variant="ghost"
            iconLeft={Trash2}
            onPress={() =>
              void confirm('Take the photo down?', 'It is deleted for good.', {
                confirmLabel: 'Take it down',
                destructive: true,
              }).then((yes) => (yes ? run(photo.remove(), 'The photo is gone') : undefined))
            }
          />
        )}
      </View>
      <PhotoRules username={profile?.username} />
    </View>
  );
}

/** Said before anyone picks a photo: whose photos, and whose name goes on them. */
export function PhotoRules({ username }: { username?: string | null }) {
  return (
    <Text variant="caption" tone="secondary">
      {`Only photos you took or may use. It will say “Added by ${username ? `@${username}` : 'your username'}”, and anyone who sees it sees that. Leave out faces of people who have not said yes.`}
    </Text>
  );
}

const styles = StyleSheet.create({
  gap: { gap: space.xs },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  start: { alignSelf: 'flex-start' },
});
