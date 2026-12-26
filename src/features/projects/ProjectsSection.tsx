import { APPLICATION_STATUS_LABELS, type ProjectSummary } from '@kaki/shared';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  Card,
  ChevronRight,
  EmptyState,
  LoadingCards,
  PillButton,
  Plus,
  PressableScale,
  ProjectCard,
  QueryView,
  Text,
  useToast,
} from '@/components';
import { errorMessage } from '@/components/QueryState';
import { isClosed } from '@/features/listings/filters';
import type { Listing, ProjectCardInfo } from '@/lib/backend';
import {
  useListings,
  useMyApplications,
  useMyProjects,
  useProjectActions,
  useProjectCards,
} from '@/lib/queries';
import { palette, space } from '@/theme';

const STATUS_TEXT: Record<string, string> = {
  pending: 'Waiting for review',
  published: 'Live',
  rejected: 'Not published',
  cancelled: 'Cancelled',
  archived: 'Archived',
};

/**
 * Projects (spec 6, journey C). `mine` (the People tab) shows the projects you run and the ones
 * you applied to; `all` adds projects looking for people.
 */
export function ProjectsSection({ scope = 'all' }: { scope?: 'all' | 'mine' }) {
  return (
    <View style={styles.stack}>
      <View style={styles.headRow}>
        <Text variant="h2" accessibilityRole="header" style={styles.flex}>
          Your projects
        </Text>
        <PillButton
          label="Start a project"
          iconLeft={Plus}
          variant="ink"
          size="sm"
          onPress={() => router.push('/project/new')}
        />
      </View>
      <MyProjects />
      <MyApplications />
      {scope === 'all' ? <OpenProjects /> : <NoneYet />}
    </View>
  );
}

/** Shown on People when you have no projects yet. */
function NoneYet() {
  const mine = useMyProjects();
  const apps = useMyApplications();
  if (!mine.data || !apps.data || mine.data.length || apps.data.length) return null;
  return (
    <Text tone="secondary">
      Projects you start or join show here. Find ones looking for people in Explore.
    </Text>
  );
}

function MyProjects() {
  const mine = useMyProjects();
  const list = mine.data ?? [];
  if (!list.length) return null;
  return (
    <Card variant="ink" contentStyle={styles.gap}>
      <Text variant="h3" tone="white" accessibilityRole="header">
        Projects you run
      </Text>
      {list.map((p) => (
        <PressableScale
          key={p.id}
          onPress={() => router.push({ pathname: '/project/[id]/manage', params: { id: p.id } })}
          accessibilityRole="button"
          accessibilityLabel={`${p.title}, ${STATUS_TEXT[p.status] ?? p.status}, ${p.pendingApplications} new applications. Manage`}
          style={styles.row}
        >
          <View style={styles.flex}>
            <Text variant="bodyStrong" tone="white" numberOfLines={2}>
              {p.title}
            </Text>
            <Text variant="caption" tone="secondary">
              {[
                STATUS_TEXT[p.status] ?? p.status,
                p.pendingApplications
                  ? `${p.pendingApplications} waiting for you`
                  : 'No new applications',
              ].join(' · ')}
            </Text>
          </View>
          <ChevronRight size={18} color={palette.white} />
        </PressableScale>
      ))}
    </Card>
  );
}

function MyApplications() {
  const toast = useToast();
  const apps = useMyApplications();
  const { withdraw } = useProjectActions();
  const list = apps.data ?? [];
  if (!list.length) return null;
  return (
    <View style={styles.gapSm}>
      <Text variant="h3" accessibilityRole="header">
        Your applications
      </Text>
      {list.map((a) => (
        <Card
          key={a.id}
          variant="paper"
          contentStyle={styles.gapSm}
          onPress={() => router.push({ pathname: '/listing/[id]', params: { id: a.projectId } })}
          accessibilityLabel={`${a.projectTitle}, ${APPLICATION_STATUS_LABELS[a.status]}. Open project`}
        >
          <Text variant="overline" tone="secondary">
            {[APPLICATION_STATUS_LABELS[a.status], a.roleTitle].filter(Boolean).join(' · ')}
          </Text>
          <Text variant="bodyStrong">{a.projectTitle}</Text>
          {a.nextSteps ? (
            <Text tone="secondary" numberOfLines={3}>{`Next steps: ${a.nextSteps}`}</Text>
          ) : null}
        </Card>
      ))}
      {list.some((a) => a.status === 'submitted') ? (
        <View style={styles.wrap}>
          {list
            .filter((a) => a.status === 'submitted')
            .map((a) => (
              <PillButton
                key={a.id}
                label={`Withdraw from “${a.projectTitle.length > 24 ? `${a.projectTitle.slice(0, 23)}…` : a.projectTitle}”`}
                size="sm"
                variant="ghost"
                onPress={() =>
                  void withdraw(a.id, a.projectId)
                    .then(() => toast('Withdrawn'))
                    .catch((e: unknown) => toast(errorMessage(e)))
                }
              />
            ))}
        </View>
      ) : null}
    </View>
  );
}

const toSummary = (l: Listing, c: ProjectCardInfo | undefined): ProjectSummary => ({
  ...l,
  mission: c?.mission ?? null,
  roles: c?.roles ?? [],
  skills: l.requiredSkills,
  recruiting: c?.recruiting ?? false,
});

function OpenProjects() {
  const listings = useListings();
  const cards = useProjectCards();
  const [now] = useState(() => Date.now());
  const projects = useMemo(
    () =>
      (listings.data ?? [])
        .filter((l) => l.type === 'project' && l.status === 'published' && !isClosed(l, now))
        .map((l) => ({ l, c: cards.data?.get(l.id) }))
        // Recruiting first, then newest.
        .sort((a, b) => Number(b.c?.recruiting ?? 0) - Number(a.c?.recruiting ?? 0)),
    [listings.data, cards.data, now],
  );
  return (
    <View style={styles.gapSm}>
      <Text variant="h3" accessibilityRole="header">
        Projects looking for people
      </Text>
      <QueryView query={listings} loading={<LoadingCards count={2} height={200} />}>
        {() =>
          projects.length ? (
            <View style={styles.gapSm}>
              {projects.map(({ l, c }) => (
                <ProjectCard
                  key={l.id}
                  item={toSummary(l, c)}
                  onPress={() => router.push({ pathname: '/listing/[id]', params: { id: l.id } })}
                />
              ))}
            </View>
          ) : (
            <EmptyState
              headline="No projects {arrow} yet"
              body="Be the first: start a project and tell people the roles you need."
              actionLabel="Start a project"
              onAction={() => router.push('/project/new')}
            />
          )
        }
      </QueryView>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space.md },
  gap: { gap: space.sm },
  gapSm: { gap: space.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: space.xs },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  flex: { flex: 1 },
  headRow: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
});
