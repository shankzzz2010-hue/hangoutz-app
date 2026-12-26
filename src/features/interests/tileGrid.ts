/**
 * The order of the interest tiles. Tiles are added in whole rows, below the row that was tapped,
 * so nothing already on show changes its column or appears twice.
 */
import {
  linkedInterests,
  relatedTiles,
  tileOrder,
  type AgeBand,
  type Interest,
} from '@kaki/shared';

/** An interest someone typed, in the same list as the keys. */
export const OWN = 'own:';
export const isOwn = (id: string) => id.startsWith(OWN);
export const ownText = (id: string) => id.slice(OWN.length);

export const tileColumns = (width: number) =>
  width < 480 ? 3 : width < 680 ? 4 : width < 860 ? 5 : 6;
/** Four to six related tiles, always filling whole rows. */
export const relatedCount = (cols: number) => (cols === 3 ? 6 : cols);

const wholeRows = (n: number, cols: number) => Math.ceil(n / cols) * cols;

export function moreTiles(
  order: readonly string[],
  n: number,
  cols: number,
  band: AgeBand | null,
): string[] {
  const shown = new Set(order);
  const rest = tileOrder(band).filter((k) => !shown.has(k));
  return [...order, ...rest.slice(0, wholeRows(order.length + n, cols) - order.length)];
}

/** What someone already picked first, then the varied first two dozen. */
export function firstTiles(
  picked: readonly string[],
  cols: number,
  band: AgeBand | null,
): string[] {
  const seen = [...new Set(picked)];
  return moreTiles(seen, Math.max(24 - seen.length, cols * 2), cols, band);
}

function related(id: string, order: readonly string[], n: number, band: AgeBand | null): string[] {
  const shown = new Set(order);
  if (!isOwn(id)) return relatedTiles(id, shown, n, band);
  const near = linkedInterests(ownText(id), band).map((i: Interest) => i.key);
  const out = near.filter((k) => !shown.has(k)).slice(0, n);
  for (const k of near)
    for (const r of relatedTiles(k, new Set([...shown, ...out]), n - out.length, band)) out.push(r);
  return out.slice(0, n);
}

/** The new order, and which tiles are new in it. */
export function slideIn(
  order: readonly string[],
  id: string,
  cols: number,
  band: AgeBand | null,
): { order: string[]; added: string[] } {
  const at = order.indexOf(id);
  const n = relatedCount(cols);
  const added = related(id, order, n, band);
  // Rows stay whole: a few related ones are kept with the next tiles in the usual order.
  if (added.length && added.length < n) {
    const shown = new Set([...order, ...added]);
    added.push(
      ...tileOrder(band)
        .filter((k) => !shown.has(k))
        .slice(0, n - added.length),
    );
  }
  if (!added.length) return { order: [...order], added };
  const end = Math.min(wholeRows(at + 1, cols), order.length);
  return { order: [...order.slice(0, end), ...added, ...order.slice(end)], added };
}

/** Something found by searching goes to the top row, with what is related to it. */
export function putFirst(
  order: readonly string[],
  id: string,
  cols: number,
  band: AgeBand | null,
): string[] {
  if (order.includes(id)) return [...order];
  const near = related(id, [...order, id], cols * 2 - 1, band);
  const shown = new Set([...order, id, ...near]);
  const fill = tileOrder(band).filter((k) => !shown.has(k));
  const block = [id, ...near];
  while (block.length % cols && fill.length) block.push(fill.shift()!);
  return [...block, ...order];
}
