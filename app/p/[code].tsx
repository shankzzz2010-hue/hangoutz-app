import { shareCodeSchema, type ResponseValue } from '@kaki/shared';
import type { GenerateMetadataFunction } from 'expo-server';
import { Link, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';

import {
  Card,
  CircleCheck,
  EmptyState,
  ErrorState,
  LiveBadge,
  LoadingCards,
  Logo,
  Navigation,
  Overline,
  PillButton,
  Screen,
  Smartphone,
  Text,
  TextField,
  useToast,
} from '@/components';
import { errorMessage } from '@/components/QueryState';
import { useAuth } from '@/features/auth/AuthProvider';
import { InOrOut } from '@/features/plans/InOrOut';
import { PlanChart } from '@/features/plans/PlanChart';
import { planWhen } from '@/features/plans/time';
import { Timeline } from '@/features/plans/Timeline';
import { backend, UserFacingError, type PlanAction, type PublicPlan } from '@/lib/backend';
import { APP_NAME, PUBLIC_WEB_URL, STORE_LINKS } from '@/lib/config';
import { getGuestName, getGuestToken, setGuestName } from '@/lib/guest';
import { usePublicPlan } from '@/lib/queries';
import { openInMaps } from '@/lib/share';
import { useNow } from '@/lib/useNow';
import { palette, space } from '@/theme';

/**
 * Link previews for WhatsApp / Telegram (spec 8.4). Runs on the server for every request,
 * so the preview shows the plan's real title and places. No user ids are ever included.
 */
export const generateMetadata: GenerateMetadataFunction = async (request, params) => {
  const code = String(params.code ?? '');
  const origin = PUBLIC_WEB_URL || (request ? new URL(request.url).origin : '');
  const image = { url: `${origin}/og-plan.png`, width: 1200, height: 630, alt: `${APP_NAME} plan` };
  const fallback = {
    title: `You’re invited · ${APP_NAME}`,
    description: 'Say if you’re in, or suggest a change. No app or sign-up needed.',
  };
  let plan: PublicPlan | null = null;
  if (shareCodeSchema.safeParse(code).success) {
    plan = await backend.public.getPlan(code, null).catch(() => null);
  }
  const title = plan ? `${plan.title} · ${APP_NAME}` : fallback.title;
  const description = plan
    ? `${planWhen(plan.startsAt).join(' · ')}. ${plan.stops
        .slice(0, 4)
        .map((s) => s.location.name.replace(/^SAMPLE · /, ''))
        .join(', then ')}. Are you in? Answer in 10 seconds, no app needed.`
    : fallback.description;
  return {
    title,
    description,
    robots: { index: false, follow: false },
    openGraph: {
      title,
      description,
      type: 'website',
      siteName: APP_NAME,
      url: `${origin}/p/${code}`,
      images: [image],
    },
    twitter: { card: 'summary_large_image', title, description, images: [image.url] },
  };
};

export default function VotePage() {
  const { code = '' } = useLocalSearchParams<{ code: string }>();
  const valid = shareCodeSchema.safeParse(code).success;
  const [token, setToken] = useState<string | null | undefined>(undefined);

  // The guest token only exists in the browser; read it after hydration.
  useEffect(() => {
    void getGuestToken(false).then((t) => setToken(t));
  }, []);

  const plan = usePublicPlan(code, token ?? null, valid && token !== undefined);

  return (
    <Screen edges={['top', 'bottom']} contentStyle={styles.page}>
      <View style={styles.brand}>
        <Logo size={22} />
      </View>
      {!valid ? (
        <EmptyState
          headline="That link {arrow} looks broken"
          body="Ask your friend to send it again."
        />
      ) : plan.isPending ? (
        <LoadingCards count={4} height={96} />
      ) : plan.error ? (
        <ErrorState error={plan.error} onRetry={() => void plan.refetch()} />
      ) : !plan.data ? (
        <EmptyState
          headline="Plan {arrow} not found"
          body="It may have been cancelled. Ask your friend for a new link."
        />
      ) : (
        <VoteBody
          plan={plan.data}
          code={code}
          token={token ?? null}
          onToken={setToken}
          refresh={() => plan.refetch()}
        />
      )}
    </Screen>
  );
}

function VoteBody({
  plan,
  code,
  token,
  onToken,
  refresh,
}: {
  plan: PublicPlan;
  code: string;
  token: string | null;
  onToken: (t: string) => void;
  refresh: () => Promise<unknown>;
}) {
  const toast = useToast();
  const { status, profile } = useAuth();
  const signedIn = status === 'ready';
  const [typed, setName] = useState<string | null>(null);
  const [remembered, setRemembered] = useState('');
  const now = useNow();
  const [answering, setAnswering] = useState<ResponseValue | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);

  // Remembered name from an earlier plan (spec 8.4: "Name input (remembered)").
  useEffect(() => {
    void getGuestName().then(setRemembered);
  }, []);
  const name = typed ?? plan.myName ?? (signedIn && profile ? profile.displayName : remembered);

  const open =
    plan.status === 'voting' && (!plan.voteDeadline || Date.parse(plan.voteDeadline) > now);
  const confirmed = plan.status === 'locked';
  const first = plan.stops[0] ?? null;
  const answered = plan.myResponse !== null;

  async function act(action: PlanAction) {
    const clean = name.trim();
    if (!clean) {
      setNameError('Add your name so friends know who answered');
      throw new UserFacingError('Add your name first');
    }
    if (clean.length > 30) {
      setNameError('Keep it under 30 characters');
      throw new UserFacingError('Keep your name under 30 characters');
    }
    setNameError(null);
    const t = signedIn ? null : (token ?? (await getGuestToken(true)));
    if (t && t !== token) onToken(t);
    if (!signedIn) await setGuestName(clean);
    const result = await backend.public.act({
      shareCode: code,
      guestToken: t,
      displayName: clean,
      action,
    });
    if (signedIn) {
      // Signed in: the plan is now on your Plans tab, with the full view.
      const id = await backend.plans.idForCode(code).catch(() => null);
      if (id) router.replace({ pathname: '/plan/[id]', params: { id } });
    }
    await refresh();
    return result;
  }

  async function respond(value: ResponseValue) {
    setAnswering(value);
    try {
      await act({ type: 'respond', value });
      toast(value === 'yes' ? 'You’re in. Thanks!' : 'Got it, you’re out.');
    } catch (e) {
      toast(errorMessage(e));
    } finally {
      setAnswering(null);
    }
  }

  return (
    <View style={styles.stack}>
      <View style={styles.gapSm}>
        <View style={styles.row}>
          <Overline parts={['Plan', ...planWhen(plan.startsAt)]} style={styles.flex} />
          {open ? <LiveBadge /> : null}
        </View>
        <Text variant="h1" accessibilityRole="header">
          {plan.title}
        </Text>
        <Text>
          {open
            ? `${plan.creatorName} is planning this. Say if you’re in, and suggest a change if something doesn’t work for you.`
            : confirmed
              ? `${plan.creatorName} confirmed the plan.`
              : 'Answers have closed for this plan.'}
        </Text>
      </View>

      {confirmed && first ? (
        <Card variant="signal" glow contentStyle={styles.gap}>
          <View style={styles.row}>
            <CircleCheck color={palette.white} size={26} />
            <Text variant="h2" tone="white" style={styles.flex}>
              {first.location.name}
            </Text>
          </View>
          {first.location.address ? (
            <Text tone="white" variant="caption">
              {first.location.address}
            </Text>
          ) : null}
          {first.location.lat != null && first.location.lng != null ? (
            <PillButton
              label="Open in Maps"
              variant="ink"
              iconLeft={Navigation}
              onPress={() =>
                openInMaps(first.location.name, first.location.lat!, first.location.lng!)
              }
              style={styles.start}
            />
          ) : null}
        </Card>
      ) : null}

      {open ? (
        <Card variant="paper" contentStyle={styles.gap}>
          {!signedIn ? (
            <TextField
              label="Your name"
              value={name}
              onChangeText={setName}
              maxLength={30}
              autoComplete="given-name"
              error={nameError}
              hint="Shown to the group next to your answer."
            />
          ) : null}
          <InOrOut
            value={plan.myResponse}
            responses={plan.responses}
            onChange={(v) => void respond(v)}
            busy={answering}
          />
        </Card>
      ) : null}

      {plan.status !== 'cancelled' ? (
        <PlanChart
          plan={{
            ...plan,
            yesTimes: plan.responses.filter((r) => r.value === 'yes').map((r) => r.at),
          }}
          now={now}
        />
      ) : null}

      <Timeline
        plan={plan}
        now={now}
        onSuggest={(suggestion) => act({ type: 'suggest', suggestion })}
        onVote={(suggestionId, agree) => act({ type: 'vote_suggestion', suggestionId, agree })}
      />

      {answered || !open ? <GetTheApp signedIn={signedIn} /> : null}

      <View style={styles.footer}>
        <Link href="/legal/privacy" style={styles.footerLink}>
          <Text variant="caption" tone="secondary">
            Privacy
          </Text>
        </Link>
        <Link href="/legal/terms" style={styles.footerLink}>
          <Text variant="caption" tone="secondary">
            Terms
          </Text>
        </Link>
      </View>
    </View>
  );
}

/** Soft CTA after voting (spec 1, step 6): hearts and votes follow you into the app. */
function GetTheApp({ signedIn }: { signedIn: boolean }) {
  if (signedIn) {
    return (
      <PillButton
        label="Back to my plans"
        variant="signal"
        onPress={() => router.replace('/plans')}
        fullWidth
      />
    );
  }
  const hasStores = !!(STORE_LINKS.ios || STORE_LINKS.android);
  return (
    <Card variant="ink" glow contentStyle={styles.gap}>
      <Smartphone color={palette.signalOnDark} size={26} strokeWidth={1.75} />
      <Text variant="h2">Keep your plans → Get {APP_NAME}</Text>
      <Text tone="secondary">
        Find things to do around your interests and start your own plans. Sign up in this browser
        and the answers you gave here come with you.
      </Text>
      {hasStores ? (
        <View style={styles.rowWrap}>
          {STORE_LINKS.ios ? (
            <PillButton
              label="App Store"
              variant="signal"
              onPress={() => void Linking.openURL(STORE_LINKS.ios)}
            />
          ) : null}
          {STORE_LINKS.android ? (
            <PillButton
              label="Google Play"
              variant="signal"
              onPress={() => void Linking.openURL(STORE_LINKS.android)}
            />
          ) : null}
        </View>
      ) : (
        <PillButton
          label="Sign up on the web"
          variant="signal"
          onPress={() => router.push('/welcome')}
          style={styles.start}
        />
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  page: { maxWidth: 560, width: '100%', alignSelf: 'center', paddingBottom: 40 },
  brand: { marginBottom: space.md },
  stack: { gap: space.sm },
  gap: { gap: space.sm },
  gapSm: { gap: space.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  rowWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  flex: { flex: 1 },
  start: { alignSelf: 'flex-start' },
  footer: { flexDirection: 'row', gap: space.md, marginTop: space.lg },
  footerLink: { paddingVertical: space.xs },
});
