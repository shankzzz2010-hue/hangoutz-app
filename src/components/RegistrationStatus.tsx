import { PARTICIPATION_LABELS, type ParticipationState } from '@kaki/shared';
import { StyleSheet, View } from 'react-native';

import { palette } from '@/theme';

import { Bookmark, Check, CheckCheck, CircleDot, ExternalLink, Send, Star } from './icons';
import { Text } from './primitives/Text';
import { isDarkSurface, useSurface } from './primitives/Surface';

const ICON = {
  saved: Bookmark,
  interested: Star,
  link_opened: ExternalLink,
  registered: Check,
  applied: Send,
  accepted: CheckCheck,
  completed: CircleDot,
} as const;

/**
 * Where you are with a listing, in the spec's exact words (section 6). Opening a registration
 * link shows "Registration link opened", never "Registered".
 */
export function RegistrationStatus({ state }: { state: ParticipationState }) {
  const dark = isDarkSurface(useSurface());
  const Icon = ICON[state];
  const done = state === 'registered' || state === 'accepted' || state === 'completed';
  const color = done
    ? dark
      ? palette.success
      : palette.successText
    : dark
      ? palette.signalOnDark
      : palette.signalText;
  return (
    <View
      style={styles.row}
      accessible
      accessibilityLabel={`Your status: ${PARTICIPATION_LABELS[state]}`}
    >
      <Icon size={14} color={color} strokeWidth={2} />
      <Text variant="caption" style={{ color }}>
        {PARTICIPATION_LABELS[state]}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
});
