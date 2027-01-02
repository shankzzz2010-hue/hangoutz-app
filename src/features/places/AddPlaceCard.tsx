import {
  PLACE_CATEGORIES,
  PRICE_BANDS,
  priceBandLabel,
  type PlaceCategory,
  type PriceBand,
} from '@kaki/shared';
import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Card, ChipGroup, MapPin, PillButton, Plus, Text, TextField, useToast } from '@/components';
import { CATEGORY_LABEL } from '@/components/categoryIcon';
import { errorMessage } from '@/components/QueryState';
import { placeArea } from '@/features/map/areas';
import { LocationField } from '@/features/plans/LocationField';
import { backend, type StopLocation } from '@/lib/backend';
import { keys } from '@/lib/queries';
import { openMap } from '@/features/map/openMap';
import { space } from '@/theme';

import type { ReadyPhoto } from './useAddPhoto';

/**
 * Adding a place (founder request 2026-12-09, ADR-044). Look it up on Google Maps if you like, then
 * add it: the name is yours, the address and pin come from OneMap. Google's place data is never
 * copied: its terms forbid storing it. The place is live at once for everyone.
 */
export function AddPlaceForm({
  initialName = '',
  photo = null,
  onAdded,
  onCancel,
}: {
  initialName?: string;
  /** One they already picked, put up with the place. */
  photo?: ReadyPhoto | null;
  onAdded: (id: string) => void;
  onCancel?: () => void;
}) {
  const qc = useQueryClient();
  const toast = useToast();
  const [name, setName] = useState(initialName);
  const [where, setWhere] = useState<StopLocation | null>(null);
  const [category, setCategory] = useState<PlaceCategory | null>(null);
  const [price, setPrice] = useState<PriceBand | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const area = where?.lat != null && where.lng != null ? placeArea(where.lat, where.lng) : null;
  const ready =
    name.trim().length >= 2 && where?.address && area && category !== null && price !== null;

  /** What the button is waiting for, said rather than left to guess. */
  const missing = [
    name.trim().length < 2 && 'its name',
    !(where?.address && area) && 'an address from the list',
    category === null && 'what kind it is',
    price === null && 'a price',
  ].filter(Boolean);

  async function add() {
    if (!ready || !where || where.lat == null || where.lng == null || !area) return;
    setBusy(true);
    setError(null);
    try {
      const id = await backend.places.add({
        name: name.trim(),
        category: category!,
        priceBand: price!,
        address: where.address!,
        postalCode: where.address!.match(/\b(\d{6})\b/)?.[1] ?? null,
        lat: where.lat,
        lng: where.lng,
        ...area,
      });
      // The place is in either way: a photo that fails can be added from its own page.
      if (photo)
        await backend.places
          .addPhoto(id, photo)
          .catch(() =>
            toast('It is on Hangoutz, but the photo did not upload. Add it on its page.'),
          );
      await qc.invalidateQueries({ queryKey: keys.places });
      toast(`${name.trim()} is on Hangoutz now`);
      onAdded(id);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.stack}>
      <TextField
        label="Name of the place"
        value={name}
        onChangeText={setName}
        placeholder="e.g. Solace Studios"
        maxLength={80}
      />
      {name.trim().length >= 2 ? (
        <PillButton
          label="Look it up on Google Maps"
          size="sm"
          variant="ghost"
          iconLeft={MapPin}
          onPress={() => openMap({ name })}
        />
      ) : null}
      <LocationField
        value={where}
        onChange={setWhere}
        label="Where is it? Type the building, mall or address"
      />
      {where && !where.address ? (
        <Text variant="caption" tone="accent">
          Pick an address from the list so people can find it.
        </Text>
      ) : null}
      <Text variant="bodyStrong">What kind of place?</Text>
      <ChipGroup
        options={PLACE_CATEGORIES.filter((c) => c !== 'event').map((c) => ({
          value: c,
          label: c === 'other' ? 'Something else' : CATEGORY_LABEL[c],
        }))}
        selected={category ? [category] : []}
        onChange={(v) => setCategory((v[0] as PlaceCategory | undefined) ?? null)}
        multiple={false}
        wrap
        accessibilityLabel="Kind of place"
      />
      <Text variant="bodyStrong">Price per person</Text>
      <ChipGroup
        options={PRICE_BANDS.map((b) => ({ value: String(b), label: priceBandLabel(b) }))}
        selected={price === null ? [] : [String(price)]}
        onChange={(v) => setPrice(v[0] === undefined ? null : (Number(v[0]) as PriceBand))}
        multiple={false}
        wrap
        accessibilityLabel="Price per person"
      />
      {error ? <Text tone="accent">{error}</Text> : null}
      {missing.length ? (
        <Text variant="caption" tone="secondary">{`Still needed: ${missing.join(', ')}.`}</Text>
      ) : null}
      <View style={styles.row}>
        <PillButton
          label="Add place"
          variant="signal"
          size="sm"
          disabled={!ready}
          loading={busy}
          onPress={() => void add()}
        />
        {onCancel ? (
          <PillButton label="Cancel" variant="ghost" size="sm" onPress={onCancel} />
        ) : null}
      </View>
    </View>
  );
}

/** "Your place not here?", under a search that did not find it. */
export function AddPlaceCard({ initialName = '' }: { initialName?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <Card variant="paper" contentStyle={styles.stack}>
      <Text variant="h3" accessibilityRole="header">
        Your place not here?
      </Text>
      <Text tone="secondary">
        Add any place in Singapore. It shows up for everyone straight away, so the map keeps
        growing.
      </Text>
      {open ? (
        <AddPlaceForm
          initialName={initialName}
          onCancel={() => setOpen(false)}
          onAdded={(id) => {
            setOpen(false);
            router.push({ pathname: '/place/[id]', params: { id } });
          }}
        />
      ) : (
        <PillButton label="Add a place" iconLeft={Plus} size="sm" onPress={() => setOpen(true)} />
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space.sm },
  row: { flexDirection: 'row', gap: space.xs, flexWrap: 'wrap' },
});
