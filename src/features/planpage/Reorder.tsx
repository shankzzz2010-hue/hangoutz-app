import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ArrowDown, ArrowUp, BottomSheet, PillButton, Text } from '@/components';
import { radius, space, useTheme } from '@/theme';

/** The list with one thing moved a place up (-1) or down (1). */
export function moved<T>(list: readonly T[], i: number, by: -1 | 1): T[] {
  const j = i + by;
  if (j < 0 || j >= list.length) return [...list];
  const out = [...list];
  [out[i], out[j]] = [out[j]!, out[i]!];
  return out;
}

/** Up and down, for anything in an order. Works by touch, mouse, keyboard and screen reader alike. */
export function Mover(props: {
  /** What it is, for a screen reader: "Lunch". */
  name: string;
  index: number;
  count: number;
  onMove: (by: -1 | 1) => void;
  /** One above the other, with the number between them. */
  stacked?: boolean;
  disabled?: boolean;
}) {
  const theme = useTheme();
  const arrow = (by: -1 | 1) => {
    const off = !!props.disabled || (by < 0 ? props.index === 0 : props.index === props.count - 1);
    const Icon = by < 0 ? ArrowUp : ArrowDown;
    return (
      <Pressable
        onPress={() => props.onMove(by)}
        disabled={off}
        accessibilityRole="button"
        accessibilityState={{ disabled: off }}
        accessibilityLabel={`Move ${props.name} ${by < 0 ? 'up' : 'down'}`}
        style={({ pressed }) => [
          props.stacked ? styles.small : styles.button,
          (off || pressed) && styles.off,
        ]}
      >
        <Icon size={18} color={theme.colors.onBackground} />
      </Pressable>
    );
  };
  return (
    <View style={props.stacked ? styles.stack : styles.pair}>
      {arrow(-1)}
      {props.stacked ? (
        <Text variant="bodyStrong" aria-hidden>
          {props.index + 1}
        </Text>
      ) : null}
      {arrow(1)}
    </View>
  );
}

/** Every activity of the day in its order, to rearrange in one go. */
export function OrderSheet(props: {
  items: readonly { id: string; name: string; type?: string }[];
  onClose: () => void;
  onDone: (ids: string[]) => void;
}) {
  const theme = useTheme();
  const [list, setList] = useState(props.items);
  const same = list.every((x, i) => x.id === props.items[i]?.id);
  return (
    <BottomSheet visible onClose={props.onClose} title="Change the order">
      <View style={styles.list}>
        {list.map((x, i) => (
          <View key={x.id} style={[styles.row, { borderColor: theme.colors.line }]}>
            <Text variant="bodyStrong">{i + 1}</Text>
            <View style={styles.flex}>
              <Text variant="bodyStrong">{x.name}</Text>
              {x.type ? (
                <Text variant="caption" tone="secondary">
                  {x.type}
                </Text>
              ) : null}
            </View>
            <Mover
              name={x.name}
              index={i}
              count={list.length}
              onMove={(by) => setList((l) => moved(l, i, by))}
            />
          </View>
        ))}
        <PillButton
          label="Use this order"
          variant="signal"
          disabled={same}
          onPress={() => props.onDone(list.map((x) => x.id))}
        />
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  pair: { flexDirection: 'row' },
  stack: { width: 32, alignItems: 'center' },
  button: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  small: { width: 32, height: 34, alignItems: 'center', justifyContent: 'center' },
  off: { opacity: 0.3 },
  list: { gap: space.xs },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    borderWidth: 1,
    borderRadius: radius.sm,
    paddingLeft: space.sm,
    paddingVertical: space.xxs,
  },
  flex: { flex: 1, minWidth: 0 },
});
