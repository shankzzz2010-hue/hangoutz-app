import { useEffect, type RefObject } from 'react';
import { Platform } from 'react-native';

/**
 * Web: a mouse wheel passing over a small scroll wheel scrolls the page, so reading down a page
 * never spins it by accident. Click into it to spin it; moving the pointer away hands the wheel
 * back to the page.
 */
export function useWheelGuard(ref: RefObject<unknown>) {
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const node = (
      ref.current as { getScrollableNode?: () => HTMLElement } | null
    )?.getScrollableNode?.();
    if (!node) return;
    let engaged = false;
    const engage = () => {
      engaged = true;
    };
    const release = () => {
      engaged = false;
    };
    const onWheel = (e: WheelEvent) => {
      if (engaged) return;
      e.preventDefault();
      let p = node.parentElement;
      while (
        p &&
        !(p.scrollHeight > p.clientHeight && /auto|scroll/.test(getComputedStyle(p).overflowY))
      )
        p = p.parentElement;
      (p ?? document.scrollingElement)?.scrollBy({ top: e.deltaY, left: e.deltaX });
    };
    node.addEventListener('pointerdown', engage);
    node.addEventListener('pointerleave', release);
    node.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      node.removeEventListener('pointerdown', engage);
      node.removeEventListener('pointerleave', release);
      node.removeEventListener('wheel', onWheel);
    };
  }, [ref]);
}
