/**
 * Writes packages/shared/src/chains.json (ADR-111): every business with more than one branch, and how
 * many. Run it after public/open-places*.json changes: node scripts/build-chains.mts
 */
import { readFileSync, writeFileSync } from 'node:fs';

const OUT = 'packages/shared/src/chains.json';
writeFileSync(OUT, '{}');
const { branchesOf, chainKey, isSpreadOut, ownName } =
  await import('../packages/shared/src/chains.ts');
type Row = { name: string; address: string; lat: number; lng: number };
const rows: Row[] = [];
for (const p of JSON.parse(readFileSync('src/lib/backend/demoContent.json', 'utf8')).places)
  if (p.lat != null) rows.push({ name: p.name, address: p.address ?? '', lat: p.lat, lng: p.lng });
for (const f of ['open-places', 'open-places-rest']) {
  const d = JSON.parse(readFileSync(`public/${f}.json`, 'utf8'));
  for (const r of d.rows)
    if (!d.kinds[r[3][0]]?.match(/^park$/) && r[2] !== 'park')
      rows.push({ name: r[1], address: r[4] ?? '', lat: r[5], lng: r[6] });
}
const by = new Map<string, Row[]>();
for (const r of rows) {
  const k = chainKey(r.name);
  if (k) by.set(k, [...(by.get(k) ?? []), r]);
}
/** The way most branches write it: in letters most people read, and not all in capitals or small. */
function calledMost(all: Row[]): string {
  const n = new Map<string, number>();
  for (const r of all) n.set(ownName(r.name), (n.get(ownName(r.name)) ?? 0) + 1);
  const worth = (s: string) =>
    n.get(s)! - (/[^\x00-\u024f’]/.test(s) ? 50 : 0) - (s === s.toLowerCase() ? 3 : 0) - (s.length > 5 && s === s.toUpperCase() ? 1 : 0); // prettier-ignore
  return [...n.keys()].sort((a, b) => worth(b) - worth(a) || a.length - b.length)[0]!;
}
const out: [string, [number, string]][] = [];
for (const [k, all] of by) {
  const each = branchesOf(all);
  if (isSpreadOut(each)) out.push([k, [each.length, calledMost(all)]]);
}
out.sort((a, b) => b[1][0] - a[1][0] || a[0].localeCompare(b[0]));
writeFileSync(OUT, `${JSON.stringify(Object.fromEntries(out))}\n`);
console.log(`${out.length} businesses, ${out.reduce((n, x) => n + x[1][0], 0)} branches`);
console.log(
  out
    .slice(0, 25)
    .map((x) => `${x[1][1]} ${x[1][0]}`)
    .join('; '),
);
