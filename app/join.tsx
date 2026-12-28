import { Redirect } from 'expo-router';

import { PageContainer, Screen, ScreenHeader } from '@/components';
import { useAuth } from '@/features/auth/AuthProvider';
import { JoinCard } from '@/features/auth/JoinCard';
import { WithTabs } from '@/features/nav/WithTabs';

/** Where a guest lands on opening a page that needs an account. */
export default function Join() {
  const { status } = useAuth();
  if (status !== 'guest') return <Redirect href="/" />;
  return (
    <WithTabs>
      <Screen>
        <PageContainer padded={false}>
          <ScreenHeader inline title="You need an account for this" fallback="/home" />
          <JoinCard
            title="It’s free, and takes a minute"
            body="That page is about you and your friends, so it needs an account."
          />
        </PageContainer>
      </Screen>
    </WithTabs>
  );
}
