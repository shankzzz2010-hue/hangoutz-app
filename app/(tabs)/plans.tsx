import { useLocalSearchParams } from 'expo-router';

import { Screen } from '@/components';
import { PlansSection } from '@/features/plans/PlansSection';

/**
 * Plans (founder request 2026-12-18): Current plans and Plan inspo, past plans behind one button.
 * Only plans you are in; friends' plans you are not in are not listed here.
 */
export default function PlansTab() {
  const { tab } = useLocalSearchParams<{ tab?: string }>();
  // The tab stays mounted, so coming back from sharing a plan has to choose Plan inspo again.
  return (
    <Screen barTitle="Plans">
      <PlansSection key={tab ?? ''} scope="all" first={tab === 'inspo' ? 'inspo' : 'current'} />
    </Screen>
  );
}
