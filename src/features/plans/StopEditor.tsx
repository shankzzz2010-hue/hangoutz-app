import { MAX_NOTE_LENGTH } from '@kaki/shared';
import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { isDarkSurface, useSurface } from '@/components/primitives/Surface';
import { PillButton, Text, TextField } from '@/components';
import type { Place, StopDraft, StopLocation } from '@/lib/backend';
import { palette, space } from '@/theme';

import { LocationField } from './LocationField';
import { WhenPicker } from './WhenPicker';

type Props = {
  title: string;
  initial: StopDraft | null;
  /** Default time for a new stop. */
  defaultStartsAt?: string | null;
  now: number;
  places?: readonly Place[];
  submitLabel: string;
  onSubmit: (draft: StopDraft) => Promise<void> | void;
  onCancel?: () => void;
  /** More buttons under the form, e.g. "Suggest removing this stop". */
  extra?: ReactNode;
};

/** One stop of a plan: when, where (type-ahead + map pin) and an optional note. */
export function StopEditor({
  title,
  initial,
  defaultStartsAt = null,
  now,
  places,
  submitLabel,
  onSubmit,
  onCancel,
  extra,
}: Props) {
  const dark = isDarkSurface(useSurface());
  const [startsAt, setStartsAt] = useState<string | null>(initial?.startsAt ?? defaultStartsAt);
  const [location, setLocation] = useState<StopLocation | null>(initial?.location ?? null);
  const [note, setNote] = useState(initial?.note ?? '');
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (!location) return;
    setBusy(true);
    try {
      await onSubmit({ startsAt, location, note: note.trim() || null });
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={[styles.box, { borderColor: dark ? palette.lineDark : palette.lineLight }]}>
      <Text variant="h3" accessibilityRole="header">
        {title}
      </Text>
      <WhenPicker value={startsAt} onChange={setStartsAt} now={now} />
      <LocationField value={location} onChange={setLocation} places={places} />
      <TextField
        label="Note (optional)"
        value={note}
        onChangeText={(t) => setNote(t.slice(0, MAX_NOTE_LENGTH))}
        placeholder="Meet at exit B, bring a jacket…"
        hint={`${note.length}/${MAX_NOTE_LENGTH}`}
      />
      <View style={styles.row}>
        <PillButton
          label={submitLabel}
          variant="signal"
          size="sm"
          loading={busy}
          disabled={!location}
          onPress={() => void submit()}
        />
        {onCancel ? (
          <PillButton label="Cancel" variant="ghost" size="sm" onPress={onCancel} />
        ) : null}
      </View>
      {!location ? (
        <Text variant="caption" tone="secondary">
          Pick a place to continue.
        </Text>
      ) : null}
      {extra}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: space.sm, borderWidth: 1, borderRadius: 16, padding: space.md },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
});
