import {
  eligibilityLabel,
  listingFreshness,
  PARTICIPATION_LABELS,
  priceLabel,
  sourceLabel,
  TYPE_LABELS,
  TYPE_SHAPE,
  whenLabel,
  type FriendSummary,
  type OpportunitySummary,
  type ParticipationState,
} from '@kaki/shared';
import { Image } from 'expo-image';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { palette, space } from '@/theme';

import { Card } from './Card';
import { DeadlineBadge } from './DeadlineBadge';
import { FriendStack } from './FriendStack';
import { HeartButton } from './HeartButton';
import { BadgeCheck } from './icons';
import { IconBadge } from './IconBadge';
import { RepresentativeLabel } from './PlaceImage';
import { Text } from './primitives/Text';
import { isDarkSurface, useSurface } from './primitives/Surface';
import { RegistrationStatus } from './RegistrationStatus';
import { TYPE_ICON } from './typeIcon';

type Props = {
  item: OpportunitySummary;
  now: number;
  onPress?: () => void;
  /** The viewer's own status, if they have one. */
  participation?: ParticipationState | null;
  /** Friends who chose to share their interest in this listing. */
  friends?: readonly FriendSummary[];
  friendsTotal?: number;
  width?: number;
  /**
   * A heart (the "interested" state, ADR-039). It sits beside the card, not inside it, so the
   * card stays one button.
   */
  heart?: {
    hearted: boolean;
    subject: string;
    onToggle: (next: boolean) => void | Promise<unknown>;
    onError?: (e: unknown) => void;
  };
};

/**
 * A listing card. What it leads with depends on the type (spec 13.3): events lead with the
 * date, programmes and competitions with the deadline, projects and volunteering with the
 * commitment, places with where they are. The whole card is one button; nothing inside it is.
 */
const COMMITTED: ParticipationState[] = ['registered', 'applied', 'accepted', 'completed'];
const ABOUT_REGISTRATION = ['open', 'closing_soon', 'registration_not_open', 'registration_closed'];

/** Once someone has registered or applied, "closes tomorrow" is noise; dates and cancellations still show. */
function hideRegistrationBadge(
  item: OpportunitySummary,
  now: number,
  participation: ParticipationState | null,
) {
  return (
    participation !== null &&
    COMMITTED.includes(participation) &&
    ABOUT_REGISTRATION.includes(listingFreshness(item, now).state)
  );
}

export function OpportunityCard({
  item,
  now,
  onPress,
  participation = null,
  friends = [],
  friendsTotal,
  width,
  heart,
}: Props) {
  // Cards load the 640px copy first, then the full photo, then hide the frame instead of
  // leaving a blank block. Keyed by URL so a recycled card starts over with its own photo.
  const [failed, setFailed] = useState<{ url: string | null; count: number }>({
    url: null,
    count: 0,
  });
  const failures = failed.url === item.imageUrl ? failed.count : 0;
  const imageSource =
    failures === 0 ? (item.imageThumbUrl ?? item.imageUrl) : failures === 1 ? item.imageUrl : null;
  const showImage = !!item.imageUrl && !!imageSource;
  const shape = TYPE_SHAPE[item.type];
  const when = whenLabel(item, now);
  const where = item.locationName ?? item.area;
  const lead =
    shape === 'dated'
      ? when
      : shape === 'deadline'
        ? (when ?? item.commitmentDescription)
        : shape === 'ongoing'
          ? // A one-off volunteering day leads with its date; ongoing roles with the commitment.
            item.startsAt
            ? when
            : (item.commitmentDescription ?? when)
          : where;
  const meta = [
    shape === 'open' ? (item.nearestMrt ? `${item.nearestMrt} MRT` : null) : where,
    priceLabel(item.priceType, item.priceMin, item.priceMax),
    eligibilityLabel(item.minimumAge, item.maximumAge, item.eligibilityDescription),
  ].filter(Boolean);
  const type = TYPE_LABELS[item.type].one;
  const fresh = listingFreshness(item, now);
  const verified = item.sourceType === 'organiser' && item.organiserVerified;
  const source = verified
    ? 'verified organiser'
    : sourceLabel(item.sourceType, false).toLowerCase();
  const card = (
    <Card
      variant="paper"
      padding={0}
      onPress={onPress}
      accessibilityLabel={[
        type,
        item.title,
        `by ${item.organiserName}, ${source}`,
        lead,
        ...meta,
        fresh.label,
        fresh.needsVerification ? 'details not checked recently' : null,
        participation ? `your status: ${PARTICIPATION_LABELS[participation]}` : null,
        friends.length
          ? `${friendsTotal ?? friends.length} ${(friendsTotal ?? friends.length) === 1 ? 'friend' : 'friends'} interested`
          : null,
      ]
        .filter(Boolean)
        .join(', ')}
      style={width && !heart ? { width } : undefined}
      contentStyle={styles.card}
    >
      {showImage ? (
        <View style={styles.imageFrame}>
          <Image
            source={imageSource}
            onError={() => setFailed({ url: item.imageUrl, count: failures + 1 })}
            style={styles.image}
            contentFit="cover"
            transition={150}
            accessibilityLabel={item.imageCredit ? `Photo: ${item.imageCredit}` : ''}
          />
          {item.imageRepresentative ? <RepresentativeLabel style={styles.photoLabel} /> : null}
        </View>
      ) : null}
      <View style={styles.body}>
        <View style={[styles.row, heart && !showImage ? styles.heartRoom : null]}>
          <IconBadge icon={TYPE_ICON[item.type]} size={28} />
          <Text variant="overline" tone="secondary" numberOfLines={1} style={styles.flex}>
            {`${type} · ${item.category}`}
          </Text>
        </View>
        <Text variant="h3" numberOfLines={2}>
          {item.title}
        </Text>
        <Organiser item={item} />
        {lead ? (
          <Text variant="bodyStrong" numberOfLines={2}>
            {lead}
          </Text>
        ) : null}
        {meta.length ? (
          <Text variant="caption" tone="secondary" numberOfLines={2}>
            {meta.join(' · ')}
          </Text>
        ) : null}
        {hideRegistrationBadge(item, now, participation) ? null : (
          <DeadlineBadge listing={item} now={now} showVerification />
        )}
        {participation ? <RegistrationStatus state={participation} /> : null}
        {friends.length ? (
          <FriendStack friends={friends} total={friendsTotal} suffix="interested" size={24} />
        ) : null}
      </View>
    </Card>
  );
  if (!heart) return card;
  return (
    <View style={width ? { width } : undefined}>
      {card}
      <View style={styles.heart}>
        <HeartButton {...heart} appearance={item.imageUrl ? 'overlay' : 'plain'} size={20} />
      </View>
    </View>
  );
}

/** "By NYC ✓" only for verified organisers; otherwise says plainly where the listing came from. */
export function Organiser({ item }: { item: OpportunitySummary }) {
  const dark = isDarkSurface(useSurface());
  const verified = item.sourceType === 'organiser' && item.organiserVerified;
  return (
    <View style={styles.row}>
      <Text variant="caption" tone="secondary" numberOfLines={1} style={styles.shrink}>
        {`By ${item.organiserName}`}
      </Text>
      {verified ? (
        <BadgeCheck
          size={14}
          color={dark ? palette.signalOnDark : palette.signalText}
          accessibilityLabel="Verified organiser"
        />
      ) : (
        <Text variant="caption" tone="secondary" numberOfLines={1}>
          {`· ${sourceLabel(item.sourceType, false)}`}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { overflow: 'hidden' },
  imageFrame: { width: '100%', height: 140 },
  image: { width: '100%', height: 140 },
  photoLabel: { position: 'absolute', left: 8, bottom: 8 },
  body: { gap: 6, padding: space.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  flex: { flex: 1 },
  shrink: { flexShrink: 1 },
  heart: { position: 'absolute', top: 6, right: 6 },
  heartRoom: { paddingRight: 40 },
});
