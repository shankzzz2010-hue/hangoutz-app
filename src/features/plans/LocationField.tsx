import { MRT_STATIONS } from '@kaki/shared';
import { StyleSheet, View } from 'react-native';

import { Autocomplete, MapPin, Pencil, TrainFront, type AutocompleteOption } from '@/components';
import { CATEGORY_ICON, CATEGORY_LABEL } from '@/components/categoryIcon';
import { PlacePinMap } from '@/features/map/PlacePinMap';
import { backend, type Place, type StopLocation } from '@/lib/backend';
import { space } from '@/theme';

type Props = {
  value: StopLocation | null;
  onChange: (loc: StopLocation | null) => void;
  /** Catalogue places to offer first (optional: the web page may not have them). */
  places?: readonly Place[];
  label?: string;
  showMap?: boolean;
};

type Option = AutocompleteOption & { loc: StopLocation };

const stationOptions: Option[] = [...new Map(MRT_STATIONS.map((s) => [s.name, s])).values()].map(
  (s) => ({
    value: `mrt:${s.name}`,
    label: `${s.name} MRT`,
    hint: MRT_STATIONS.filter((x) => x.name === s.name)
      .map((x) => x.code)
      .join(' / '),
    icon: TrainFront,
    loc: { placeId: null, name: `${s.name} MRT`, address: null, lat: s.lat, lng: s.lng },
  }),
);

const fetchLocations = async (q: string): Promise<Option[]> =>
  (await backend.locations.search(q)).map((h) => ({
    value: `loc:${h.name}:${h.lat.toFixed(5)}`,
    label: h.name,
    hint: h.address,
    icon: MapPin,
    loc: { placeId: null, name: h.name, address: h.address, lat: h.lat, lng: h.lng },
  }));

/**
 * Where: type a little and pick. Offers our places, every MRT station, any Singapore address or
 * building (OneMap), and finally "use what I typed" for anywhere else (no map pin).
 */
export function LocationField({
  value,
  onChange,
  places = [],
  label = 'Where',
  showMap = true,
}: Props) {
  const placeOptions: Option[] = places.map((p) => ({
    value: `place:${p.id}`,
    label: p.name,
    hint: `${CATEGORY_LABEL[p.category]} · ${p.area}`,
    icon: CATEGORY_ICON[p.category],
    loc: { placeId: p.id, name: p.name, address: p.address, lat: p.lat, lng: p.lng },
  }));
  const typed = (q: string): Option[] => [
    {
      value: `text:${q}`,
      label: `Use “${q}”`,
      hint: 'As typed, without a map pin',
      icon: Pencil,
      loc: { placeId: null, name: q.slice(0, 80), address: null, lat: null, lng: null },
    },
  ];

  const selected: AutocompleteOption[] = value
    ? [{ value: 'current', label: value.name, hint: value.address ?? undefined }]
    : [];

  return (
    <View style={styles.stack}>
      <Autocomplete
        label={label}
        placeholder="A place, MRT, mall, park, postal code…"
        options={[...placeOptions, ...stationOptions]}
        fetchOptions={fetchLocations}
        trailing={typed}
        selected={selected}
        onChange={(next) => {
          const o = next.at(-1) as Option | undefined;
          onChange(o && o.value !== 'current' ? o.loc : null);
        }}
        minChars={2}
        hint={value ? 'Tap it to change' : undefined}
      />
      {showMap && value?.lat != null && value.lng != null ? (
        <PlacePinMap
          place={{ id: value.placeId ?? 'pin', name: value.name, lat: value.lat, lng: value.lng }}
          height={160}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({ stack: { gap: space.xs } });
