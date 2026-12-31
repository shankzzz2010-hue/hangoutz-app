import { useState, type ComponentRef, type Ref } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { fonts, palette, space } from '@/theme';

import { Search, Send, X } from './icons';
import { PressableScale } from './primitives/PressableScale';
import { isDarkSurface, useSurface } from './primitives/Surface';

type Props = {
  value: string;
  onChangeText: (t: string) => void;
  placeholder?: string;
  /** Screen-reader label; defaults to the placeholder. */
  label?: string;
  onSubmit?: () => void;
  /** Something to say, not a filter: a red button sends it (ADR-100). */
  send?: boolean;
  autoFocus?: boolean;
  inputRef?: Ref<ComponentRef<typeof TextInput>>;
};

/** Pill-shaped search field with a clear button. The clear button is a sibling, not nested. */
export function SearchBar({
  value,
  onChangeText,
  placeholder = 'Search',
  label,
  onSubmit,
  send = false,
  autoFocus,
  inputRef,
}: Props) {
  const dark = isDarkSurface(useSurface());
  const fg = dark ? palette.white : palette.ink;
  const [focused, setFocused] = useState(false);
  return (
    <View
      style={[
        styles.box,
        {
          backgroundColor: dark ? palette.ink3 : palette.petal,
          borderColor: focused
            ? dark
              ? fg
              : palette.signalText
            : dark
              ? palette.lineDark
              : palette.lineLight,
        },
      ]}
    >
      <Search size={18} color={dark ? palette.muted : palette.mutedInk} />
      <TextInput
        ref={inputRef}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={dark ? palette.muted : palette.mutedInk}
        accessibilityLabel={label ?? placeholder}
        returnKeyType={send ? 'send' : 'search'}
        onSubmitEditing={onSubmit}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        autoCorrect={false}
        autoFocus={autoFocus}
        style={[styles.input, { color: fg }]}
      />
      {value ? (
        <PressableScale
          onPress={() => onChangeText('')}
          accessibilityRole="button"
          accessibilityLabel="Clear search"
          hitSlop={8}
          style={styles.clear}
        >
          <X size={16} color={fg} />
        </PressableScale>
      ) : null}
      {send && value.trim() ? (
        <PressableScale
          onPress={onSubmit}
          accessibilityRole="button"
          accessibilityLabel="Ask"
          hitSlop={6}
          style={styles.send}
        >
          <Send size={16} color={palette.white} />
        </PressableScale>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  send: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: palette.signal,
  },
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: space.md,
    minHeight: 48,
  },
  input: {
    flex: 1,
    minWidth: 0,
    fontFamily: fonts.body,
    fontSize: 16,
    paddingVertical: 12,
    // The pill shows the focus ring, drawn round, instead of a box inside it.
    outlineStyle: 'none' as never,
  },
  clear: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
});
