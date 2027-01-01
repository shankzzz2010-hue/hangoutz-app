// GENERATED from packages/shared/src/stay.ts by scripts/sync-functions-shared.mjs. Do not edit.
/**
 * How long a visit is, before anybody changes it (ADR-107). Most sights are a look round, not an
 * afternoon: the founder's example is Haw Par Villa.
 */
const LONG = /\b(zoo|safari|bird paradise|river wonders|rainforest wild|universal studios|adventure cove|wild wild wet|science centre|pulau ubin|st john|lazarus|kusu)\b/i; // prettier-ignore
const HALF = /\b(oceanarium|gardens by the bay|flower dome|cloud forest|national (gallery|museum)|artscience|asian civilisations|botanic gardens|singapore flyer|macritchie|sungei buloh|chestnut|coney island|southern ridges|snow city|kidzania|superpark)\b/i; // prettier-ignore
const LOOK = /\b(haw par villa|hell.?s museum|merlion|murals?|street art|statue|sculpture|monument|memorial|temple|mosque|church|cathedral|synagogue|shrine|gate|bridge|pier|lookout|viewpoint|lighthouse|cemetery|bunker|battery|heritage (gallery|centre)|gallery|haji lane|library)\b/i; // prettier-ignore
/** Minutes, or null to keep the usual for its sort. */
export const stayFor = (name: string, category?: string): number | null =>
  LONG.test(name) ? 180 : HALF.test(name) ? 105 : LOOK.test(name) ? 40 : category === 'museum' ? 60 : category === 'park' ? 60 : category === 'shopping' ? 45 : category === 'activity' ? 75 : category === 'cafe' ? 45 : null; // prettier-ignore
