import { aiPlanner, MRT_STATIONS } from '@kaki/shared';
import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, View, type TextInputProps } from 'react-native';

import { MapPin, Text, TextField } from '@/components';
import { PLANNING_AREAS } from '@/features/map/planningAreas';
import { backend, type LocationHit } from '@/lib/backend';
import { radius, space, useTheme } from '@/theme';

const cap = (s: string) => s.toLowerCase().replace(/(^|[\s-])[a-z]/g, (m) => m.toUpperCase());
const STATIONS = new Set(MRT_STATIONS.map((s) => s.name));
/** Towns, stations, malls and the big parks: what people type into "Where". */
const NAMES = [
  ...new Set([
    ...aiPlanner.TOWNS,
    ...PLANNING_AREAS.map((a) => cap(a.name)),
    ...MRT_STATIONS.map((s) => s.name),
    ...aiPlanner.MALLS.map((m) => m.name),
    'Jurong Lake Gardens',
    'East Coast Park',
    'Gardens by the Bay',
    'Botanic Gardens',
    'Bishan-Ang Mo Kio Park',
    'Fort Canning Park',
    'West Coast Park',
    'Marina Barrage',
    'Sentosa',
    'Holland Village',
    'Haji Lane',
    'Tiong Bahru',
  ]),
];
const TWICE_MS = 350;
const CODE = /^\s*(?:s(?:ingapore)?\s*)?\(?(\d{6})\)?\s*$/i;

type Suggestion = { text: string; under: string };
/** Names we hold that start with, then contain, what was typed. */
function ours(typed: string): Suggestion[] {
  const q = typed.trim().toLowerCase();
  const at = (n: string) => {
    const l = n.toLowerCase();
    return l === q ? 9 : l.startsWith(q) ? 0 : l.includes(` ${q}`) ? 1 : 9;
  };
  return NAMES.filter((n) => at(n) < 9)
    .sort((a, b) => at(a) - at(b) || a.length - b.length || a.localeCompare(b))
    .slice(0, 3)
    .map((text) => ({ text, under: STATIONS.has(text) ? 'MRT station' : 'Area or mall' }));
}
const tidyAddress = (h: LocationHit) =>
  h.address
    .replace(new RegExp(`\\s*Singapore\\s*${h.postalCode ?? '\\d{6}'}\\s*$`, 'i'), '')
    .trim();

type Props = {
  label: string;
  accessibilityLabel?: string;
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  /** What Tab, or a double tap, writes into the empty field. */
  fill?: string;
  bare?: boolean;
  /** Where someone sets off from: the postal code stays in what is written, so it is one building. */
  exact?: boolean;
};

/**
 * Any place, finished for you as you type (ADR-082): towns, stations and malls at once, then every
 * address and postal code in Singapore from OneMap. A whole postal code is looked up by itself.
 * Tab takes the first suggestion, or moves on as usual when there is none.
 */
export function PlaceField(p: Props) {
  const theme = useTheme();
  const last = useRef(0);
  const [open, setOpen] = useState(false);
  const [found, setFound] = useState<{ q: string; hits: LocationHit[] }>({ q: '', hits: [] });
  const typed = p.value.trim();
  const said = aiPlanner.isNearMe(typed) || aiPlanner.isNearTheRest(typed);
  const code = CODE.exec(typed)?.[1] ?? null;
  const ask = open && !said && (code || (typed.length >= 3 && !/^\d+$/.test(typed)));
  useEffect(() => {
    if (!ask) return;
    let live = true;
    const t = setTimeout(
      () =>
        void backend.locations
          .search(code ?? typed)
          .catch(() => [])
          .then((hits) => live && setFound({ q: typed, hits })),
      code ? 0 : 280,
    );
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [ask, code, typed]);

  const hits = found.q === typed ? found.hits : [];
  const write = (h: LocationHit) => {
    const where = h.name.toLowerCase() === h.postalCode ? tidyAddress(h) : h.name;
    return p.exact && h.postalCode ? `${where}, ${h.postalCode}` : where;
  };
  const list: (Suggestion & { key: string })[] = !open || said || typed.length < 2 ? [] : [
    ...(code ? [] : ours(typed)),
    ...hits.map((h) => ({ text: write(h), under: tidyAddress(h) || 'Singapore' })),
  ]
    .filter((s, i, all) => all.findIndex((x) => x.text.toLowerCase() === s.text.toLowerCase()) === i)
    .filter((s) => s.text.toLowerCase() !== typed.toLowerCase())
    .slice(0, 5)
    .map((s) => ({ ...s, key: s.text })); // prettier-ignore

  const take = (text: string) => {
    p.onChange(text.slice(0, 80));
    setOpen(false);
  };
  const first = typed ? list[0]?.text : p.fill;
  const onKeyPress: TextInputProps['onKeyPress'] = (e) => {
    const key = e.nativeEvent as { key: string; shiftKey?: boolean };
    if (Platform.OS !== 'web') return;
    if (key.key === 'Escape') setOpen(false);
    // Once it is filled, the next Tab goes to the next field, so the keyboard is never stuck here.
    else if (((key.key === 'Tab' && !key.shiftKey) || (key.key === 'Enter' && typed)) && first) {
      take(first);
      e.preventDefault();
    }
  };
  return (
    <View>
      <TextField
        label={p.label}
        accessibilityLabel={p.accessibilityLabel ?? p.label}
        value={p.value}
        onChangeText={(v) => {
          p.onChange(v);
          setOpen(true);
        }}
        // Late enough for a tap on a suggestion to land first.
        onBlur={() => setTimeout(() => setOpen(false), 180)}
        maxLength={80}
        placeholder={p.placeholder}
        bare={p.bare}
        autoCorrect={false}
        onKeyPress={onKeyPress}
        onPressIn={() => {
          const now = Date.now();
          if (now - last.current < TWICE_MS && !typed && p.fill) take(p.fill);
          last.current = now;
        }}
      />
      {list.length ? (
        <View
          accessibilityLiveRegion="polite"
          style={[
            styles.list,
            { backgroundColor: theme.colors.raised, borderColor: theme.colors.line },
          ]}
        >
          {list.map((s) => (
            <Pressable
              key={s.key}
              onPress={() => take(s.text)}
              accessibilityRole="button"
              accessibilityLabel={`Use ${s.text}, ${s.under}`}
              style={({ pressed }) => [styles.option, pressed && styles.pressed]}
            >
              <MapPin size={16} color={theme.colors.onBackgroundMuted} />
              <View style={styles.flex}>
                <Text variant="bodyStrong" numberOfLines={1}>
                  {s.text}
                </Text>
                <Text variant="caption" tone="secondary" numberOfLines={1}>
                  {s.under}
                </Text>
              </View>
            </Pressable>
          ))}
        </View>
      ) : ask && code && found.q === typed && !hits.length ? (
        <Text variant="caption" tone="secondary" style={styles.none}>
          No building has that postal code. Check the six digits.
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { marginTop: space.xxs, borderWidth: 1, borderRadius: radius.sm, overflow: 'hidden' },
  option: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    paddingHorizontal: space.sm,
    paddingVertical: 6,
  },
  pressed: { opacity: 0.6 },
  flex: { flex: 1, minWidth: 0 },
  none: { paddingTop: space.xxs },
});
