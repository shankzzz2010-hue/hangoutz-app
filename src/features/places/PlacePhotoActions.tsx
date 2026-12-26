import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  BottomSheet,
  Camera,
  Flag,
  PillButton,
  Text,
  Trash2,
  errorMessage,
  useToast,
} from '@/components';
import { useAuth } from '@/features/auth/AuthProvider';
import { useRequireSignIn } from '@/features/auth/useRequireSignIn';
import type { PhotoReportReason, PlacePhoto } from '@/lib/backend';
import { confirm } from '@/lib/confirm';
import { usePlacePhotoActions } from '@/lib/queries';
import { space } from '@/theme';

import { useAddPhoto } from './useAddPhoto';

export const PHOTO_REASONS: readonly { value: PhotoReportReason; label: string }[] = [
  { value: 'sexual', label: 'Nudity or sexual' },
  { value: 'violent', label: 'Violent or shocking' },
  { value: 'person', label: 'Shows someone who would mind' },
  { value: 'wrong', label: 'Not this place' },
  { value: 'other', label: 'Something else' },
];

/**
 * Anyone signed in can add a photo of a place; nobody can review it (founder request 2026-12-26).
 * The picture is looked at on their own device first, and anyone can report one afterwards.
 */
export function PlacePhotoActions({
  placeId,
  name,
  photo,
  empty,
}: {
  placeId: string;
  name: string;
  /** The one being shown, when it is one that can be reported or taken down. */
  photo: PlacePhoto | null;
  empty: boolean;
}) {
  const toast = useToast();
  const { guard } = useRequireSignIn();
  const act = usePlacePhotoActions(placeId);
  const { profile } = useAuth();
  const { stage, add } = useAddPhoto();
  const [reporting, setReporting] = useState(false);
  const mine = !!photo && act.mine.has(photo.id);

  const remove = async () => {
    if (!photo) return;
    const yes = await confirm('Take your photo down?', 'It is deleted for good.', {
      confirmLabel: 'Take it down',
      destructive: true,
    });
    if (!yes) return;
    try {
      await act.remove(photo.id);
      toast('Your photo is gone');
    } catch (e) {
      toast(errorMessage(e));
    }
  };

  const report = async (reason: PhotoReportReason) => {
    if (!photo) return;
    setReporting(false);
    try {
      await act.report(photo.id, reason);
      toast('Thank you. We will look at it.');
    } catch (e) {
      toast(errorMessage(e));
    }
  };

  return (
    <View style={styles.wrap}>
      {empty ? (
        <Text tone="secondary">No photo of {name} yet. Been there? Add the first one.</Text>
      ) : null}
      <View style={styles.row}>
        <PillButton
          label={stage ?? 'Add a photo'}
          size="sm"
          variant="ghost"
          iconLeft={Camera}
          disabled={!!stage}
          onPress={guard('add photos', () => void add(act.add))}
        />
        {mine ? (
          <PillButton
            label="Take mine down"
            size="sm"
            variant="ghost"
            iconLeft={Trash2}
            onPress={() => void remove()}
          />
        ) : photo?.reportable ? (
          <PillButton
            label="Report this photo"
            size="sm"
            variant="ghost"
            iconLeft={Flag}
            onPress={guard('report photos', () => setReporting(true))}
          />
        ) : null}
      </View>
      <Text variant="caption" tone="secondary">
        {`Only photos you took, of this place. It will say “Added by ${profile ? `@${profile.username}` : 'your username'}”. Leave out faces of people who have not said yes.`}
      </Text>
      <BottomSheet
        visible={reporting}
        onClose={() => setReporting(false)}
        title="What is wrong with this photo?"
      >
        {PHOTO_REASONS.map((r) => (
          <PillButton
            key={r.value}
            label={r.label}
            variant="ghost"
            onPress={() => void report(r.value)}
          />
        ))}
        <Text variant="caption" tone="secondary">
          Nobody is told who reported it.
        </Text>
      </BottomSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.xs },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
});
