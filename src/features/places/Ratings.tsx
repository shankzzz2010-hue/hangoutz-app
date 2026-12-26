import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  Card,
  ChipGroup,
  Flag,
  PillButton,
  Quote,
  PressableScale,
  Star,
  Text,
  TextField,
  useToast,
} from '@/components';
import { errorMessage } from '@/components/QueryState';
import {
  MAX_RATING_COMMENT,
  RATING_REPORT_REASONS,
  type PlaceRef,
  type PlaceReview,
  type RatingAudience,
} from '@/lib/backend';
import { confirm } from '@/lib/confirm';
import { useExploreFacts, useFriends, useRatingActions, useReviews } from '@/lib/queries';
import { palette, space, useTheme } from '@/theme';

const WHO: { value: RatingAudience; label: string }[] = [
  { value: 'friends', label: 'Friends' },
  { value: 'everyone', label: 'Everyone' },
];
const STARS = [1, 2, 3, 4, 5] as const;

function Stars({ value, size = 14 }: { value: number; size?: number }) {
  const { colors } = useTheme();
  return (
    <View
      style={styles.stars}
      accessible
      accessibilityRole="image"
      accessibilityLabel={`${value} out of 5`}
    >
      {STARS.map((n) => (
        <Star
          key={n}
          size={size}
          color={n <= value ? palette.signal : colors.onBackgroundMuted}
          fill={n <= value ? palette.signal : 'transparent'}
        />
      ))}
    </View>
  );
}

/** One rating and one comment for a place you have been to. Friends only, unless you choose. */
export function RateIt({ place, name }: { place: PlaceRef; name: string }) {
  const reviews = useReviews(place);
  if (!reviews.data) return null;
  const mine = reviews.data.find((r) => r.mine) ?? null;
  // The form starts again from what is saved.
  return <Form key={mine ? `${mine.id}:${mine.rating}:${mine.comment}` : 'new'} place={place} name={name} mine={mine} />; // prettier-ignore
}

function Form({ place, name, mine }: { place: PlaceRef; name: string; mine: PlaceReview | null }) {
  const toast = useToast();
  const actions = useRatingActions(place);
  const { colors } = useTheme();
  const [editing, setEditing] = useState(!mine);
  const [rating, setRating] = useState(mine?.rating ?? 0);
  const [comment, setComment] = useState(mine?.comment ?? '');
  const [audience, setAudience] = useState<RatingAudience>(mine?.audience ?? 'friends');
  const [busy, setBusy] = useState(false);

  async function run(what: () => Promise<unknown>, done: string) {
    setBusy(true);
    try {
      await what();
      toast(done);
      setEditing(false);
    } catch (e) {
      toast(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  if (mine && !editing)
    return (
      <View style={styles.gap}>
        <Text variant="bodyStrong">{`You rated ${name}`}</Text>
        <Stars value={mine.rating} size={20} />
        {mine.comment ? <Quote>{mine.comment}</Quote> : null}
        <Text variant="caption" tone="secondary">
          {mine.hidden
            ? 'Your comment is hidden for now: several people reported it, and someone will look.'
            : mine.audience === 'everyone'
              ? 'Everyone can see this. Only friends see that it is you.'
              : 'Only your friends can see this.'}
        </Text>
        <View style={styles.row}>
          <PillButton label="Edit" size="sm" variant="ghost" onPress={() => setEditing(true)} />
          <PillButton
            label="Delete"
            accessibilityLabel="Delete your rating"
            size="sm"
            variant="ghost"
            disabled={busy}
            onPress={() =>
              void confirm('Delete your rating?', 'Your stars and your comment both go.', {
                confirmLabel: 'Delete',
                destructive: true,
              }).then((yes) => (yes ? run(actions.remove, 'Rating deleted') : undefined))
            }
          />
        </View>
      </View>
    );

  return (
    <View style={styles.gap}>
      <Text variant="bodyStrong">{`How was ${name}?`}</Text>
      <View
        style={styles.stars}
        accessibilityRole="radiogroup"
        accessibilityLabel={`Your rating of ${name}`}
      >
        {STARS.map((n) => (
          <PressableScale
            key={n}
            onPress={() => setRating(n)}
            accessibilityRole="radio"
            accessibilityState={{ checked: rating === n }}
            aria-checked={rating === n}
            accessibilityLabel={`${n} out of 5`}
            style={styles.star}
          >
            <Star
              size={28}
              color={n <= rating ? palette.signal : colors.onBackgroundMuted}
              fill={n <= rating ? palette.signal : 'transparent'}
            />
          </PressableScale>
        ))}
      </View>
      {rating ? (
        <>
          <TextField
            label="Anything worth knowing? (optional)"
            value={comment}
            onChangeText={setComment}
            maxLength={MAX_RATING_COMMENT}
            multiline
            placeholder="Go early, it fills up by 11"
          />
          <Text variant="overline" tone="secondary">
            Who sees it
          </Text>
          <ChipGroup
            options={WHO}
            selected={[audience]}
            multiple={false}
            accessibilityLabel="Who sees your rating"
            onChange={(v) => v[0] && setAudience(v[0])}
          />
          <Text variant="caption" tone="secondary">
            {audience === 'everyone'
              ? 'People you do not know see “A Hangoutz user”: no name, no picture, no link to you.'
              : 'Only your friends see it.'}
          </Text>
          <View style={styles.row}>
            <PillButton
              label="Save"
              accessibilityLabel="Save your rating"
              variant="signal"
              size="sm"
              loading={busy}
              onPress={() =>
                void run(
                  () => actions.save({ rating, comment: comment.trim() || null, audience }),
                  'Saved. Thanks for that',
                )
              }
            />
            {mine ? (
              <PillButton
                label="Cancel"
                variant="ghost"
                size="sm"
                onPress={() => setEditing(false)}
              />
            ) : null}
          </View>
        </>
      ) : null}
    </View>
  );
}

/** What people who have been say. Strangers never have a name here, and nobody can reply. */
export function Reviews({ placeId }: { placeId: string }) {
  const place = { placeId };
  const reviews = useReviews(place);
  const signal = useExploreFacts().signals.data?.get(placeId);
  const friends = useFriends();
  const [all, setAll] = useState(false);
  const others = (reviews.data ?? []).filter((r) => !r.mine);
  if (!reviews.data) return null;
  return (
    <Card variant="paper" contentStyle={styles.gap}>
      <Text variant="h3" accessibilityRole="header">
        People who have been
      </Text>
      {signal?.average != null ? (
        <Text>{`${signal.average.toFixed(1)} out of 5, from ${signal.people} people on Hangoutz`}</Text>
      ) : (
        <Text tone="secondary">
          Not enough ratings yet. An average shows once five people have rated it.
        </Text>
      )}
      {(all ? others : others.slice(0, 4)).map((r) => (
        <Review
          key={r.id}
          r={r}
          place={place}
          who={friends.data?.friends.find((f) => f.id === r.friendId)?.displayName ?? null}
        />
      ))}
      {!all && others.length > 4 ? (
        <PillButton
          label={`Show all ${others.length}`}
          size="sm"
          variant="ghost"
          onPress={() => setAll(true)}
        />
      ) : null}
    </Card>
  );
}

function Review({ r, place, who }: { r: PlaceReview; place: PlaceRef; who: string | null }) {
  const toast = useToast();
  const actions = useRatingActions(place);
  const [reporting, setReporting] = useState(false);
  const name = who ?? (r.friendId ? 'A friend' : 'A Hangoutz user');
  const run = (what: Promise<unknown>, done: string) =>
    void what.then(
      () => toast(done),
      (e: unknown) => toast(errorMessage(e)),
    );
  const month = new Date(`${r.month}T00:00:00Z`).toLocaleString('en-GB', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
  return (
    <View style={styles.review}>
      <View style={styles.row}>
        <Text variant="bodyStrong">{name}</Text>
        <Stars value={r.rating} />
        <Text variant="caption" tone="secondary">
          {month}
        </Text>
      </View>
      {r.comment ? <Quote>{r.comment}</Quote> : null}
      {r.comment ? (
        reporting ? (
          <View style={styles.row}>
            {RATING_REPORT_REASONS.map((x) => (
              <PillButton
                key={x.value}
                label={x.label}
                size="sm"
                variant="ink"
                onPress={() => {
                  setReporting(false);
                  run(actions.report(r.id, x.value), 'Reported. They are not told who did it.');
                }}
              />
            ))}
            {r.friendId ? null : (
              <PillButton
                label="Hide everything they say"
                size="sm"
                variant="ghost"
                onPress={() => run(actions.muteAuthor(r.id), 'You will not see their comments')}
              />
            )}
            <PillButton
              label="Cancel"
              size="sm"
              variant="ghost"
              onPress={() => setReporting(false)}
            />
          </View>
        ) : (
          <PillButton
            label="Report"
            accessibilityLabel={`Report or hide the comment by ${name}`}
            size="sm"
            variant="ghost"
            iconLeft={Flag}
            style={styles.start}
            onPress={() => setReporting(true)}
          />
        )
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: space.sm },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.xs },
  stars: { flexDirection: 'row', alignItems: 'center' },
  star: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  review: { gap: space.xs, paddingTop: space.xs },
  start: { alignSelf: 'flex-start' },
});
