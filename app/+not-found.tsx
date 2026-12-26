import { router } from 'expo-router';

import { EmptyState, Screen } from '@/components';

/** Any address the app does not know: a friendly page instead of the router's developer screen. */
export default function NotFound() {
  return (
    <Screen>
      <EmptyState
        headingLevel={1}
        headline="Page {arrow} not found"
        body="This link may be old, or the page may have moved."
        actionLabel="Go to Hangoutz"
        onAction={() => router.replace('/')}
      />
    </Screen>
  );
}
