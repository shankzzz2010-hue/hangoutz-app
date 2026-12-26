import { useState, type ComponentRef, type Ref } from 'react';
import { StyleSheet, TextInput, View, type TextInputProps } from 'react-native';

import { fonts, layout, palette, radius, space } from '@/theme';

import { Text } from './primitives/Text';
import { useSurface } from './primitives/Surface';

type Props = Omit<TextInputProps, 'style' | 'ref'> & {
  ref?: Ref<ComponentRef<typeof TextInput>>;
  label: string;
  /** Shown under the field; red when `error` is set. */
  hint?: string;
  error?: string | null;
  /** Rendered at the right edge inside the field (e.g. an availability tick). */
  trailing?: React.ReactNode;
  size?: 'md' | 'lg';
  /** A slim field in a form of many: the label is for screen readers, the placeholder for the eye. */
  bare?: boolean;
};

/** Rounded input on paper or ink cards. Label always visible (no placeholder-as-label). */
export function TextField({
  ref,
  label,
  hint,
  error,
  trailing,
  size = 'md',
  bare = false,
  onFocus,
  onBlur,
  ...rest
}: Props) {
  const surface = useSurface();
  const dark = surface === 'dark' || surface === 'canvasDark';
  const [focused, setFocused] = useState(false);
  const message = error ?? hint;
  return (
    <View style={styles.wrap}>
      {bare ? null : (
        <Text variant="caption" tone="secondary">
          {label}
        </Text>
      )}
      <View
        style={[
          styles.box,
          bare && styles.bare,
          {
            backgroundColor: dark ? palette.ink3 : palette.white,
            borderColor: error
              ? palette.signal
              : focused
                ? dark
                  ? palette.white
                  : palette.ink
                : dark
                  ? palette.lineDark
                  : palette.lineLight,
          },
        ]}
      >
        <TextInput
          ref={ref}
          accessibilityLabel={label}
          accessibilityHint={hint}
          placeholderTextColor={dark ? palette.muted : palette.mutedInk}
          maxFontSizeMultiplier={1.6}
          {...rest}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          style={[
            styles.input,
            size === 'lg' && styles.large,
            bare && styles.slim,
            { color: dark ? palette.white : palette.ink },
          ]}
        />
        {trailing}
      </View>
      {message ? (
        <Text
          variant="caption"
          tone={error ? (dark ? 'signalOnDark' : 'signalText') : 'secondary'}
          accessibilityLiveRegion={error ? 'polite' : undefined}
        >
          {message}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 6 },
  box: {
    minHeight: layout.minTouch + 8,
    borderRadius: radius.sm + 4,
    borderWidth: 1.5,
    paddingHorizontal: space.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
  },
  input: {
    flex: 1,
    minWidth: 0,
    fontFamily: fonts.bodyMedium,
    fontSize: 16,
    paddingVertical: space.sm,
    outlineStyle: 'none' as never,
  },
  bare: { minHeight: layout.minTouch, paddingHorizontal: space.sm },
  slim: { paddingVertical: space.xs },
  large: { fontFamily: fonts.headSemi, fontSize: 24, letterSpacing: 6 },
});
