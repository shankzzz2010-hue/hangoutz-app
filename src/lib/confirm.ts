import { Alert, Platform } from 'react-native';
import { create } from 'zustand';

type Request = {
  title: string;
  message: string;
  confirmLabel: string;
  destructive: boolean;
  resolve: (ok: boolean) => void;
};

/** The confirmation waiting on web, shown by <ConfirmHost /> (src/components/ConfirmHost.tsx). */
export const useConfirmRequest = create<{ request: Request | null }>(() => ({ request: null }));

/** Answer the confirmation on screen. */
export function answerConfirm(ok: boolean) {
  const r = useConfirmRequest.getState().request;
  useConfirmRequest.setState({ request: null });
  r?.resolve(ok);
}

/**
 * Native confirm dialog (Alert) on phones; an in-app sheet on web. Not window.confirm: browsers
 * block it inside sandboxed frames (like the shareable preview), where it answers "Cancel" at
 * once and the action silently does nothing. Resolves true on OK.
 */
export function confirm(
  title: string,
  message: string,
  options: { confirmLabel?: string; destructive?: boolean } = {},
): Promise<boolean> {
  if (Platform.OS === 'web') {
    // A newer request replaces an unanswered one, which counts as cancelled.
    useConfirmRequest.getState().request?.resolve(false);
    return new Promise((resolve) => {
      useConfirmRequest.setState({
        request: {
          title,
          message,
          confirmLabel: options.confirmLabel ?? 'OK',
          destructive: !!options.destructive,
          resolve,
        },
      });
    });
  }
  return new Promise((resolve) => {
    Alert.alert(title, message, [
      { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
      {
        text: options.confirmLabel ?? 'OK',
        style: options.destructive ? 'destructive' : 'default',
        onPress: () => resolve(true),
      },
    ]);
  });
}
