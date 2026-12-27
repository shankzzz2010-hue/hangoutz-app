import { aiPlanner } from '@kaki/shared';
import { router } from 'expo-router';
import { useState } from 'react';

import { useToast } from '@/components';
import { errorMessage } from '@/components/QueryState';
import { backend } from '@/lib/backend';

import { askedSteps, isTown, lookUp, useDraft } from './draftStore';
import { keep, useKeptStore } from './kept';

/** Makes the plan and opens it on its own page. Returns the one question, if there is one. */
export function useMakePlan() {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  /** Kept on the screen: a daily limit is no use as a message that fades in three seconds. */
  const [problem, setProblem] = useState<string | null>(null);
  const [question, setQuestion] = useState<aiPlanner.Question | null>(null);
  async function make(
    input: {
      date?: string;
      around?: aiPlanner.Candidate[];
      shared?: aiPlanner.SharedDay;
      /** An unfinished plan, opened again. */
      keptId?: string;
      /** And the hour it began. */
      begins?: string | null;
    } = {},
  ) {
    const s = useDraft.getState();
    const rows = askedSteps(s.steps);
    // One row on its own may be a whole sentence ("VR, then a spa, then dinner"), so it is read as one.
    const sentence = rows.length === 1 && !rows[0]!.where && !rows[0]!.note ? rows[0]!.what : '';
    const others = s.others
      .map((o) => o.area)
      .filter(isTown)
      .map(lookUp);
    const known = !input.around && !input.shared;
    setBusy(true);
    setProblem(null);
    try {
      const r = await backend.aiPlanner.generate({
        text: known ? sentence : '',
        ...(known && !sentence ? { steps: rows } : {}),
        ...(input.shared
          ? input.begins
            ? { frame: { startTime: input.begins } }
            : {}
          : {
              frame: {
                startTime: s.startTime,
                endTime: s.endTime,
                budget: s.budget,
                budgetFrom: s.budgetFrom,
                ...(others.length ? { group: others.length + 1 } : {}),
              },
            }),
        ...(others.length ? { others } : {}),
        ...(s.from.trim() ? { start: lookUp(s.from) } : {}),
        ...(input.date ? { date: input.date } : {}),
        ...(s.groupId ? { groupId: s.groupId } : {}),
        ...(input.around ? { around: input.around } : {}),
        ...(input.shared ? { shared: input.shared } : {}),
      });
      if (r.kind === 'question') setQuestion(r.question);
      else {
        setQuestion(null);
        s.begin(r, input.keptId);
        // A place they already chose from the options, or named exactly, needs no second yes.
        const had = new Set((input.around ?? []).map((c) => c.id));
        const settled = r.plan.stops
          .filter(
            (x) =>
              had.has(x.candidate.id) ||
              aiPlanner.isSettled(x, r.requirements.slots.find((s) => s.id === x.slotId) ?? null),
          )
          .map((x) => x.id);
        s.settle(settled);
        const { keptId } = useDraft.getState();
        const nothingToPick = !!input.shared || settled.length === r.plan.stops.length;
        // Kept from this moment, so leaving loses nothing (kept.ts).
        if (keptId) useKeptStore.getState().put(keep(keptId, r, s, nothingToPick));
        router.push(nothingToPick ? '/plan/draft' : '/plan/pick');
        return true;
      }
    } catch (e) {
      const said = errorMessage(e);
      setProblem(said);
      toast(said);
    } finally {
      setBusy(false);
    }
    return false;
  }
  return { busy, problem, question, make };
}
