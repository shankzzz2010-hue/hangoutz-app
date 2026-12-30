import { aiPlanner } from '@kaki/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import { Platform, Share, StyleSheet, View } from 'react-native';

import {
  Ban,
  Card,
  ChipGroup,
  Download,
  Eye,
  Lock,
  MapPin,
  MessageCircle,
  PillButton,
  Screen,
  ScreenHeader,
  Shield,
  Text,
  useToast,
  type LucideIcon,
} from '@/components';
import { errorMessage } from '@/components/QueryState';
import { useAuth } from '@/features/auth/AuthProvider';
import {
  backend,
  effectiveListingVisibility,
  type HeartsVisibility,
  type ListingVisibility,
} from '@/lib/backend';
import { useMeetingArea, useUpdateProfile } from '@/lib/queries';
import { palette, space } from '@/theme';

const PROMISES: { icon: LucideIcon; title: string; body: string }[] = [
  {
    icon: MapPin,
    title: 'Your exact location never leaves your phone',
    body: '“Near me” and “Use where I am now” ask for your location once, sort places on your phone, and forget it when you close the app. When you plan a day “near me”, it only fills in the name of your nearest MRT station, which you can see and change. The exact spot is never sent to us, never stored, and never tracked in the background. There is no live location sharing and no check-ins.',
  },
  {
    icon: Eye,
    title: 'A plan is a place, not you',
    body: 'A plan stores a place, a time and votes. A pin you drop is part of the plan, so everyone in it sees that spot. It does not store where anyone is. The map shows places, never people.',
  },
  {
    icon: Lock,
    title: 'Nothing about you is public',
    body: 'There are no public profiles. People can find you only by typing your exact username. Your hearts are visible to accepted friends, or to no one. Blocked people cannot find or message you.',
  },
  {
    icon: MessageCircle,
    title: 'Chats stay with the people in them, and they expire',
    body: 'Only friends can message each other, and groups are made from friends. A plan’s chat holds its organiser and those of their friends who said yes. Nobody else can read a chat. Messages are deleted after 90 days. We do not read chats: staff see a message only when someone reports it. Chats are encrypted in transit and at rest but not end-to-end, so never send passwords or anything you would not want a moderator to see.',
  },
  {
    icon: Shield,
    title: 'No ads, no trackers, no selling',
    body: 'We have no advertising or tracking code, and we never sell or share your data. Crash reports contain no names, emails or messages.',
  },
];

const WHO_SEES: [string, string][] = [
  ['Your username and name', 'People who search your exact username'],
  ['Your hearts and visits', 'Accepted friends, or only you'],
  ['Your interests', 'Accepted friends'],
  ['Your birth year', 'Only you. Others only ever get your age group (13–17 or 18+)'],
  ['Your gender and the part of Singapore you live in, if you say', 'Only you'],
  ['What you mark “Not for me”', 'Only you. In a group, nobody is told who disliked what'],
  [
    'Your rating and comment on a place',
    'Friends. If you choose Everyone, people you do not know see “A Hangoutz user”: no name, no picture, no link to you',
  ],
  ['Your drafts of plans', 'Only you'],
  ['Places you tell us about', 'Our team. Your name only if you ask us to show it'],
  [
    'A plan you share with everyone',
    'Anyone signed in, as a copy with no name, friends, start or date',
  ],
  ['Your close friends list', 'Only you. Nobody is told they were added or removed'],
  [
    'A plan you send as a message',
    'The friends you chose. They see how many are in, not who, and never who else you asked. Each one who says yes joins the plan and sees the others in it',
  ],
  ['Your messages', 'The people in that chat'],
  ['Plans you are in', 'The people in the plan'],
  ['Your answer and first name', 'People with that plan’s link'],
  ['Your email', 'Only you (used to sign in)'],
  ['Your location', 'No one, not even us'],
  [
    'Your area for meeting up, if you add one',
    'No one sees it as yours. It is used only when at least two friends in a group added theirs',
  ],
  ['Listings you save or are interested in', 'Friends, if you allow it (off by default under 18)'],
  ['What you register or apply for, and your tracker notes', 'Only you'],
];

const AREAS = aiPlanner.TOWNS.map((a) => ({ value: a, label: a }));

const VISIBILITY = [
  { value: 'friends' as const, label: 'Friends' },
  { value: 'private' as const, label: 'Only me' },
];

/** Plain-language answers to "are you tracking me?" plus every privacy control in one place. */
export default function PrivacyCentre() {
  const toast = useToast();
  const { profile } = useAuth();
  const update = useUpdateProfile();
  const [exporting, setExporting] = useState(false);
  const [picking, setPicking] = useState(false);
  const meeting = useMeetingArea();

  async function exportData() {
    setExporting(true);
    try {
      const json = JSON.stringify(await backend.privacy.exportMyData(), null, 2);
      if (Platform.OS === 'web' && typeof document !== 'undefined') {
        const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
        const a = document.createElement('a');
        a.href = url;
        a.download = 'hangoutz-my-data.json';
        a.click();
        URL.revokeObjectURL(url);
        toast('Your data was downloaded');
      } else {
        await Share.share({ title: 'My Hangoutz data', message: json });
      }
    } catch (e) {
      toast(errorMessage(e));
    } finally {
      setExporting(false);
    }
  }

  return (
    <Screen>
      <ScreenHeader title="Privacy centre" overline={['Your data']} fallback="/profile" />
      <View style={styles.stack}>
        <Card variant="ink" contentStyle={styles.gap}>
          <Text variant="h3" accessibilityRole="header">
            How we keep you private
          </Text>
          {PROMISES.map((p) => (
            <View key={p.title} style={styles.promise}>
              <p.icon size={20} color={palette.signalOnDark} strokeWidth={1.75} />
              <View style={styles.flex}>
                <Text variant="bodyStrong">{p.title}</Text>
                <Text tone="secondary">{p.body}</Text>
              </View>
            </View>
          ))}
        </Card>

        <Card variant="paper" contentStyle={styles.gapSm}>
          <Text variant="h3" accessibilityRole="header">
            Who sees what
          </Text>
          {WHO_SEES.map(([what, who]) => (
            <View
              key={what}
              style={styles.tableRow}
              accessible
              accessibilityLabel={`${what}: ${who}`}
            >
              <Text variant="bodyStrong" style={styles.flex}>
                {what}
              </Text>
              <Text tone="secondary" style={styles.flex}>
                {who}
              </Text>
            </View>
          ))}
          <Text variant="caption" tone="secondary">
            These rules are enforced by the database itself (row level security), not just by the
            app, so they hold even if someone builds their own app against our servers.
          </Text>
        </Card>

        <Card variant="paper" contentStyle={styles.gap}>
          <Text variant="h3" accessibilityRole="header">
            Your controls
          </Text>
          {profile ? (
            <>
              <Text variant="overline" tone="secondary">
                Who sees my hearts
              </Text>
              <ChipGroup
                options={VISIBILITY}
                selected={[profile.heartsVisibility]}
                multiple={false}
                accessibilityLabel="Who sees my hearts"
                onChange={(v) => {
                  const next = v[0] as HeartsVisibility | undefined;
                  if (!next || next === profile.heartsVisibility) return;
                  update.mutate(
                    { heartsVisibility: next },
                    { onError: (e) => toast(errorMessage(e)) },
                  );
                }}
              />
              <Text variant="overline" tone="secondary">
                Who sees listings I save or am interested in
              </Text>
              <ChipGroup
                options={VISIBILITY}
                selected={[effectiveListingVisibility(profile)]}
                multiple={false}
                accessibilityLabel="Who sees listings I save or am interested in"
                onChange={(v) => {
                  const next = v[0] as ListingVisibility | undefined;
                  if (!next || next === effectiveListingVisibility(profile)) return;
                  update.mutate(
                    { listingVisibility: next },
                    { onError: (e) => toast(errorMessage(e)) },
                  );
                }}
              />
              <Text variant="caption" tone="secondary">
                {profile.listingVisibility === null
                  ? profile.ageBand === 'adult'
                    ? 'Default for adults: your friends see what you saved or are interested in. Registrations, applications and notes are never shared.'
                    : 'Default for under-18s, and anyone who has not added a birth year: no one sees it until you choose Friends. Registrations, applications and notes are never shared.'
                  : 'Registrations, applications and notes are never shared, whatever you choose here.'}
              </Text>
            </>
          ) : null}
          <Text variant="overline" tone="secondary">
            My area for meeting halfway
          </Text>
          <Text variant="caption" tone="secondary">
            {`Off unless you turn it on. Choose a part of Singapore, never an address, and the planner can suggest a fair place to meet for a group. ${meeting.area ? `Yours is ${meeting.area}.` : 'You have not added one.'}`}
          </Text>
          <View style={styles.row}>
            <PillButton
              label={
                picking ? 'Close the list' : meeting.area ? 'Change my area' : 'Choose my area'
              }
              variant="ghost"
              size="sm"
              onPress={() => setPicking((p) => !p)}
            />
            {meeting.area ? (
              <PillButton
                label="Remove my area"
                variant="ghost"
                size="sm"
                onPress={() => meeting.set.mutate(null, { onError: (e) => toast(errorMessage(e)) })}
              />
            ) : null}
          </View>
          {picking ? (
            <ChipGroup
              options={AREAS}
              selected={meeting.area ? [meeting.area] : []}
              multiple={false}
              wrap
              accessibilityLabel="My area for meeting halfway"
              onChange={(v) => {
                if (!v[0]) return;
                meeting.set.mutate(v[0], { onError: (e) => toast(errorMessage(e)) });
                setPicking(false);
              }}
            />
          ) : null}
          <View style={styles.row}>
            <PillButton
              label="Download my data"
              variant="ink"
              size="sm"
              iconLeft={Download}
              loading={exporting}
              onPress={() => void exportData()}
            />
            <PillButton
              label="Blocked people"
              variant="ghost"
              size="sm"
              iconLeft={Ban}
              onPress={() => router.push('/settings/blocked')}
            />
          </View>
          <Text variant="caption" tone="secondary">
            Delete your account from the Profile tab: it erases your profile, hearts, friends,
            groups, messages and the plans you made, straight away.
          </Text>
        </Card>

        <PillButton
          label="Read the full Privacy Policy"
          variant="ghost"
          iconLeft={Shield}
          onPress={() => router.push('/legal/privacy')}
          style={styles.start}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space.sm },
  gap: { gap: space.md },
  gapSm: { gap: space.xs },
  flex: { flex: 1 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  start: { alignSelf: 'flex-start' },
  promise: { flexDirection: 'row', gap: space.sm, alignItems: 'flex-start' },
  tableRow: {
    flexDirection: 'row',
    gap: space.sm,
    paddingVertical: space.xs,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: palette.lineLight,
  },
});
