import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { BottomSheet, MapPin, PillButton, Text } from '@/components';
import { LeafletMap } from '@/features/map/LeafletMap';
import { backend, type StopLocation } from '@/lib/backend';
import { palette, radius, space } from '@/theme';

/**
 * Drop a pin anywhere in Singapore. The map is OneMap's (no Google search is used), and the pin's
 * name comes from OneMap's address lookup. The pin stays exactly where it was put.
 */
export function PinDropSheet({
  visible,
  onClose,
  onPick,
}: {
  visible: boolean;
  onClose: () => void;
  onPick: (loc: StopLocation) => void;
}) {
  return (
    <BottomSheet visible={visible} onClose={onClose} title="Drop a pin">
      {visible ? <Picker onPick={onPick} /> : null}
    </BottomSheet>
  );
}

function Picker({ onPick }: { onPick: (loc: StopLocation) => void }) {
  const [pin, setPin] = useState<{ lat: number; lng: number } | null>(null);
  const [found, setFound] = useState<StopLocation | null>(null);
  const turn = useRef(0);

  function drop(at: { lat: number; lng: number }) {
    const mine = ++turn.current;
    setPin(at);
    setFound(null);
    backend.locations
      .at(at.lat, at.lng)
      .then((h) => {
        if (turn.current !== mine) return;
        setFound({
          placeId: null,
          name: h.name,
          address: h.address || null,
          lat: at.lat,
          lng: at.lng,
        });
      })
      .catch(() => {
        if (turn.current !== mine) return;
        setFound({ placeId: null, name: 'Dropped pin', address: null, ...at });
      });
  }

  return (
    <View style={styles.stack}>
      <Text tone="secondary">Zoom in, then tap the exact spot.</Text>
      <View style={styles.map}>
        <LeafletMap
          pins={pin ? [{ id: 'pin', lat: pin.lat, lng: pin.lng, label: 'Your pin', count: 0 }] : []}
          selected={pin ? 'pin' : null}
          focus={null}
          me={null}
          onPinPress={() => undefined}
          onDrop={drop}
        />
      </View>
      {pin ? (
        <View style={styles.row}>
          <MapPin size={20} color={palette.signal} />
          <View style={styles.flex}>
            <Text variant="bodyStrong">{found ? found.name : 'Finding what’s here'}</Text>
            {found?.address ? (
              <Text variant="caption" tone="secondary">
                {found.address}
              </Text>
            ) : null}
          </View>
        </View>
      ) : null}
      <Text variant="caption" tone="secondary">
        Everyone you send this to sees this exact spot. Pick somewhere public, not your home.
      </Text>
      <PillButton
        label="Use this spot"
        variant="signal"
        disabled={!found}
        fullWidth
        onPress={() => found && onPick(found)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space.sm },
  map: { height: 320, borderRadius: radius.card, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  flex: { flex: 1 },
});
