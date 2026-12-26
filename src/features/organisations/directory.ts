import { ORGANISATION_KIND_LABELS, type OrganisationCardData } from '@kaki/shared';

import type { OrganisationSummary } from '@/lib/backend';

export const isClub = (o: { kind: string }) => o.kind === 'community_club';

export function toCardData(o: OrganisationSummary): OrganisationCardData {
  return {
    id: o.id,
    name: o.name,
    kind: ORGANISATION_KIND_LABELS[o.kind],
    verified: o.verified,
    area: o.planningArea ?? o.area,
    description: o.description,
    logoUrl: o.logoUrl,
    openCount: o.openCount,
  };
}

/** Matches a search box: name, area and kind, ignoring case and the SAMPLE label. */
export function matchesOrganisation(o: OrganisationSummary, q: string): boolean {
  const s = q.trim().toLowerCase();
  if (!s) return true;
  return [
    o.name.replace(/^SAMPLE · /, ''),
    o.planningArea ?? '',
    o.area ?? '',
    ORGANISATION_KIND_LABELS[o.kind],
  ].some((t) => t.toLowerCase().includes(s));
}

export type ClubArea = { area: string; region: string | null; clubs: number; open: number };

/** Areas that have at least one Community Club, by region then name. An area is not a club. */
export function clubAreas(orgs: readonly OrganisationSummary[]): ClubArea[] {
  const by = new Map<string, ClubArea>();
  for (const o of orgs) {
    if (!isClub(o) || !o.planningArea) continue;
    const a = by.get(o.planningArea) ?? {
      area: o.planningArea,
      region: o.region,
      clubs: 0,
      open: 0,
    };
    a.clubs += 1;
    a.open += o.openCount;
    by.set(o.planningArea, a);
  }
  return [...by.values()].sort(
    (a, b) => (a.region ?? '').localeCompare(b.region ?? '') || a.area.localeCompare(b.area),
  );
}

export type Neighbourhood = { area: string; clubs: OrganisationSummary[] };

/**
 * Community Clubs grouped by neighbourhood (URA planning area), alphabetically, like onePA's
 * outlet finder. A search matching a neighbourhood keeps all its clubs; otherwise only clubs whose
 * name or address match. Real clubs come before SAMPLE ones within a neighbourhood.
 */
export function clubNeighbourhoods(
  orgs: readonly OrganisationSummary[],
  query = '',
): Neighbourhood[] {
  const q = query.trim().toLowerCase();
  const by = new Map<string, OrganisationSummary[]>();
  for (const o of orgs) {
    if (!isClub(o) || !o.planningArea) continue;
    const list = by.get(o.planningArea) ?? [];
    list.push(o);
    by.set(o.planningArea, list);
  }
  const plain = (o: OrganisationSummary) => o.name.replace(/^SAMPLE · /, '');
  return [...by.entries()]
    .map(([area, clubs]) => ({
      area,
      clubs: (area.toLowerCase().includes(q)
        ? clubs
        : clubs.filter((c) => [plain(c), c.address ?? ''].some((t) => t.toLowerCase().includes(q)))
      ).sort((a, b) => Number(a.isSample) - Number(b.isSample) || plain(a).localeCompare(plain(b))),
    }))
    .filter((n) => n.clubs.length)
    .sort((a, b) => a.area.localeCompare(b.area));
}

/**
 * How many clubs and neighbourhoods to show. SAMPLE clubs (demo only) share names with real ones,
 * so they are not counted when real clubs are present.
 */
export function clubCounts(orgs: readonly OrganisationSummary[]): { clubs: number; areas: number } {
  const all = orgs.filter((o) => isClub(o) && o.planningArea);
  const real = all.filter((o) => !o.isSample);
  const counted = real.length ? real : all;
  return { clubs: counted.length, areas: new Set(counted.map((o) => o.planningArea)).size };
}
