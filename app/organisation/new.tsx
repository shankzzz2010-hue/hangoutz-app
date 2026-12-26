import {
  ORGANISATION_KIND_LABELS,
  REQUESTABLE_ORGANISATION_KINDS,
  organisationRequestSchema,
  type OrganisationKind,
} from '@kaki/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  Card,
  Checkbox,
  ChipGroup,
  PillButton,
  Screen,
  ScreenHeader,
  Text,
  TextField,
  useToast,
} from '@/components';
import { errorMessage } from '@/components/QueryState';
import { useRequestOrganisation } from '@/lib/queries';
import { space } from '@/theme';

const KINDS = REQUESTABLE_ORGANISATION_KINDS.map((k) => ({
  value: k,
  label: ORGANISATION_KIND_LABELS[k],
}));

/** Register an organisation for review. You become its owner (spec 5.5, ADR-038). */
export default function NewOrganisation() {
  const toast = useToast();
  const request = useRequestOrganisation();
  const [name, setName] = useState('');
  const [kind, setKind] = useState<OrganisationKind | null>(null);
  const [description, setDescription] = useState('');
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [area, setArea] = useState('');
  const [honest, setHonest] = useState(false);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);

  const parsed = organisationRequestSchema.safeParse({
    name,
    kind: kind ?? '',
    description,
    websiteUrl,
    area,
  });
  const problems: Record<string, string> = {};
  for (const i of parsed.error?.issues ?? []) problems[String(i.path[0])] ??= i.message;
  if (!kind) problems.kind = 'Pick one';
  if (!honest) problems.honest = 'Please confirm';
  const err = (k: string) => (tried ? (problems[k] ?? null) : null);

  async function send() {
    setTried(true);
    if (!parsed.success || Object.keys(problems).length) {
      toast('Check the highlighted fields');
      return;
    }
    setBusy(true);
    try {
      const { id } = await request(parsed.data);
      toast('Sent for review');
      router.replace({ pathname: '/organisation/[id]', params: { id } });
    } catch (e) {
      toast(errorMessage(e));
      setBusy(false);
    }
  }

  return (
    <Screen>
      <ScreenHeader title="Register an organisation" fallback="/organisation" />
      <Card variant="paper" contentStyle={styles.gap}>
        <TextField
          label="Name"
          value={name}
          onChangeText={setName}
          maxLength={120}
          placeholder="e.g. Bishan Beach Crew"
          error={err('name')}
        />
        <View style={styles.gapSm}>
          <Text variant="caption" tone="secondary">
            What kind of organisation?
          </Text>
          <ChipGroup
            options={KINDS}
            selected={kind ? [kind] : []}
            multiple={false}
            onChange={(v) => setKind((v[0] as OrganisationKind | undefined) ?? null)}
            accessibilityLabel="Kind of organisation"
          />
          {err('kind') ? (
            <Text variant="caption" tone="accent">
              {err('kind')}
            </Text>
          ) : null}
        </View>
        <TextField
          label="What does it do? (optional)"
          value={description}
          onChangeText={setDescription}
          multiline
          numberOfLines={4}
          maxLength={2000}
          error={err('description')}
        />
        <TextField
          label="Website or social page (optional)"
          value={websiteUrl}
          onChangeText={setWebsiteUrl}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          placeholder="https://"
          hint="Helps our team confirm it is yours."
          error={err('websiteUrl')}
        />
        <TextField
          label="Area (optional)"
          value={area}
          onChangeText={setArea}
          maxLength={80}
          placeholder="e.g. Bishan"
          error={err('area')}
        />
        <Checkbox
          label="I help run this organisation and can show it if asked"
          checked={honest}
          onChange={setHonest}
        />
        {err('honest') ? (
          <Text variant="caption" tone="accent">
            {err('honest')}
          </Text>
        ) : null}
        <Text variant="caption" tone="secondary">
          It stays hidden until our team reviews it. We may contact you through the website you give
          to confirm it is yours before marking it verified.
        </Text>
        <Text variant="caption" tone="secondary">
          Community Clubs are added by our team, so there is one page per club. If you run one,
          write to us from the Privacy centre and we will add you to its page.
        </Text>
        <PillButton label="Send for review" variant="signal" onPress={send} loading={busy} />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  gap: { gap: space.sm },
  gapSm: { gap: space.xs },
});
