import {
  APPLICATION_STATUS_LABELS,
  APPLY_BLOCK_TEXT,
  applicationSchema,
  dayDate,
  PROJECT_STAGE_LABELS,
} from '@kaki/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  BottomSheet,
  Card,
  ChipGroup,
  LoadingCards,
  PillButton,
  Send,
  Settings,
  Text,
  TextField,
  useToast,
} from '@/components';
import { errorMessage } from '@/components/QueryState';
import type { Listing, ProjectRole } from '@/lib/backend';
import { useMyApplications, useProject, useProjectActions } from '@/lib/queries';
import { space } from '@/theme';

/**
 * The project part of a listing page (spec 2.3, journey C): mission, open roles, apply, the
 * team's updates, and for the team a way into Manage. No messaging (ADR-036): an application is
 * one message; the team accepts or declines; accepted people see the team's next steps.
 */
export function ProjectSection({ listing: l }: { listing: Listing }) {
  const project = useProject(l.id);
  const myApps = useMyApplications(project.data?.applyBlock !== 'sign_in');
  const [applyFor, setApplyFor] = useState<ProjectRole | null | 'any'>(null);

  if (project.isPending) return <LoadingCards count={1} height={160} />;
  const p = project.data;
  if (!p) return null;
  const open = p.roles.filter((r) => r.isOpen);
  const mine = myApps.data?.find(
    (a) => a.projectId === l.id && (a.status === 'submitted' || a.status === 'accepted'),
  );
  const canApply = p.applyBlock === null;

  return (
    <View style={styles.stack}>
      <Card variant="ink" contentStyle={styles.gap}>
        <Text variant="overline" tone="secondary">
          {`Project · ${PROJECT_STAGE_LABELS[p.stage]}`}
        </Text>
        {p.mission ? (
          <Text variant="h3" tone="white">
            {p.mission}
          </Text>
        ) : null}
        <Text tone="secondary">
          {p.accepting && open.length
            ? `Looking for ${open.length} role${open.length === 1 ? '' : 's'}`
            : 'Not taking applications right now'}
        </Text>
        {p.canManage ? (
          <PillButton
            label="Manage project"
            iconLeft={Settings}
            variant="signal"
            onPress={() => router.push({ pathname: '/project/[id]/manage', params: { id: l.id } })}
          />
        ) : null}
      </Card>

      {mine ? (
        <Card variant="paper" contentStyle={styles.gapSm}>
          <Text variant="bodyStrong">{`Your application: ${APPLICATION_STATUS_LABELS[mine.status]}`}</Text>
          {mine.roleTitle ? (
            <Text variant="caption" tone="secondary">{`For: ${mine.roleTitle}`}</Text>
          ) : null}
          {mine.nextSteps ? (
            <View style={styles.gapSm}>
              <Text variant="bodyStrong">Next steps from the team</Text>
              <Text selectable>{mine.nextSteps}</Text>
            </View>
          ) : (
            <Text variant="caption" tone="secondary">
              The team will accept or decline. You will see their next steps here if they accept.
              Track it under Community, Projects.
            </Text>
          )}
        </Card>
      ) : null}

      <View style={styles.gapSm}>
        <Text variant="h3" accessibilityRole="header">
          Roles
        </Text>
        {p.roles.map((r) => (
          <RoleCard
            key={r.id}
            role={r}
            canApply={canApply && r.isOpen}
            onApply={() => setApplyFor(r)}
          />
        ))}
        {canApply ? (
          <PillButton
            label="Apply without a role"
            variant="ghost"
            onPress={() => setApplyFor('any')}
          />
        ) : p.applyBlock && p.applyBlock !== 'already_applied' && p.applyBlock !== 'own_project' ? (
          <Card variant="paper" contentStyle={styles.gapSm}>
            <Text variant="caption" tone="secondary">
              {APPLY_BLOCK_TEXT[p.applyBlock]}
            </Text>
            {p.applyBlock === 'sign_in' ? (
              <PillButton
                label="Sign in"
                size="sm"
                variant="ink"
                onPress={() => router.push('/sign-in')}
              />
            ) : null}
          </Card>
        ) : null}
        {p.howToApply ? (
          <Text variant="caption" tone="secondary">{`The team asks: ${p.howToApply}`}</Text>
        ) : null}
      </View>

      {p.canManage && p.nextSteps ? (
        <Card variant="paper" contentStyle={styles.gapSm}>
          <Text variant="bodyStrong">Next steps (only accepted people see this)</Text>
          <Text tone="secondary">{p.nextSteps}</Text>
        </Card>
      ) : null}

      {p.updates.length ? (
        <View style={styles.gapSm}>
          <Text variant="h3" accessibilityRole="header">
            Updates from the team
          </Text>
          {p.updates.slice(0, 5).map((u) => (
            <Card key={u.id} variant="paper" contentStyle={styles.gapSm}>
              <Text variant="caption" tone="secondary">
                {dayDate(Date.parse(u.createdAt))}
              </Text>
              <Text>{u.body}</Text>
            </Card>
          ))}
        </View>
      ) : null}

      <ApplySheet projectId={l.id} role={applyFor} roles={open} onClose={() => setApplyFor(null)} />
    </View>
  );
}

function RoleCard({
  role: r,
  canApply,
  onApply,
}: {
  role: ProjectRole;
  canApply: boolean;
  onApply: () => void;
}) {
  return (
    <Card variant="paper" contentStyle={styles.gapSm}>
      <View style={styles.between}>
        <Text variant="bodyStrong" style={styles.flex}>
          {r.title}
        </Text>
        <Text variant="caption" tone="secondary">
          {r.isOpen ? `${r.slots} place${r.slots === 1 ? '' : 's'}` : 'Filled'}
        </Text>
      </View>
      {r.description ? <Text tone="secondary">{r.description}</Text> : null}
      {r.skills.length ? (
        <Text variant="caption" tone="secondary">{`Skills: ${r.skills.join(', ')}`}</Text>
      ) : null}
      {r.commitment ? (
        <Text variant="caption" tone="secondary">{`Time: ${r.commitment}`}</Text>
      ) : null}
      {canApply ? (
        <PillButton
          label={`Apply as ${r.title}`}
          size="sm"
          variant="ink"
          iconLeft={Send}
          onPress={onApply}
        />
      ) : null}
    </Card>
  );
}

function ApplySheet({
  projectId,
  role,
  roles,
  onClose,
}: {
  projectId: string;
  role: ProjectRole | null | 'any';
  roles: ProjectRole[];
  onClose: () => void;
}) {
  const toast = useToast();
  const { apply } = useProjectActions();
  const [message, setMessage] = useState('');
  const [roleId, setRoleId] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [shownFor, setShownFor] = useState<typeof role>(null);
  // Reset when the sheet opens for a different role (derived, not an effect).
  if (role !== shownFor) {
    setShownFor(role);
    setRoleId(role && role !== 'any' ? role.id : null);
    setTried(false);
  }
  const parsed = applicationSchema.safeParse({ roleId, message });
  const error = tried && !parsed.success ? (parsed.error.issues[0]?.message ?? null) : null;

  async function send() {
    setTried(true);
    if (!parsed.success) return;
    setBusy(true);
    try {
      await apply(projectId, parsed.data);
      toast('Application sent. The team will accept or decline.');
      setMessage('');
      onClose();
    } catch (e) {
      toast(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <BottomSheet visible={role !== null} onClose={onClose} title="Apply to join">
      <View style={styles.gap}>
        {roles.length ? (
          <ChipGroup
            options={roles.map((r) => ({ value: r.id, label: r.title }))}
            selected={roleId ? [roleId] : []}
            multiple={false}
            onChange={(v) => setRoleId(v[0] ?? null)}
            accessibilityLabel="Role"
          />
        ) : null}
        <TextField
          label="Your message"
          value={message}
          onChangeText={setMessage}
          multiline
          numberOfLines={5}
          maxLength={1000}
          hint="Why you'd like to join and when you're free. Don't include your phone number or address: if they accept, they'll tell you how to reach them."
          error={error}
        />
        <Text variant="caption" tone="secondary">
          Only the project team sees your message, display name and username, and whether you are
          under 18.
        </Text>
        <PillButton label="Send application" variant="signal" loading={busy} onPress={send} />
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space.md },
  gap: { gap: space.sm },
  gapSm: { gap: space.xs },
  between: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  flex: { flex: 1 },
});
