import {
  noteHours,
  NOTE_KINDS,
  NOTE_KIND_LABELS,
  NOTE_MAX,
  noteBodySchema,
  type NoteKind,
} from '@kaki/shared';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { BottomSheet, ChipGroup, PillButton, Text, TextField, useToast } from '@/components';
import { errorMessage } from '@/components/QueryState';
import type { Place, StatusNote } from '@/lib/backend';
import { useNoteActions } from '@/lib/queries';
import { space } from '@/theme';

const KIND_OPTIONS = NOTE_KINDS.map((value) => ({ value, label: NOTE_KIND_LABELS[value] }));

/**
 * Post a note your friends see for 24 hours ("Going now" for 3): a hidden gem, a good deal, where you are heading.
 * Optionally tie it to one of your hearted places so friends can open it.
 */
export function NoteSheet({
  visible,
  onClose,
  current,
  places,
}: {
  visible: boolean;
  onClose: () => void;
  current: StatusNote | null;
  /** Your hearted places, offered as the note's place. */
  places: readonly Place[];
}) {
  const toast = useToast();
  const { post, clear } = useNoteActions();
  const [kind, setKind] = useState<NoteKind>(current?.kind ?? 'hidden_gem');
  const [body, setBody] = useState(current?.body ?? '');
  const [placeId, setPlaceId] = useState<string | null>(current?.placeId ?? null);
  const parsed = noteBodySchema.safeParse(body);
  const error = body.trim() && !parsed.success ? parsed.error.issues[0]?.message : undefined;
  const placeOptions = places.slice(0, 10).map((p) => ({ value: p.id, label: p.name }));

  function share() {
    if (!parsed.success) return;
    post.mutate(
      { kind, body: parsed.data, placeId },
      {
        onSuccess: () => {
          toast(`Note shared with your friends for ${noteHours(kind)} hours`);
          onClose();
        },
        onError: (e) => toast(errorMessage(e)),
      },
    );
  }

  return (
    <BottomSheet visible={visible} onClose={onClose} title="Your note">
      <View style={styles.gap}>
        <Text variant="caption" tone="secondary">
          {kind === 'going'
            ? `Only your friends see it, for ${noteHours(kind)} hours, so where you are never lingers. Name a place, not your exact spot.`
            : `Only your friends see it, for ${noteHours(kind)} hours. Posting again replaces it.`}
        </Text>
        <ChipGroup
          options={KIND_OPTIONS}
          selected={[kind]}
          multiple={false}
          accessibilityLabel="Kind of note"
          onChange={(v) => v[0] && setKind(v[0] as NoteKind)}
        />
        <TextField
          label="Note"
          value={body}
          onChangeText={setBody}
          maxLength={NOTE_MAX}
          placeholder="Quiet rooftop garden, free at sunset"
          error={error}
          hint={`${body.trim().length}/${NOTE_MAX}`}
          returnKeyType="done"
          onSubmitEditing={share}
        />
        {placeOptions.length ? (
          <View style={styles.gapSm}>
            <Text variant="caption" tone="secondary">
              About one of your hearted places? (optional)
            </Text>
            <ChipGroup
              options={placeOptions}
              selected={placeId ? [placeId] : []}
              multiple={false}
              accessibilityLabel="Place for this note"
              onChange={(v) => setPlaceId(v[0] ?? null)}
            />
          </View>
        ) : null}
        <View style={styles.row}>
          <PillButton
            label={current ? 'Update note' : 'Share note'}
            variant="signal"
            onPress={share}
            disabled={!parsed.success}
            loading={post.isPending}
          />
          {current ? (
            <PillButton
              label="Remove"
              variant="ghost"
              loading={clear.isPending}
              onPress={() =>
                clear.mutate(undefined, {
                  onSuccess: () => {
                    toast('Note removed');
                    onClose();
                  },
                  onError: (e) => toast(errorMessage(e)),
                })
              }
            />
          ) : null}
        </View>
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  gap: { gap: space.sm },
  gapSm: { gap: space.xxs },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
});
