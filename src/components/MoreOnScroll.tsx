import { type ComponentRef, useEffect, useEffectEvent, useRef } from 'react';
import { Platform, View } from 'react-native';

import { Plus } from './icons';
import { PillButton } from './PillButton';

/**
 * At the end of a list that is drawn a part at a time: the next part comes by itself as they scroll
 * (founder, 2027-01-01: no "show more"). A phone app without that signal shows a button.
 */
export function MoreOnScroll({ left, onMore }: { left: number; onMore: () => void }) {
  const end = useRef<ComponentRef<typeof View>>(null);
  const more = useEffectEvent(onMore);
  useEffect(() => {
    const el = end.current as unknown as Element | null;
    if (Platform.OS !== 'web' || !el || left <= 0) return;
    const seen = new IntersectionObserver((es) => es.some((e) => e.isIntersecting) && more(), {
      rootMargin: '900px',
    });
    seen.observe(el);
    return () => seen.disconnect();
  }, [left]);
  if (left <= 0) return null;
  if (Platform.OS !== 'web')
    return <PillButton label="More" variant="ghost" iconLeft={Plus} onPress={onMore} />;
  return <View ref={end} style={{ height: 1 }} />;
}
