import { useToast, errorMessage } from '@/components';
import type { HiddenTarget } from '@/lib/backend';
import { useSetHidden } from '@/lib/queries';

/** Hides something for good, with Undo in the message. */
export function useNotForMe() {
  const setHidden = useSetHidden();
  const toast = useToast();
  return (target: HiddenTarget, name: string) => {
    const change = (on: boolean) =>
      setHidden(target, name, on).catch((e: unknown) => toast(errorMessage(e)));
    void change(true);
    toast('You won\u2019t see it again', {
      action: { label: 'Undo', onPress: () => void change(false) },
    });
  };
}
