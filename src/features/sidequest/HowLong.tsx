import { readHowLong, sayMinutes } from '@kaki/shared';
import { StyleSheet, View } from 'react-native';

import { ChipGroup, Text, TextField } from '@/components';
import { space } from '@/theme';

const QUICK = ['1h', '2h', '3h', 'Half day', 'Full day'].map((l) => ({ value: l, label: l }));
const FLEXIBLE = 'flexible';
const OPTIONS = [{ value: FLEXIBLE, label: 'Flexible' }, ...QUICK];
/** "flexible", "any time", "no rush" typed out is the same as tapping it. */
const SAYS_FLEXIBLE = /^(?:i(?:'|’)?m |im )?(?:flexi(?:ble)?|any ?time|whenever|whatever|no (?:rush|limit)|free all day)$/i; // prettier-ignore

/**
 * "How long do you have?": one tap for the usual lengths, or any time typed (ADR-102). It counts the
 * way there and home when we know where they start, and says so when we don't.
 */
export function HowLong(props: {
  value: string;
  onChange: (long: string) => void;
  /** Minutes after midnight they set off, for "till 6pm". */
  setOff: number;
  /** Where they start, as they would say it. Empty: not said. */
  start: string;
}) {
  const { value, onChange, start } = props;
  const quick = QUICK.some((q) => q.value === value);
  const minutes = value ? readHowLong(value, props.setOff) : 0;
  return (
    <View style={styles.box}>
      <Text variant="h2" accessibilityRole="header">
        How long do you have?
      </Text>
      <ChipGroup
        options={OPTIONS}
        selected={!value ? [FLEXIBLE] : quick ? [value] : []}
        multiple={false}
        wrap
        accessibilityLabel="How long do you have?"
        // Tapped again, it is flexible.
        onChange={(v) => onChange(!v[0] || v[0] === FLEXIBLE ? '' : v[0])}
      />
      <TextField
        label="Or type any time (optional)"
        value={quick ? '' : value}
        onChangeText={(t) => onChange(SAYS_FLEXIBLE.test(t.trim()) ? '' : t)}
        placeholder="90 min, 2.5 hours, till 6pm"
        maxLength={30}
      />
      <Text
        variant="caption"
        tone={minutes == null ? 'accent' : 'secondary'}
        role={minutes == null ? 'alert' : undefined}
      >
        {!value
          ? 'Flexible: no limit, stay as long as you like. Say how long and I’ll count the trip there and home in it.'
          : minutes == null
            ? 'I can’t read that as a time. Try “2 hours” or “till 6pm”.'
            : start
              ? `${sayMinutes(minutes)} in all, travel included: getting there from ${/\d{6}/.test(start) ? 'your start' : start} and home again.`
              : `${sayMinutes(minutes)}. Say where you set off from and travel is counted in it too.`}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({ box: { gap: space.sm } });
