import { HTTPS_URL_RE } from '@kaki/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  Card,
  Checkbox,
  PillButton,
  Screen,
  ScreenHeader,
  Text,
  TextField,
  Trash2,
  errorMessage,
  useToast,
} from '@/components';
import { placeArea } from '@/features/map/areas';
import { LocationField } from '@/features/plans/LocationField';
import type { MyFind, StopLocation } from '@/lib/backend';
import { useFindActions, useMyFinds } from '@/lib/queries';
import { space } from '@/theme';

const STATE: Record<MyFind['status'], string> = {
  waiting: 'Waiting for a look',
  approved: 'Live',
  skipped: 'Not used this time',
  expired: 'It was over before we got to it',
};

/** "Found something new?" (v4 section 3.6): name, place, link and one line. A person checks it. */
export default function Find() {
  const toast = useToast();
  const { send } = useFindActions();
  const [name, setName] = useState('');
  const [why, setWhy] = useState('');
  const [link, setLink] = useState('');
  const [where, setWhere] = useState<StopLocation | null>(null);
  const [credit, setCredit] = useState(false);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);

  // "example.com/x" is what people paste; the rest of the address is never in doubt.
  const typed = link.trim();
  const url = typed ? (/^https?:\/\//i.test(typed) ? typed.replace(/^http:/i, 'https:') : `https://${typed}`) : null; // prettier-ignore
  const problems = {
    name: name.trim().length < 2 ? 'What is it called?' : null,
    why: why.trim().length < 10 ? 'A few words on why it is worth going' : null,
    link:
      url && !(HTTPS_URL_RE.test(url) && url.includes('.'))
        ? 'That link does not look right'
        : null,
    where: !url && !where?.address ? 'Pick where it is, or add a link' : null,
  };
  const show = (k: keyof typeof problems) => (tried ? problems[k] : null);

  async function go() {
    setTried(true);
    if (Object.values(problems).some(Boolean)) return toast('Check the highlighted fields');
    setBusy(true);
    try {
      const pin =
        where?.lat != null && where.lng != null ? { lat: where.lat, lng: where.lng } : null;
      const at = pin && placeArea(pin.lat, pin.lng);
      await send({
        name: name.trim(),
        why: why.trim(),
        link: url,
        location: where?.name ?? null,
        address: where?.address ?? null,
        postalCode: where?.address?.match(/\b(\d{6})\b/)?.[1] ?? null,
        lat: pin?.lat ?? null,
        lng: pin?.lng ?? null,
        area: at?.area ?? null,
        region: at?.region ?? null,
        credit,
      });
      toast('Thank you. We will check it before it goes live.');
      setName('');
      setWhy('');
      setLink('');
      setWhere(null);
      setTried(false);
    } catch (e) {
      toast(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <ScreenHeader title="Found something new?" fallback="/ideas" />
      <View style={styles.stack}>
        <Text tone="secondary">
          A place, a workshop, a weekly thing nobody knows about. We check it, then it is in Explore
          for everyone.
        </Text>
        <Card variant="paper" contentStyle={styles.stack}>
          <TextField
            label="What is it called?"
            value={name}
            onChangeText={setName}
            maxLength={80}
            error={show('name')}
          />
          <TextField
            label="Why is it worth going?"
            value={why}
            onChangeText={setWhy}
            maxLength={160}
            placeholder="One line, in your own words"
            error={show('why')}
          />
          <LocationField value={where} onChange={setWhere} label="Where is it?" />
          {show('where') ? (
            <Text variant="caption" tone="accent">
              {show('where')}
            </Text>
          ) : null}
          <TextField
            label="Link"
            value={link}
            onChangeText={setLink}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            maxLength={500}
            hint="Their own website or page is best."
            error={show('link')}
          />
          <Checkbox
            label="Show my name on it when it goes live"
            checked={credit}
            onChange={setCredit}
          />
          <PillButton
            label="Send it in"
            variant="signal"
            onPress={() => void go()}
            loading={busy}
          />
        </Card>
        <Mine />
      </View>
    </Screen>
  );
}

function Mine() {
  const toast = useToast();
  const { withdraw } = useFindActions();
  const list = useMyFinds().data ?? [];
  if (!list.length) return null;
  return (
    <View style={styles.gap}>
      <Text variant="h3" accessibilityRole="header">
        Your finds
      </Text>
      {list.map((f) => (
        <Card key={f.id} variant="paper" contentStyle={styles.gap}>
          <Text variant="overline" tone="secondary">
            {STATE[f.status]}
          </Text>
          <Text variant="bodyStrong">{f.name}</Text>
          <Text tone="secondary">{f.why}</Text>
          {f.status === 'waiting' ? (
            <PillButton
              label="Take it back"
              accessibilityLabel={`Take it back: ${f.name}`}
              size="sm"
              variant="ghost"
              iconLeft={Trash2}
              style={styles.start}
              onPress={() => void withdraw(f.id).catch((e) => toast(errorMessage(e)))}
            />
          ) : f.status === 'approved' && (f.placeId ?? f.listingId) ? (
            <PillButton
              label="See it"
              accessibilityLabel={`See it: ${f.name}`}
              size="sm"
              variant="ghost"
              style={styles.start}
              onPress={() =>
                router.push(
                  f.placeId
                    ? { pathname: '/place/[id]', params: { id: f.placeId } }
                    : { pathname: '/listing/[id]', params: { id: f.listingId! } },
                )
              }
            />
          ) : null}
        </Card>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space.md },
  gap: { gap: space.xs },
  start: { alignSelf: 'flex-start' },
});
