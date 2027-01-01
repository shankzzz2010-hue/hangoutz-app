import { aiPlanner } from '@kaki/shared';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ChipGroup, LocateFixed, PillButton, Text, useToast } from '@/components';
import { useNearMe } from '@/features/places/nearMe';
import { space } from '@/theme';

const TOWNS = aiPlanner.TOWNS.map((t) => ({ value: t as string, label: t }));

/** Where "Near you" is measured from: their own spot, or any town, for as long as the app is open. */
export function ChangeLocation({ town, exact }: { town: string | null; exact: boolean }) {
  const { locate, locating, look } = useNearMe();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  return (
    <View style={styles.box}>
      <View style={styles.row}>
        <Text tone="secondary">
          {exact ? 'Around where you are now' : town ? `Around ${town}` : 'Where are you?'}
        </Text>
        <PillButton
          label={open ? 'Done' : town || exact ? 'Change location' : 'Pick a location'}
          size="sm"
          variant="ghost"
          onPress={() => setOpen(!open)}
        />
      </View>
      {open ? (
        <>
          <PillButton
            label={locating ? 'Finding you…' : 'Use my exact location'}
            iconLeft={LocateFixed}
            size="sm"
            variant={exact ? 'signal' : 'ghost'}
            disabled={locating}
            style={styles.start}
            onPress={() =>
              void locate().then((r) => {
                if (r === 'ok') setOpen(false);
                else toast(r === 'denied' ? 'Location is off for Hangoutz. Pick a town instead.' : 'I can’t tell where you are closely enough. Pick a town instead.'); // prettier-ignore
              })
            }
          />
          <ChipGroup
            options={TOWNS}
            selected={!exact && town ? [town] : []}
            multiple={false}
            wrap
            accessibilityLabel="Pick a town"
            onChange={(v) => {
              if (v[0]) look(v[0]);
              setOpen(false);
            }}
          />
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: space.xs },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.sm },
  start: { alignSelf: 'flex-start' },
});
