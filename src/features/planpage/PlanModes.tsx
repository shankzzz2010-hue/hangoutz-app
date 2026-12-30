import { router } from 'expo-router';

import { ChipGroup, Dices, Pencil } from '@/components';

/** Planning is two pages: say what you want, or be given something (ADR-087). */
export function PlanModes({ at }: { at: 'plan' | 'sidequest' }) {
  return (
    <ChipGroup
      options={[
        { value: 'sidequest', label: 'Give me a sidequest', icon: Dices },
        { value: 'plan', label: 'Plan my day', icon: Pencil },
      ]}
      selected={[at]}
      multiple={false}
      wrap
      accessibilityLabel="How do you want to plan?"
      onChange={(v) => {
        const to = v[0];
        if (to && to !== at) router.replace(to === 'plan' ? '/plan/ai' : '/plan/sidequest');
      }}
    />
  );
}
