import { usePathname } from 'expo-router';
import { useEffect, useRef } from 'react';

const visible = (el: HTMLElement) => el.getClientRects().length > 0;

/**
 * Web: after moving to another page, puts focus on its title, so keyboard and screen-reader users
 * start there instead of at the top of the document. Leaves focus alone when the new page has
 * already taken it (a search field, say) or it is somewhere still on screen (the tab bar).
 */
export function FocusOnNavigate() {
  const pathname = usePathname();
  const last = useRef(pathname);
  useEffect(() => {
    if (last.current === pathname) return;
    last.current = pathname;
    let tries = 0;
    const timer = setInterval(() => {
      const active = document.activeElement as HTMLElement | null;
      const lost = !active || active === document.body || !visible(active);
      const title = [...document.querySelectorAll<HTMLElement>('h1')].filter(visible).at(-1);
      if (lost && title) {
        title.setAttribute('tabindex', '-1');
        title.style.outline = 'none';
        title.focus({ preventScroll: true });
      }
      if (!lost || title || ++tries >= 20) clearInterval(timer);
    }, 100);
    return () => clearInterval(timer);
  }, [pathname]);
  return null;
}
