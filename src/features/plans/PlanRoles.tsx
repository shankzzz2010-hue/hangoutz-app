import { StyleSheet, View } from 'react-native';

import { Card, ChipGroup, Text, useToast, type ChipOption } from '@/components';
import { errorMessage } from '@/components/QueryState';
import type { PlanDetail, PlanRole, PlanVisibility } from '@/lib/backend';
import { ROLE_LABEL } from '@/lib/backend/planCollab';
import { usePlanActions } from '@/lib/queries';
import { space } from '@/theme';

type Settable = Exclude<PlanRole, 'creator'>;
const ROLE_OPTIONS: ChipOption<Settable>[] = [
  { value: 'collaborator', label: ROLE_LABEL.collaborator },
  { value: 'participant', label: ROLE_LABEL.participant },
  { value: 'viewer', label: ROLE_LABEL.viewer },
];
const VISIBILITY: ChipOption<PlanVisibility>[] = [
  { value: 'private', label: 'Only people in the plan' },
  { value: 'friends', label: 'My friends can see it too' },
];
const EDITING: ChipOption<'on' | 'off'>[] = [
  { value: 'off', label: 'Organiser and editors' },
  { value: 'on', label: 'Everyone going along' },
];

/**
 * Who can see and change a plan. The organiser sets roles; everyone else sees their own.
 * The database enforces all of it (can_edit_plan, set_plan_role); this only shows the choices.
 */
export function PlanRoles({ plan }: { plan: PlanDetail }) {
  const actions = usePlanActions();
  const toast = useToast();
  const { collab } = plan;
  const run = (fn: () => Promise<unknown>) =>
    void fn().catch((e: unknown) => toast(errorMessage(e)));

  if (!plan.isCreator) {
    return (
      <Text variant="caption" tone="secondary">
        {collab.canEdit
          ? 'You can edit this plan.'
          : `Your role: ${ROLE_LABEL[collab.myRole].toLowerCase()}. Suggest a change to any stop and the group decides.`}
      </Text>
    );
  }
  if (collab.version === null) return null;

  const others = plan.members.filter((m) => collab.roles[m.id] && collab.roles[m.id] !== 'creator');
  // Invited but not answered yet: a role comes with answering (set_plan_role() refuses before).
  const waiting = plan.members.filter((m) => !collab.roles[m.id]).length;
  return (
    <Card variant="paper" contentStyle={styles.gap}>
      <Text variant="h3">Who can see and edit</Text>
      <ChipGroup
        options={VISIBILITY}
        selected={[collab.visibility]}
        onChange={(v) => {
          const next = v[0];
          if (next && next !== collab.visibility)
            run(() => actions.setSharing(plan.id, { visibility: next }));
        }}
        multiple={false}
        wrap
        accessibilityLabel="Who can see the plan"
      />
      <Text variant="caption" tone="secondary">
        {collab.visibility === 'friends'
          ? 'Your friends see the plan and its stops in their Plans tab and can use it as a template. They see how many are going, not who.'
          : 'Only people in the plan and anyone you send the link to can see it.'}
      </Text>
      <Text variant="overline" tone="secondary">
        Who can change the stops
      </Text>
      <ChipGroup
        options={EDITING}
        selected={[collab.participantsCanEdit ? 'on' : 'off']}
        onChange={(v) => {
          const on = v[0] === 'on';
          if (on !== collab.participantsCanEdit)
            run(() => actions.setSharing(plan.id, { participantsCanEdit: on }));
        }}
        multiple={false}
        wrap
        accessibilityLabel="Who can change the stops"
      />
      {others.map((m) => (
        <View key={m.id} style={styles.person}>
          <Text style={styles.name} numberOfLines={1}>
            {m.displayName}
          </Text>
          <ChipGroup
            options={ROLE_OPTIONS}
            selected={[collab.roles[m.id] as Settable]}
            onChange={(v) => {
              const next = v[0];
              if (next && next !== collab.roles[m.id])
                run(() => actions.setRole(plan.id, m.id, next));
            }}
            multiple={false}
            wrap
            accessibilityLabel={`${m.displayName}'s role`}
          />
        </View>
      ))}
      {waiting ? (
        <Text variant="caption" tone="secondary">
          {waiting === 1 ? '1 person hasn’t' : `${waiting} people haven’t`} answered yet. You can
          give them a role once they answer.
        </Text>
      ) : !others.length ? (
        <Text variant="caption" tone="secondary">
          Invite people to give them a role.
        </Text>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  gap: { gap: space.sm },
  person: { gap: space.xxs },
  name: { fontWeight: '600' },
});
