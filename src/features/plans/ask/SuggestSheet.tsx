import { MAX_NOTE_LENGTH } from '@kaki/shared';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { BottomSheet, ChipGroup, PillButton, Text, TextField, useToast } from '@/components';
import { errorMessage } from '@/components/QueryState';
import type { PlanAsk, StopChange, StopLocation } from '@/lib/backend';
import { usePlaces, usePlanActions } from '@/lib/queries';
import { space } from '@/theme';

import { LocationField } from '../LocationField';
import { WhenPicker } from '../WhenPicker';

type What = 'time' | 'place' | 'note';
const WHAT: { value: What; label: string }[] = [
  { value: 'time', label: 'Another time' },
  { value: 'place', label: 'Another place' },
  { value: 'note', label: 'A short note' },
];

/** Time, place or a short note, sent through the plan's own suggestions: the majority decides. */
export function SuggestSheet({
  ask,
  now,
  onClose,
}: {
  ask: PlanAsk | null;
  now: number;
  onClose: () => void;
}) {
  return (
    <BottomSheet visible={!!ask} onClose={onClose} title="Suggest a change">
      {ask ? <Form ask={ask} now={now} onClose={onClose} /> : null}
    </BottomSheet>
  );
}

function Form({ ask, now, onClose }: { ask: PlanAsk; now: number; onClose: () => void }) {
  const toast = useToast();
  const places = usePlaces();
  const actions = usePlanActions();
  const [what, setWhat] = useState<What>('time');
  const [at, setAt] = useState(ask.startsAt);
  const [place, setPlace] = useState<StopLocation | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const change: StopChange | null =
    what === 'time'
      ? at && at !== ask.startsAt && Date.parse(at) > now
        ? { startsAt: at }
        : null
      : what === 'place'
        ? place && { location: place }
        : note.trim()
          ? { note: note.trim() }
          : null;

  async function send() {
    if (!change || !ask.stopId) return;
    setBusy(true);
    try {
      // Suggesting needs an answer first: "maybe", unless they already said yes.
      if (ask.myAnswer !== 'yes') await actions.answerAsk(ask.planId, 'maybe');
      const status = await actions.suggest(ask.planId, {
        kind: 'edit',
        stopId: ask.stopId,
        proposed: change,
        note: what === 'note' ? null : note.trim() || null,
      });
      toast(
        status === 'applied'
          ? 'Changed. Everyone sees it now.'
          : 'Sent. It changes once most people who answered agree.',
      );
      onClose();
    } catch (e) {
      toast(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.stack}>
      <Text tone="secondary">{ask.body}</Text>
      <ChipGroup
        multiple={false}
        wrap
        options={WHAT}
        selected={[what]}
        onChange={(v) => v[0] && setWhat(v[0])}
        accessibilityLabel="What to change"
      />
      {what === 'time' ? <WhenPicker value={at} onChange={setAt} now={now} /> : null}
      {what === 'place' ? (
        <LocationField value={place} onChange={setPlace} places={places.data} showMap={false} />
      ) : null}
      <TextField
        label={what === 'note' ? 'Note' : 'Why (optional)'}
        value={note}
        onChangeText={(t) => setNote(t.slice(0, MAX_NOTE_LENGTH))}
        placeholder={what === 'note' ? 'Bring a jacket' : 'I have class till 7'}
      />
      <PillButton
        label="Send suggestion"
        variant="signal"
        fullWidth
        loading={busy}
        disabled={!change}
        onPress={() => void send()}
      />
    </View>
  );
}

const styles = StyleSheet.create({ stack: { gap: space.sm } });
