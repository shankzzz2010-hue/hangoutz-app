import { ShareButton } from '@/features/social/ShareSheet';
import { PARTICIPATION_LABELS, type PlaceCategory, type ResponseValue } from '@kaki/shared';
import { router } from 'expo-router';
import {
  ArrowLeft,
  ArrowRight,
  CloudRain,
  Heart,
  Link,
  Lock,
  Moon,
  Plus,
  Share2,
  Wallet,
} from '@/components/icons';
import { useMemo, useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import {
  BottomSheet,
  CalendarButton,
  CategoryCard,
  DeadlineBadge,
  MapCard,
  OpportunityCard,
  OrganisationCard,
  ProjectCard,
  RegistrationStatus,
  SearchBar,
  TYPE_ICON,
  BentoGrid,
  BentoItem,
  CATEGORY_ICON,
  CATEGORY_LABEL,
  Card,
  ChipGroup,
  EmptyState,
  FadeUp,
  FriendStack,
  HeartButton,
  IconBadge,
  InlineGlyphHeadline,
  LabelChipHeadline,
  LiveBadge,
  Logo,
  Overline,
  PillButton,
  PlaceCard,
  Screen,
  Skeleton,
  StatusTicker,
  StepChart,
  Text,
  useToast,
} from '@/components';
import { contrastRatio, palette, space, typography, type TypeVariant } from '@/theme';

import { InOrOut } from '@/features/plans/InOrOut';
import type { PlanResponse } from '@/lib/backend';

import { photos, sampleFriends, sampleListings, samplePlaces } from './sampleData';

function Section({
  n,
  title,
  note,
  children,
}: {
  n: string;
  title: string;
  note?: string;
  children: ReactNode;
}) {
  return (
    <View style={styles.section}>
      <View style={{ gap: 4 }}>
        <Overline parts={[n]} />
        <Text variant="h2">{title}</Text>
        {note ? (
          <Text variant="caption" tone="secondary">
            {note}
          </Text>
        ) : null}
      </View>
      {children}
    </View>
  );
}

const FILTERS = [
  { value: 'under_10', label: 'Under $10', icon: Wallet },
  { value: 'free', label: 'Free' },
  { value: 'rainy_day', label: 'Rainy day', icon: CloudRain },
  { value: 'supper', label: 'Supper', icon: Moon },
  { value: 'hidden_gem', label: 'Hidden gem' },
  { value: 'near_campus', label: 'Near campus' },
  { value: 'hawker', label: 'Hawker' },
] as const;
type Filter = (typeof FILTERS)[number]['value'];

const SWATCHES: { name: string; hex: string; text: string }[] = [
  { name: 'ink', hex: palette.ink, text: palette.white },
  { name: 'ink-2', hex: palette.ink2, text: palette.white },
  { name: 'ink-3', hex: palette.ink3, text: palette.white },
  { name: 'paper', hex: palette.paper, text: palette.ink },
  { name: 'paper-2', hex: palette.paper2, text: palette.ink },
  { name: 'white', hex: palette.white, text: palette.ink },
  { name: 'signal', hex: palette.signal, text: palette.white },
  { name: 'signal-deep', hex: palette.signalDeep, text: palette.white },
  { name: 'signalText', hex: palette.signalText, text: palette.white },
  { name: 'signalOnDark', hex: palette.signalOnDark, text: palette.ink },
  { name: 'muted', hex: palette.muted, text: palette.ink },
  { name: 'muted-ink', hex: palette.mutedInk, text: palette.white },
  { name: 'canvas', hex: palette.canvas, text: palette.white },
  { name: 'success', hex: palette.success, text: palette.ink },
];

const TYPE_SAMPLES: [TypeVariant, string][] = [
  ['display', 'Where we going'],
  ['h1', 'Saturday hangout'],
  ['h2', 'Your friends want to go'],
  ['h3', 'SAMPLE · Kopi Corner'],
  ['body', 'Find what your friends already want to do.'],
  ['bodyStrong', 'Lock the winner'],
  ['caption', 'Clementi · EW23 4 min · $'],
  ['overline', 'Plan · Sat 14 Dec · 2:00 PM'],
  ['data', '4 / 6 voted'],
];

const SAMPLE_STEPS = [
  { x: 0, y: 0 },
  { x: 0.08, y: 0 },
  { x: 0.08, y: 1 },
  { x: 0.3, y: 1 },
  { x: 0.3, y: 2 },
  { x: 0.47, y: 2 },
  { x: 0.47, y: 3 },
  { x: 0.55, y: 3 },
];

const SAMPLE_RESPONSES: PlanResponse[] = [
  { name: 'Aisha', value: 'yes', at: '2026-12-10T13:00:00Z', isMe: false, isGuest: false },
  { name: 'Marcus', value: 'yes', at: '2026-12-10T15:00:00Z', isMe: false, isGuest: true },
  { name: 'Wei Ling', value: 'no', at: '2026-12-10T16:00:00Z', isMe: false, isGuest: false },
];

export function DesignShowcase() {
  const toast = useToast();
  const [now] = useState(() => Date.now());
  const listings = useMemo(() => sampleListings(now), [now]);
  const [search, setSearch] = useState('');
  const [sheet, setSheet] = useState(false);
  const [filters, setFilters] = useState<Filter[]>(['under_10', 'rainy_day']);
  const [area, setArea] = useState<string[]>(['clementi']);
  const [answer, setAnswer] = useState<ResponseValue | null>(null);
  const [hearts, setHearts] = useState<Record<string, boolean>>({ p2: true });
  const [failHeart, setFailHeart] = useState(false);

  const toggleHeart = (id: string) => (next: boolean) => setHearts((h) => ({ ...h, [id]: next }));

  return (
    <Screen>
      <View style={{ gap: space.xxxl }}>
        {/* ---------- Header ---------- */}
        <View style={{ gap: space.md }}>
          <View style={styles.row}>
            <PillButton
              label="Back"
              size="sm"
              variant="ghost"
              iconLeft={ArrowLeft}
              onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
            />
            <Overline parts={['Dev only', 'v0.1']} />
          </View>
          <Logo size={36} />
          <Text variant="display">Design system</Text>
          <Text variant="body" tone="secondary">
            Every component in every variant. Compare against the reference before building
            features. Spec section 5 and 6.
          </Text>
        </View>

        {/* ---------- Reference composition ---------- */}
        <Section
          n="00"
          title="Bento composition"
          note="How a screen should feel: dark hero, paper content, one red accent."
        >
          <BentoGrid>
            <BentoItem span={2}>
              <FadeUp index={0}>
                <LabelChipHeadline
                  words={['Where', 'We', 'Going']}
                  source={photos.street}
                  height={380}
                >
                  <Text variant="bodyStrong">Find what your friends already want to do.</Text>
                  <PillButton
                    label="Get started"
                    variant="signal"
                    size="lg"
                    iconRight={ArrowRight}
                  />
                </LabelChipHeadline>
              </FadeUp>
            </BentoItem>
            <BentoItem span={2}>
              <FadeUp index={1}>
                <Card variant="paper" contentStyle={{ gap: space.lg }}>
                  <Overline parts={['Plans', 'Sat 14 Dec 2:00 PM']} />
                  <InlineGlyphHeadline
                    text="Find the spot {arrow} and go again {loop}"
                    variant="display"
                  />
                  <View style={styles.wrapRow}>
                    <PillButton label="Heart" size="sm" />
                    <PillButton label="Plan" size="sm" />
                    <PillButton label="Vote" size="sm" />
                  </View>
                </Card>
              </FadeUp>
            </BentoItem>
            <BentoItem aspectRatio={1}>
              <FadeUp index={2} style={{ flex: 1 }}>
                <Card variant="ink" style={{ flex: 1 }} contentStyle={styles.center}>
                  <Logo size={34} />
                </Card>
              </FadeUp>
            </BentoItem>
            <BentoItem aspectRatio={1}>
              <FadeUp index={3} style={{ flex: 1 }}>
                <Card
                  variant="photo"
                  source={photos.hawker}
                  rimLight="right"
                  style={{ flex: 1 }}
                  padding={space.md}
                >
                  <View style={{ gap: 6 }}>
                    <IconBadge icon={CATEGORY_ICON.hawker} label="Hawker" />
                    <Text variant="h3">Supper run</Text>
                  </View>
                </Card>
              </FadeUp>
            </BentoItem>
            <BentoItem span={2}>
              <FadeUp index={4}>
                <StatusTicker
                  title="Plans in progress"
                  caption="+2 in since 09:00"
                  progress={0.66}
                  centerLabel="3"
                />
              </FadeUp>
            </BentoItem>
            <BentoItem span={2}>
              <FadeUp index={5}>
                <StepChart
                  points={SAMPLE_STEPS}
                  nowX={0.55}
                  label="Who’s in · Saturday hangout"
                  readout="3 people in · 11h left"
                  startLabel="Thu 9:00 PM"
                  endLabel="Closes Fri 9:00 PM"
                  accessory={<LiveBadge glowing />}
                />
              </FadeUp>
            </BentoItem>
          </BentoGrid>
        </Section>

        {/* ---------- Tokens ---------- */}
        <Section
          n="01"
          title="Colour"
          note="Red is the only accent. Ratios: vs ink / vs paper. AA text needs 4.5."
        >
          <BentoGrid>
            {SWATCHES.map((s) => (
              <BentoItem key={s.name}>
                <View style={[styles.swatch, { backgroundColor: s.hex }]}>
                  <Text variant="bodyStrong" style={{ color: s.text }}>
                    {s.name}
                  </Text>
                  <Text variant="caption" style={{ color: s.text }}>
                    {s.hex} · {contrastRatio(s.hex, palette.ink).toFixed(1)} /{' '}
                    {contrastRatio(s.hex, palette.paper).toFixed(1)}
                  </Text>
                </View>
              </BentoItem>
            ))}
          </BentoGrid>
        </Section>

        <Section n="02" title="Type" note="Inter Tight 600–700 for headlines, Inter for body.">
          <Card variant="paper" contentStyle={{ gap: space.md }}>
            {TYPE_SAMPLES.map(([v, sample]) => (
              <View key={v} style={{ gap: 2 }}>
                <Text variant="caption" tone="secondary">
                  {v} · {typography[v].fontSize}/{typography[v].lineHeight}
                </Text>
                <Text variant={v}>{sample}</Text>
              </View>
            ))}
          </Card>
        </Section>

        {/* ---------- Components ---------- */}
        <Section n="03" title="PillButton">
          <Card variant="paper" contentStyle={{ gap: space.md }}>
            <View style={styles.wrapRow}>
              <PillButton label="Track" />
              <PillButton label="Monitor" />
              <PillButton label="Verify" />
            </View>
            <View style={styles.wrapRow}>
              <PillButton label="Create & share" variant="signal" iconLeft={Share2} />
              <PillButton label="Ghost" variant="ghost" />
            </View>
            <View style={styles.wrapRow}>
              <PillButton label="Small" size="sm" />
              <PillButton label="Medium" size="md" />
              <PillButton label="Large" size="lg" />
            </View>
            <View style={styles.wrapRow}>
              <PillButton label="Loading" loading />
              <PillButton label="Disabled" disabled />
            </View>
            <PillButton label="New plan" fullWidth size="lg" iconLeft={Plus} />
          </Card>
          <Card variant="ink" contentStyle={{ gap: space.md }}>
            <View style={styles.wrapRow}>
              <PillButton label="Lock winner" variant="signal" iconLeft={Lock} />
              <PillButton label="Copy link" variant="paper" iconLeft={Link} />
              <PillButton label="Later" variant="ghost" />
            </View>
          </Card>
        </Section>

        <Section
          n="04"
          title="ChipGroup"
          note="Multi-select filters on light; single-select on dark."
        >
          <ChipGroup
            options={FILTERS}
            selected={filters}
            onChange={setFilters}
            bleed
            accessibilityLabel="Filters"
          />
          <Card variant="ink">
            <ChipGroup
              multiple={false}
              options={[
                { value: 'clementi', label: 'Clementi' },
                { value: 'jurong-east', label: 'Jurong East' },
                { value: 'buona-vista', label: 'Buona Vista' },
                { value: 'bukit-batok', label: 'Bukit Batok' },
              ]}
              selected={area}
              onChange={setArea}
              accessibilityLabel="Area"
            />
          </Card>
        </Section>

        <Section n="05" title="Card">
          <BentoGrid>
            <BentoItem aspectRatio={1}>
              <Card variant="paper" style={{ flex: 1 }}>
                <Overline parts={['paper']} />
                <Text variant="h3">Headline card</Text>
              </Card>
            </BentoItem>
            <BentoItem aspectRatio={1}>
              <Card variant="ink" style={{ flex: 1 }}>
                <Overline parts={['ink']} />
                <Text variant="h3">Dark card</Text>
              </Card>
            </BentoItem>
            <BentoItem aspectRatio={1}>
              <Card
                variant="signal"
                style={{ flex: 1 }}
                onPress={() => toast('Pressed')}
                accessibilityLabel="Signal card"
              >
                <Overline parts={['signal']} />
                <Text variant="h3">Locked pick</Text>
              </Card>
            </BentoItem>
            <BentoItem aspectRatio={1}>
              <Card variant="photo" source={photos.cafe} rimLight="left" style={{ flex: 1 }}>
                <Overline parts={['photo + rim']} />
                <Text variant="h3">Rainy day</Text>
              </Card>
            </BentoItem>
            <BentoItem span={2}>
              <Card variant="ink" glow contentStyle={styles.rowBetween}>
                <Text variant="h3">Glow (live only)</Text>
                <LiveBadge />
              </Card>
            </BentoItem>
          </BentoGrid>
        </Section>

        <Section n="06" title="Headlines">
          <Card variant="paper">
            <InlineGlyphHeadline text="Moving plans {arrow} and back {loop} again" />
          </Card>
          <Card variant="ink">
            <InlineGlyphHeadline text="Your friends {plus} your places" variant="h2" />
          </Card>
          <LabelChipHeadline
            words={['Critical', 'Supper', 'Run']}
            variant="h1"
            source={photos.park}
            height={260}
            rimLight="top"
          />
        </Section>

        <Section n="07" title="LiveBadge · StatusTicker">
          <View style={styles.wrapRow}>
            <LiveBadge />
            <LiveBadge label="Voting" />
          </View>
          <StatusTicker
            title="Saturday hangout"
            caption="4 of 6 answered · closes 8 PM"
            progress={0.66}
            variant="ink"
          />
          <StatusTicker title="Nobody yet" caption="Share the link to get answers" progress={0} />
        </Section>

        <Section
          n="08"
          title="StepChart"
          note="Starts at 0, one straight step per yes. Nothing smoothed or invented."
        >
          <StepChart
            points={SAMPLE_STEPS}
            nowX={0.55}
            label="Supper plan"
            readout="3 people in · 11h left"
            startLabel="Thu 9:00 PM"
            endLabel="Closes Fri 9:00 PM"
            height={180}
          />
          <StepChart
            points={[
              { x: 0, y: 0 },
              { x: 0.1, y: 0 },
            ]}
            nowX={0.1}
            label="Just created"
            readout="0 people in · 22h left"
            startLabel="Fri 7:00 PM"
            endLabel="Closes Sat 7:00 PM"
            height={150}
          />
        </Section>

        <Section
          n="10"
          title="HeartButton · FriendStack"
          note="Toggle 'fail' to see optimistic rollback."
        >
          <Card variant="paper" contentStyle={{ gap: space.md }}>
            <View style={styles.rowBetween}>
              <View style={styles.wrapRow}>
                <HeartButton
                  hearted={!!hearts.demo}
                  onToggle={toggleHeart('demo')}
                  subject="demo"
                />
                <HeartButton
                  hearted={!!hearts.fail}
                  subject="failing demo"
                  onToggle={(next) => {
                    if (!failHeart) {
                      setHearts((h) => ({ ...h, fail: next }));
                      return;
                    }
                    return new Promise((_, reject) =>
                      setTimeout(() => reject(new Error('offline')), 700),
                    );
                  }}
                  onError={() => toast("Couldn't save. Rolled back.", { icon: Heart })}
                />
              </View>
              <PillButton
                label={failHeart ? 'Fail: on' : 'Fail: off'}
                size="sm"
                variant={failHeart ? 'signal' : 'ghost'}
                onPress={() => setFailHeart((f) => !f)}
              />
            </View>
            <FriendStack friends={sampleFriends.slice(0, 1)} />
            <FriendStack friends={sampleFriends.slice(0, 2)} />
            <FriendStack friends={sampleFriends} total={7} />
          </Card>
          <Card variant="ink" contentStyle={{ gap: space.md }}>
            <FriendStack friends={sampleFriends.slice(0, 3)} total={3} suffix="want to go" />
          </Card>
        </Section>

        <Section n="11" title="PlaceCard">
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={{ marginHorizontal: -20 }}
            contentContainerStyle={styles.carousel}
          >
            {samplePlaces.map((p, i) => (
              <PlaceCard
                key={p.id}
                place={p}
                width={240}
                hearted={!!hearts[p.id]}
                onToggleHeart={toggleHeart(p.id)}
                friends={i === 2 ? [] : sampleFriends.slice(0, 3 - i)}
                friendsTotal={i === 0 ? 4 : undefined}
                onPress={() => toast(p.name)}
              />
            ))}
          </ScrollView>
        </Section>

        <Section n="12" title="InOrOut" note="Yes or no. Tap again to change your mind.">
          <Card variant="paper">
            <InOrOut value={answer} responses={SAMPLE_RESPONSES} onChange={(v) => setAnswer(v)} />
          </Card>
        </Section>

        <Section n="13" title="Overline · IconBadge">
          <Card variant="paper" contentStyle={{ gap: space.md }}>
            <Overline parts={['Plan', 'Sat 14 Dec', '2:00 PM']} />
            <Overline parts={['Cafe', 'Clementi', 'EW23 Clementi 4 min walk']} tone="accent" />
            <View style={styles.wrapRow}>
              {(Object.keys(CATEGORY_ICON) as PlaceCategory[]).map((c) => (
                <IconBadge key={c} icon={CATEGORY_ICON[c]} label={CATEGORY_LABEL[c]} />
              ))}
            </View>
          </Card>
        </Section>

        <Section
          n="15"
          title="Listings (spec v2)"
          note="Each type leads with what matters to it: date, deadline, commitment or place. All SAMPLE."
        >
          <SearchBar value={search} onChangeText={setSearch} placeholder="Search everything" />
          <OpportunityCard
            item={listings.event}
            now={now}
            participation="link_opened"
            friends={sampleFriends.slice(0, 2)}
            friendsTotal={3}
            onPress={() => toast('Open listing')}
          />
          <OpportunityCard item={listings.programme} now={now} onPress={() => toast('Open')} />
          <OpportunityCard
            item={listings.volunteering}
            now={now}
            participation="applied"
            onPress={() => toast('Open')}
          />
          <OpportunityCard item={listings.place} now={now} onPress={() => toast('Open')} />
          <ProjectCard item={listings.project} onPress={() => toast('Open project')} />
          <OrganisationCard org={listings.org} onPress={() => toast('Open organisation')} />
          <View style={styles.wrapRow}>
            <View style={{ width: '48%' }}>
              <CategoryCard icon={TYPE_ICON.volunteering} label="Volunteering" count={12} />
            </View>
            <View style={{ width: '48%' }}>
              <CategoryCard
                icon={TYPE_ICON.project}
                label="Community projects"
                count={0}
                variant="ink"
              />
            </View>
          </View>
          <Card variant="paper" contentStyle={{ gap: space.sm }}>
            <Text variant="overline" tone="secondary">
              DeadlineBadge · RegistrationStatus
            </Text>
            <DeadlineBadge listing={listings.event} now={now} />
            <DeadlineBadge listing={listings.programme} now={now} showVerification />
            <DeadlineBadge listing={{ ...listings.event, status: 'cancelled' }} now={now} />
            <RegistrationStatus state="saved" />
            <RegistrationStatus state="link_opened" />
            <RegistrationStatus state="registered" />
            <View style={styles.wrapRow}>
              <CalendarButton
                title={listings.event.title}
                startsAt={listings.event.startsAt}
                size="sm"
              />
              <ShareButton
                title={listings.event.title}
                text="Want to go?"
                url="https://example.com/sample"
                size="sm"
              />
              <PillButton label="Open sheet" size="sm" onPress={() => setSheet(true)} />
            </View>
          </Card>
          <MapCard
            id="s-map"
            name="SAMPLE · Jurong Lake Gardens"
            address="Yuan Ching Road"
            lat={1.3405}
            lng={103.729}
            detail="Lakeside MRT · 10 min walk"
          />
          <BottomSheet visible={sheet} onClose={() => setSheet(false)} title="Your status">
            {(['saved', 'interested', 'registered', 'applied'] as const).map((st) => (
              <PillButton
                key={st}
                label={PARTICIPATION_LABELS[st]}
                variant="ghost"
                onPress={() => setSheet(false)}
              />
            ))}
          </BottomSheet>
        </Section>

        <Section n="14" title="EmptyState · Skeleton · Toast">
          <EmptyState
            headline="Find the spot {arrow} and go again {loop}"
            body="No plans yet. Start one and share the link."
            actionLabel="Start a plan"
            actionIcon={Plus}
            onAction={() => toast('Plan flow lands in Phase 4')}
          />
          <EmptyState
            variant="ink"
            headline="No friends {plus} yet"
            actionLabel="Find friends"
            onAction={() => toast('Phase 3')}
          />
          <Card variant="paper" contentStyle={{ gap: space.sm }}>
            <Skeleton height={120} radius={16} />
            <Skeleton width="70%" height={18} />
            <Skeleton width="40%" height={14} />
          </Card>
          <Card variant="ink" contentStyle={{ gap: space.sm }}>
            <Skeleton tone="dark" height={18} width="60%" />
            <Skeleton tone="dark" height={14} width="35%" />
          </Card>
          <PillButton label="Show toast" onPress={() => toast('Link copied', { icon: Link })} />
        </Section>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  section: { gap: space.md },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  wrapRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs, alignItems: 'center' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  swatch: {
    borderRadius: 14,
    padding: space.sm,
    minHeight: 72,
    justifyContent: 'flex-end',
    gap: 2,
  },
  carousel: { gap: 12, paddingHorizontal: 20 },
});
