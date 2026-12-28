import { backend } from '@/lib/backend';
import { kv } from '@/lib/storage';

export type Visit = 'open' | 'guest' | 'guest_plan';

/** Remembers only a day, on this device. It is never sent. */
const KEY = 'hangoutz.visit.v1.';
const busy = new Set<Visit>();

/** Not people: the founder's own dashboard, trial copies of the website, and robots. */
export const isReal = (host: string, path: string, robot: boolean) =>
  !robot && !path.startsWith('/stats') && !/^[^.]+\.hangoutz\.pages\.dev$|^localhost$/.test(host);

/** Adds one to today's total, at most once a day from this browser (ADR-090). Never throws. */
export async function countVisit(what: Visit) {
  if (busy.has(what)) return;
  busy.add(what);
  try {
    if (
      typeof window !== 'undefined' &&
      window.location &&
      !isReal(window.location.hostname, window.location.pathname, !!navigator.webdriver)
    )
      return;
    const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Singapore' });
    const last = await kv.get(KEY + what);
    if (last === today) return;
    // Written first: a browser that cannot remember is not counted over and over.
    await kv.set(KEY + what, today);
    await backend.metrics.countVisit(what, !last);
  } catch {
    // Private browsing with storage off: not counted.
  } finally {
    busy.delete(what);
  }
}
