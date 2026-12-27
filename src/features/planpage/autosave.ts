import { useEffect, useState } from 'react';

import { useDraft, type Other, type Row } from './draftStore';

/**
 * What they typed into "Describe your day", saved on every change (ADR-082), so a crash, a refresh or
 * a new version of the site loses nothing. It lives in this browser tab only and goes when the tab
 * is closed: friends and starting points are never written anywhere that lasts.
 */
const KEY = 'hangoutz.asking.v1';
const FIELDS = ['steps', 'date', 'startTime', 'endTime', 'budget', 'budgetFrom', 'from', 'fromTouched', 'groupId', 'others'] as const; // prettier-ignore

const store = () => {
  try {
    return typeof window === 'undefined' ? null : (window.sessionStorage ?? null);
  } catch {
    return null; // Private browsing with storage off.
  }
};
const picture = () => {
  const s = useDraft.getState();
  return JSON.stringify(Object.fromEntries(FIELDS.map((k) => [k, s[k]])));
};
/** An exact address is for this plan and this moment: a town may be kept in the tab, a code may not. */
const safe = (raw: string) =>
  raw.replace(/("(?:from|area)":")((?:[^"\\]|\\.)*)"/g, (all, k: string, v: string) =>
    /\d{3,}/.test(v) ? `${k}"` : all,
  );

/** Brings back what was typed and keeps saving it. Returns a number that changes once it is back. */
export function useAutosave(): number {
  const [back, setBack] = useState(0);
  useEffect(() => {
    const at = store();
    if (!at) return;
    const now = useDraft.getState();
    if (now.steps.every((r) => !r.what.trim())) {
      try {
        const was = JSON.parse(at.getItem(KEY) ?? 'null') as {
          steps?: Row[];
          others?: Other[];
        } | null;
        if (Array.isArray(was?.steps) && was.steps.some((r) => r.what?.trim())) {
          now.ask({ ...was, others: Array.isArray(was.others) ? was.others : [] });
          // The fields read their value once, so they are made again with it.
          setTimeout(() => setBack(1), 0);
        }
      } catch {
        // Not ours, or half written: start clean.
      }
    }
    let last = '';
    return useDraft.subscribe(() => {
      const next = safe(picture());
      if (next === last) return;
      last = next;
      try {
        at.setItem(KEY, next);
      } catch {
        // Full or refused: typing carries on.
      }
    });
  }, []);
  return back;
}
