import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { palette, space } from '@/theme';

import { MapPin, X, type LucideIcon } from './icons';
import { PressableScale } from './primitives/PressableScale';
import { Text } from './primitives/Text';
import { useSurface, isDarkSurface } from './primitives/Surface';
import { TextField } from './TextField';

export type AutocompleteOption = {
  value: string;
  label: string;
  /** Second line, e.g. an address or "MRT station". */
  hint?: string;
  icon?: LucideIcon;
};

type Props = {
  label: string;
  placeholder?: string;
  selected: AutocompleteOption[];
  onChange: (next: AutocompleteOption[]) => void;
  /** A local list, ranked on each keystroke. */
  options?: AutocompleteOption[];
  /** And/or a remote search (OneMap), debounced. Shown after the local matches. */
  fetchOptions?: (query: string) => Promise<AutocompleteOption[]>;
  /** Always-available last rows, e.g. "Use what I typed". */
  trailing?: (query: string) => AutocompleteOption[];
  multiple?: boolean;
  minChars?: number;
  hint?: string;
};

/**
 * Type a little, pick from the suggestions before you finish typing. Picked items show as
 * removable chips (multiple) or replace the field (single).
 */
export function Autocomplete({
  label,
  placeholder,
  selected,
  onChange,
  options,
  fetchOptions,
  trailing,
  multiple = false,
  minChars = 1,
  hint,
}: Props) {
  const dark = isDarkSurface(useSurface());
  const [query, setQuery] = useState('');
  const [remote, setRemote] = useState<{ q: string; list: AutocompleteOption[] }>({
    q: '',
    list: [],
  });
  const q = query.trim();

  useEffect(() => {
    if (!fetchOptions || q.length < minChars) return;
    let alive = true;
    const timer = setTimeout(() => {
      fetchOptions(q)
        .then((list) => alive && setRemote({ q, list }))
        .catch(() => alive && setRemote({ q, list: [] }));
    }, 250);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [q, minChars, fetchOptions]);

  const loading = !!fetchOptions && q.length >= minChars && remote.q !== q;
  const local = q.length >= minChars && options ? rankOptions(options, q).slice(0, 6) : [];
  const far = q.length >= minChars && fetchOptions && remote.q === q ? remote.list : [];
  const seen = new Set(local.map((o) => o.label.toLowerCase()));
  const results = [
    ...local,
    ...far.filter((o) => !seen.has(o.label.toLowerCase())),
    ...(q.length >= minChars && trailing ? trailing(q) : []),
  ];
  const taken = new Set(selected.map((o) => o.value));
  const shown = results.filter((o) => !taken.has(o.value));

  function pick(o: AutocompleteOption) {
    onChange(multiple ? [...selected, o] : [o]);
    setQuery('');
  }

  return (
    <View style={styles.wrap}>
      {selected.length ? (
        <View style={styles.chips}>
          {selected.map((o) => (
            <PressableScale
              key={o.value}
              onPress={() => onChange(selected.filter((x) => x.value !== o.value))}
              accessibilityRole="button"
              accessibilityLabel={`Remove ${o.label}`}
              style={[styles.chip, { backgroundColor: dark ? palette.ink3 : palette.ink }]}
            >
              <Text variant="caption" tone="white" numberOfLines={1}>
                {o.label}
              </Text>
              <X size={14} color={palette.white} />
            </PressableScale>
          ))}
        </View>
      ) : null}
      {multiple || !selected.length ? (
        <TextField
          label={label}
          value={query}
          onChangeText={setQuery}
          placeholder={placeholder}
          autoCorrect={false}
          autoCapitalize="none"
          hint={loading ? 'Searching…' : hint}
          accessibilityHint="Suggestions appear below as you type"
        />
      ) : null}
      {shown.length ? (
        <View
          style={[styles.list, { borderColor: dark ? palette.lineDark : palette.lineLight }]}
          role="group"
          accessibilityLabel={`${label}: suggestions`}
        >
          {shown.slice(0, 10).map((o) => {
            const Icon = o.icon ?? MapPin;
            return (
              <PressableScale
                key={o.value}
                onPress={() => pick(o)}
                accessibilityRole="button"
                style={styles.row}
              >
                <Icon size={16} color={dark ? palette.signalOnDark : palette.signal} />
                <View style={styles.flex}>
                  <Text variant="bodyStrong" numberOfLines={1}>
                    {o.label}
                  </Text>
                  {o.hint ? (
                    <Text variant="caption" tone="secondary" numberOfLines={1}>
                      {o.hint}
                    </Text>
                  ) : null}
                </View>
              </PressableScale>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

/** Rank local options: label starts with the query, then a word starts with it, then contains. */
export function rankOptions(options: AutocompleteOption[], query: string): AutocompleteOption[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const score = (o: AutocompleteOption) => {
    const l = o.label.toLowerCase();
    if (l.startsWith(q)) return 0;
    if (l.split(/[\s·-]+/).some((w) => w.startsWith(q))) return 1;
    if (l.includes(q) || o.hint?.toLowerCase().includes(q)) return 2;
    return 9;
  };
  return options
    .map((o) => [score(o), o] as const)
    .filter(([s]) => s < 9)
    .sort((a, b) => a[0] - b[0] || a[1].label.localeCompare(b[1].label))
    .map(([, o]) => o);
}

const styles = StyleSheet.create({
  wrap: { gap: space.xs },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 999,
    paddingHorizontal: 12,
    minHeight: 32,
  },
  list: { borderWidth: 1, borderRadius: 12, paddingHorizontal: space.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 48 },
  flex: { flex: 1 },
});
