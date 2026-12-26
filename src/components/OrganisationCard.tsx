import { organisationInitials, type OrganisationCardData } from '@kaki/shared';
import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';

import { palette, space } from '@/theme';

import { Card } from './Card';
import { BadgeCheck } from './icons';
import { Text } from './primitives/Text';
import { isDarkSurface, useSurface } from './primitives/Surface';

/**
 * An organisation in a directory (ADR-039): identity, what it is, and how many of its listings
 * are open now, counted from real rows. "Verified" only if an admin verified it. No logo is ever
 * invented: without one the card shows initials.
 */
export function OrganisationCard({
  org,
  onPress,
}: {
  org: OrganisationCardData;
  onPress?: () => void;
}) {
  const count =
    org.openCount === null
      ? null
      : org.openCount
        ? `${org.openCount} open ${org.openCount === 1 ? 'listing' : 'listings'}`
        : 'No open listings right now';
  return (
    <Card
      variant="paper"
      onPress={onPress}
      contentStyle={styles.row}
      accessibilityLabel={[org.name, org.kind, org.verified ? 'verified' : null, count]
        .filter(Boolean)
        .join(', ')}
    >
      <OrganisationMark name={org.name} logoUrl={org.logoUrl ?? null} />
      <View style={styles.flex}>
        <View style={styles.name}>
          <Text variant="h3" numberOfLines={2} style={styles.shrink}>
            {org.name}
          </Text>
          {org.verified ? <Verified /> : null}
        </View>
        <Text variant="caption" tone="secondary" numberOfLines={1}>
          {[org.kind, org.area].filter(Boolean).join(' · ')}
        </Text>
        {org.description ? (
          <Text variant="caption" tone="secondary" numberOfLines={2}>
            {org.description}
          </Text>
        ) : null}
        {count ? (
          <Text variant="caption" tone="accent">
            {count}
          </Text>
        ) : null}
      </View>
    </Card>
  );
}

/** A logo the organisation gave us, or its initials. */
export function OrganisationMark({
  name,
  logoUrl,
  size = 48,
}: {
  name: string;
  logoUrl: string | null;
  size?: number;
}) {
  const dark = isDarkSurface(useSurface());
  const box = { width: size, height: size, borderRadius: size * 0.29 };
  if (logoUrl) {
    return (
      <Image
        source={{ uri: logoUrl }}
        style={[box, { backgroundColor: palette.white }]}
        contentFit="contain"
        accessible={false}
        accessibilityLabel=""
        accessibilityIgnoresInvertColors
      />
    );
  }
  return (
    <View
      style={[styles.mark, box, { backgroundColor: dark ? palette.ink3 : palette.paper2 }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Text variant="bodyStrong" style={{ fontSize: size * 0.34 }}>
        {organisationInitials(name)}
      </Text>
    </View>
  );
}

function Verified() {
  const dark = isDarkSurface(useSurface());
  return (
    <BadgeCheck
      size={16}
      color={dark ? palette.signalOnDark : palette.signalText}
      accessibilityLabel="Verified organisation"
    />
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  flex: { flex: 1, gap: 2 },
  name: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  shrink: { flexShrink: 1 },
  mark: { alignItems: 'center', justifyContent: 'center' },
});
