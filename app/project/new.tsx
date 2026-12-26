import {
  CATEGORIES,
  MAX_PROJECT_ROLES,
  PROJECT_STAGE_LABELS,
  PROJECT_STAGES,
  projectSubmissionSchema,
  type CommitmentType,
  type ProjectStage,
} from '@kaki/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  Card,
  Checkbox,
  ChipGroup,
  PillButton,
  Plus,
  Screen,
  ScreenHeader,
  Text,
  TextField,
  Trash2,
  useToast,
} from '@/components';
import { errorMessage } from '@/components/QueryState';
import { planningAreaAt } from '@/features/map/areas';
import { LocationField } from '@/features/plans/LocationField';
import type { StopLocation } from '@/lib/backend';
import { useProjectActions } from '@/lib/queries';
import { space } from '@/theme';

const CATS = CATEGORIES.filter((c) => c.key !== 'study_spaces').map((c) => ({
  value: c.key,
  label: c.label,
}));
const STAGES = PROJECT_STAGES.filter((s) => s !== 'finished').map((s) => ({
  value: s,
  label: PROJECT_STAGE_LABELS[s],
}));
const COMMITMENTS: { value: CommitmentType; label: string }[] = [
  { value: 'one_off', label: 'One-off' },
  { value: 'recurring', label: 'Regular' },
  { value: 'ongoing', label: 'Ongoing' },
  { value: 'flexible', label: 'Flexible' },
];
const MODES = [
  { value: 'place', label: 'In person' },
  { value: 'online', label: 'Online' },
];
const AGES = [
  { value: 'any', label: 'All ages (13+)' },
  { value: '16', label: '16+' },
  { value: '18', label: '18+' },
];

type RoleDraft = {
  title: string;
  description: string;
  skills: string;
  commitment: string;
  slots: string;
};
const emptyRole = (): RoleDraft => ({
  title: '',
  description: '',
  skills: '',
  commitment: '',
  slots: '1',
});
const splitSkills = (s: string) =>
  s
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);

/**
 * Start a project (spec 2.3, journey C): what it is, the roles you need, and what accepted people
 * should do next. It waits for review like any listing, then people can apply in the app.
 */
export default function NewProject() {
  const toast = useToast();
  const { submit } = useProjectActions();
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<string | null>(null);
  const [description, setDescription] = useState('');
  const [mission, setMission] = useState('');
  const [organiser, setOrganiser] = useState('');
  const [stage, setStage] = useState<ProjectStage>('starting');
  const [mode, setMode] = useState<'place' | 'online'>('place');
  const [location, setLocation] = useState<StopLocation | null>(null);
  const [commitment, setCommitment] = useState<CommitmentType | null>(null);
  const [commitmentText, setCommitmentText] = useState('');
  const [age, setAge] = useState('any');
  const [infoUrl, setInfoUrl] = useState('');
  const [howToApply, setHowToApply] = useState('');
  const [nextSteps, setNextSteps] = useState('');
  const [roles, setRoles] = useState<RoleDraft[]>([emptyRole()]);
  const [honest, setHonest] = useState(false);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);

  const online = mode === 'online';
  const area =
    !online && location?.lat != null && location.lng != null
      ? (planningAreaAt(location.lat, location.lng)?.name ?? null)
      : null;
  const parsedRoles = roles.map((r) => ({
    title: r.title,
    description: r.description,
    skills: splitSkills(r.skills),
    commitment: r.commitment,
    slots: Number(r.slots) || 0,
  }));
  const input = {
    title,
    category: category ?? '',
    description,
    mission,
    organiserName: organiser,
    stage,
    isOnline: online,
    locationName: online ? null : (location?.name ?? null),
    address: online ? null : (location?.address ?? null),
    area,
    lat: online ? null : (location?.lat ?? null),
    lng: online ? null : (location?.lng ?? null),
    startsAt: null,
    endsAt: null,
    commitmentType: commitment,
    commitmentDescription: commitmentText,
    skills: [...new Set(parsedRoles.flatMap((r) => r.skills))].slice(0, 20),
    minimumAge: age === 'any' ? 13 : Number(age),
    infoUrl,
    howToApply,
    nextSteps,
    roles: parsedRoles,
  };
  const parsed = projectSubmissionSchema.safeParse(input);
  const problems: Record<string, string> = {};
  for (const i of parsed.error?.issues ?? []) {
    const key =
      i.path[0] === 'roles' && i.path.length > 1 ? `roles.${String(i.path[1])}` : String(i.path[0]);
    problems[key] ??= i.message;
  }
  if (!honest) problems.honest = 'Please confirm';
  const errors = tried ? problems : {};
  const err = (k: string) => errors[k] ?? null;

  const setRole = (i: number, patch: Partial<RoleDraft>) =>
    setRoles((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)));

  async function send() {
    setTried(true);
    if (!parsed.success || Object.keys(problems).length > 0) {
      toast('Check the highlighted fields');
      return;
    }
    setBusy(true);
    try {
      const { id } = await submit(parsed.data);
      toast('Sent for review. We’ll publish it once it’s checked.');
      router.replace({ pathname: '/listing/[id]', params: { id } });
    } catch (e) {
      toast(errorMessage(e));
      setBusy(false);
    }
  }

  return (
    <Screen>
      <ScreenHeader title="Start a project" fallback="/community" />
      <View style={styles.stack}>
        <Text tone="secondary">
          Running something and need people? Describe it and the roles you need. Our team checks it
          before it goes live; then people can apply in the app and you accept or decline.
        </Text>

        <Card variant="paper" contentStyle={styles.gap}>
          <Text variant="h3" accessibilityRole="header">
            The project
          </Text>
          <TextField
            label="Name"
            value={title}
            onChangeText={setTitle}
            maxLength={140}
            placeholder="e.g. Void deck book swap"
            error={err('title')}
          />
          <View style={styles.gapSm}>
            <Text variant="caption" tone="secondary">
              Category
            </Text>
            <ChipGroup
              options={CATS}
              selected={category ? [category] : []}
              multiple={false}
              onChange={(v) => setCategory(v[0] ?? null)}
              accessibilityLabel="Category"
            />
            {err('category') ? (
              <Text variant="caption" tone="accent">
                {err('category')}
              </Text>
            ) : null}
          </View>
          <TextField
            label="What is it?"
            value={description}
            onChangeText={setDescription}
            multiline
            numberOfLines={4}
            maxLength={2000}
            error={err('description')}
          />
          <TextField
            label="Mission (optional)"
            value={mission}
            onChangeText={setMission}
            maxLength={500}
            hint="One line on why it matters."
            error={err('mission')}
          />
          <TextField
            label="Who is running it?"
            value={organiser}
            onChangeText={setOrganiser}
            maxLength={120}
            placeholder="Your team, club or school"
            error={err('organiserName')}
          />
          <ChipGroup
            options={STAGES}
            selected={[stage]}
            multiple={false}
            onChange={(v) => v[0] && setStage(v[0])}
            accessibilityLabel="Stage"
          />
        </Card>

        <Card variant="paper" contentStyle={styles.gap}>
          <Text variant="h3" accessibilityRole="header">
            Where and how much time
          </Text>
          <ChipGroup
            options={MODES}
            selected={[mode]}
            multiple={false}
            onChange={(v) => v[0] && setMode(v[0] as 'place' | 'online')}
            accessibilityLabel="In person or online"
          />
          {online ? null : (
            <>
              <LocationField value={location} onChange={setLocation} label="Where (optional)" />
              {area ? (
                <Text variant="caption" tone="secondary">
                  {`On the map in ${area}`}
                </Text>
              ) : null}
            </>
          )}
          <ChipGroup
            options={COMMITMENTS}
            selected={commitment ? [commitment] : []}
            multiple={false}
            onChange={(v) => setCommitment(v[0] ?? null)}
            accessibilityLabel="Commitment"
          />
          <TextField
            label="Time needed (optional)"
            value={commitmentText}
            onChangeText={setCommitmentText}
            maxLength={300}
            placeholder="e.g. Saturday mornings for two months"
          />
          <ChipGroup
            options={AGES}
            selected={[age]}
            multiple={false}
            onChange={(v) => v[0] && setAge(v[0])}
            accessibilityLabel="Who can join"
          />
        </Card>

        <View style={styles.gapSm}>
          <Text variant="h3" accessibilityRole="header">
            Roles
          </Text>
          {err('roles') ? (
            <Text variant="caption" tone="accent">
              {err('roles')}
            </Text>
          ) : null}
          {roles.map((r, i) => (
            <Card key={i} variant="paper" contentStyle={styles.gap}>
              <TextField
                label={`Role ${i + 1}`}
                value={r.title}
                onChangeText={(t) => setRole(i, { title: t })}
                maxLength={80}
                placeholder="e.g. Poster maker"
                error={err(`roles.${i}`)}
              />
              <TextField
                label="What they'd do (optional)"
                value={r.description}
                onChangeText={(t) => setRole(i, { description: t })}
                maxLength={500}
              />
              <TextField
                label="Skills (optional, separated by commas)"
                value={r.skills}
                onChangeText={(t) => setRole(i, { skills: t })}
                placeholder="Design, Printing"
              />
              <View style={styles.row}>
                <View style={styles.flex}>
                  <TextField
                    label="Time (optional)"
                    value={r.commitment}
                    onChangeText={(t) => setRole(i, { commitment: t })}
                    maxLength={120}
                    placeholder="A few hours"
                  />
                </View>
                <View style={styles.slots}>
                  <TextField
                    label="People"
                    value={r.slots}
                    onChangeText={(t) => setRole(i, { slots: t.replace(/[^0-9]/g, '') })}
                    keyboardType="number-pad"
                    maxLength={2}
                  />
                </View>
              </View>
              {roles.length > 1 ? (
                <PillButton
                  label="Remove role"
                  size="sm"
                  variant="ghost"
                  iconLeft={Trash2}
                  onPress={() => setRoles((rs) => rs.filter((_, j) => j !== i))}
                />
              ) : null}
            </Card>
          ))}
          {roles.length < MAX_PROJECT_ROLES ? (
            <PillButton
              label="Add another role"
              variant="ghost"
              iconLeft={Plus}
              onPress={() => setRoles((rs) => [...rs, emptyRole()])}
            />
          ) : null}
        </View>

        <Card variant="paper" contentStyle={styles.gap}>
          <Text variant="h3" accessibilityRole="header">
            Applying
          </Text>
          <TextField
            label="What should applicants tell you? (optional)"
            value={howToApply}
            onChangeText={setHowToApply}
            maxLength={500}
            placeholder="e.g. Which evenings suit you"
          />
          <TextField
            label="Next steps for people you accept"
            value={nextSteps}
            onChangeText={setNextSteps}
            multiline
            numberOfLines={3}
            maxLength={500}
            hint="Only people you accept see this, e.g. a group link or where to meet first. There is no chat in the app."
            error={err('nextSteps')}
          />
          <TextField
            label="Project website (optional)"
            value={infoUrl}
            onChangeText={setInfoUrl}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            placeholder="https://"
            error={err('infoUrl')}
          />
          <Checkbox
            label="This is a real project I help run, and the details are right"
            checked={honest}
            onChange={setHonest}
          />
          {err('honest') ? (
            <Text variant="caption" tone="accent">
              {err('honest')}
            </Text>
          ) : null}
          <PillButton label="Send for review" variant="signal" onPress={send} loading={busy} />
        </Card>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space.md },
  gap: { gap: space.sm },
  gapSm: { gap: space.xs },
  row: { flexDirection: 'row', gap: space.sm, alignItems: 'flex-start' },
  flex: { flex: 1 },
  slots: { width: 88 },
});
