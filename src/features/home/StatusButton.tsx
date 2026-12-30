import { useState } from 'react';
import { StyleSheet } from 'react-native';

import { PressableScale, SmilePlus } from '@/components';
import { disc } from '@/components/glass';
import { NoteSheet } from '@/features/notes/NoteSheet';
import { useMyHearts, useMyNote, usePlaces } from '@/lib/queries';
import { useTheme } from '@/theme';

/** The face beside your name: tell friends what you are up to. The same note as on Friends. */
export function StatusButton() {
  const { dark } = useTheme();
  const note = useMyNote();
  const hearts = useMyHearts();
  const places = usePlaces();
  const [open, setOpen] = useState(false);
  const look = disc(dark);
  return (
    <>
      <PressableScale
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={note.data ? 'Change your note to friends' : 'Share a note with friends'}
        style={[styles.face, { backgroundColor: look.backgroundColor }]}
      >
        <SmilePlus size={26} color={look.icon} strokeWidth={2} />
      </PressableScale>
      <NoteSheet
        key={note.data?.createdAt ?? 'none'}
        visible={open}
        onClose={() => setOpen(false)}
        current={note.data ?? null}
        places={(places.data ?? []).filter((p) => hearts.data?.has(p.id))}
      />
    </>
  );
}

const styles = StyleSheet.create({
  face: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
});
