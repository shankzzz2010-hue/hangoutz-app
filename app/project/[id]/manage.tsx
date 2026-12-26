import { dayDate, PROJECT_STAGE_LABELS, PROJECT_STAGES, type ProjectStage } from '@kaki/shared';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  Card,
  Check,
  Checkbox,
  ChipGroup,
  EmptyState,
  LoadingCards,
  PillButton,
  QueryView,
  Screen,
  ScreenHeader,
  Text,
  TextField,
  Trash2,
  useToast,
  X,
} from '@/components';
import { errorMessage } from '@/components/QueryState';
import type { Applicant, ProjectInfo } from '@/lib/backend';
import { useApplicants, useListing, useProject, useProjectActions } from '@/lib/queries';
import { space } from '@/theme';

const STAGES = PROJECT_STAGES.map((s) => ({ value: s, label: PROJECT_STAGE_LABELS[s] }));

/**
 * The team's side of a project (journey C, steps 6 and 7): review applicants, close filled roles,
 * post updates and keep the next steps current. No chat: accepting someone shows them your next
 * steps, and that is how contact begins (ADR-036).
 */
export default function ManageProject() {
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  const listing = useListing(id);
  const project = useProject(id);
  return (
    <Screen>
      <ScreenHeader
        title="Manage project"
        overline={[listing.data?.title ?? 'Project']}
        fallback="/community"
      />
      <QueryView query={project} loading={<LoadingCards count={2} height={160} />}>
        {(p) =>
          !p || !p.canManage ? (
            <EmptyState
              headline="Not your {arrow} project"
              body="Only the people running a project can manage it."
            />
          ) : (
            <Manage id={id} project={p} pending={listing.data?.status === 'pending'} />
          )
        }
      </QueryView>
    </Screen>
  );
}

function Manage({
  id,
  project: p,
  pending,
}: {
  id: string;
  project: ProjectInfo;
  pending: boolean;
}) {
  const toast = useToast();
  const actions = useProjectActions();
  const applicants = useApplicants(id);
  const [nextSteps, setNextSteps] = useState(p.nextSteps ?? '');
  const [update, setUpdate] = useState('');
  const act = async (fn: () => Promise<unknown>, done: string) => {
    try {
      await fn();
      toast(done);
    } catch (e) {
      toast(errorMessage(e));
    }
  };

  return (
    <View style={styles.stack}>
      {pending ? (
        <Card variant="paper" contentStyle={styles.gapSm}>
          <Text variant="bodyStrong">Waiting for review</Text>
          <Text variant="caption" tone="secondary">
            People can apply once our team publishes it. You can set things up here meanwhile.
          </Text>
        </Card>
      ) : null}

      <View style={styles.gapSm}>
        <Text variant="h3" accessibilityRole="header">
          Applicants
        </Text>
        <QueryView query={applicants} loading={<LoadingCards count={2} height={120} />}>
          {(list) =>
            list.length ? (
              <View style={styles.gapSm}>
                {list.map((a) => (
                  <ApplicantCard
                    key={a.id}
                    a={a}
                    onDecide={(d) =>
                      void act(
                        () => actions.decide(id, a.id, d),
                        d === 'accepted'
                          ? `Accepted. ${a.displayName} can now see your next steps.`
                          : 'Declined',
                      )
                    }
                  />
                ))}
              </View>
            ) : (
              <Text variant="caption" tone="secondary">
                No applications yet. Share the project so people find it.
              </Text>
            )
          }
        </QueryView>
        <Text variant="caption" tone="secondary">
          You see each applicant&apos;s display name, username and whether they are under 18,
          nothing else. Accepting shows them your next steps; there is no chat in the app.
        </Text>
      </View>

      <Card variant="paper" contentStyle={styles.gap}>
        <Text variant="h3" accessibilityRole="header">
          Roles
        </Text>
        {p.roles.map((r) => (
          <View key={r.id} style={styles.between}>
            <View style={styles.flex}>
              <Text variant="bodyStrong">{r.title}</Text>
              <Text variant="caption" tone="secondary">
                {`${r.slots} place${r.slots === 1 ? '' : 's'} · ${r.isOpen ? 'Open' : 'Filled'}`}
              </Text>
            </View>
            <PillButton
              label={r.isOpen ? 'Mark filled' : 'Reopen'}
              size="sm"
              variant="ghost"
              onPress={() =>
                void act(
                  () => actions.setRoleOpen(id, r.id, !r.isOpen),
                  r.isOpen ? 'Marked filled' : 'Reopened',
                )
              }
            />
          </View>
        ))}
      </Card>

      <Card variant="paper" contentStyle={styles.gap}>
        <Text variant="h3" accessibilityRole="header">
          Status
        </Text>
        <ChipGroup
          options={STAGES}
          selected={[p.stage]}
          multiple={false}
          onChange={(v) =>
            v[0] &&
            void act(() => actions.updateDetails(id, { stage: v[0] as ProjectStage }), 'Updated')
          }
          accessibilityLabel="Stage"
        />
        <Checkbox
          label="Taking applications"
          checked={p.accepting}
          onChange={(on) =>
            void act(
              () => actions.updateDetails(id, { accepting: on }),
              on ? 'Taking applications' : 'Applications paused',
            )
          }
        />
        <TextField
          label="Next steps for accepted people"
          value={nextSteps}
          onChangeText={setNextSteps}
          multiline
          numberOfLines={3}
          maxLength={500}
          hint="Only people you accept see this."
        />
        <PillButton
          label="Save next steps"
          size="sm"
          variant="ink"
          onPress={() => void act(() => actions.updateDetails(id, { nextSteps }), 'Saved')}
        />
      </Card>

      <Card variant="paper" contentStyle={styles.gap}>
        <Text variant="h3" accessibilityRole="header">
          Post an update
        </Text>
        <TextField
          label="Update"
          value={update}
          onChangeText={setUpdate}
          multiline
          numberOfLines={3}
          maxLength={1000}
          hint="Public on the project page, shown as from the team."
        />
        <PillButton
          label="Post update"
          size="sm"
          variant="signal"
          onPress={() =>
            void act(async () => {
              await actions.postUpdate(id, update);
              setUpdate('');
            }, 'Posted')
          }
        />
        {p.updates.map((u) => (
          <View key={u.id} style={styles.between}>
            <View style={styles.flex}>
              <Text variant="caption" tone="secondary">
                {dayDate(Date.parse(u.createdAt))}
              </Text>
              <Text>{u.body}</Text>
            </View>
            <PillButton
              label="Remove"
              size="sm"
              variant="ghost"
              iconLeft={Trash2}
              onPress={() => void act(() => actions.deleteUpdate(id, u.id), 'Removed')}
            />
          </View>
        ))}
      </Card>
    </View>
  );
}

function ApplicantCard({
  a,
  onDecide,
}: {
  a: Applicant;
  onDecide: (d: 'accepted' | 'declined') => void;
}) {
  const label =
    a.status === 'submitted'
      ? 'Waiting for you'
      : a.status === 'accepted'
        ? 'Accepted'
        : 'Declined';
  return (
    <Card variant="paper" contentStyle={styles.gapSm}>
      <View style={styles.between}>
        <Text variant="bodyStrong" style={styles.flex}>
          {`${a.displayName} @${a.username}`}
        </Text>
        <Text variant="caption" tone="secondary">
          {label}
        </Text>
      </View>
      <Text variant="caption" tone="secondary">
        {[
          a.roleTitle ?? 'Any role',
          a.isUnder18 ? 'Under 18' : null,
          dayDate(Date.parse(a.createdAt)),
        ]
          .filter(Boolean)
          .join(' · ')}
      </Text>
      <Text>{a.message}</Text>
      <View style={styles.row}>
        {a.status !== 'accepted' ? (
          <PillButton
            label="Accept"
            size="sm"
            variant="signal"
            iconLeft={Check}
            onPress={() => onDecide('accepted')}
          />
        ) : null}
        {a.status !== 'declined' ? (
          <PillButton
            label="Decline"
            size="sm"
            variant="ghost"
            iconLeft={X}
            onPress={() => onDecide('declined')}
          />
        ) : null}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space.md },
  gap: { gap: space.sm },
  gapSm: { gap: space.xs },
  between: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  row: { flexDirection: 'row', gap: space.xs, flexWrap: 'wrap' },
  flex: { flex: 1 },
});
