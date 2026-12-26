/**
 * A drawn face, saved as eight small numbers ("face:1-3-0-2-1-0-4-5") in the same place as a photo
 * (ADR-077). Nothing is uploaded: every phone draws it from the numbers.
 */
export const FACE_PARTS = [
  { key: 'skin', label: 'Skin', count: 8 },
  { key: 'hair', label: 'Hair', count: 14 },
  { key: 'hairColour', label: 'Hair colour', count: 10 },
  { key: 'eyes', label: 'Eyes', count: 7 },
  { key: 'mouth', label: 'Mouth', count: 7 },
  { key: 'extra', label: 'Extras', count: 9 },
  { key: 'top', label: 'Top', count: 10 },
  { key: 'back', label: 'Background', count: 10 },
] as const;
export type FacePart = (typeof FACE_PARTS)[number]['key'];
export type FaceLook = Record<FacePart, number>;

export const isFace = (url: string | null | undefined): url is string => !!url?.startsWith('face:');

/** Numbers past the end of a list wrap round, so a face from a newer version still draws. */
export function parseFace(code: string): FaceLook {
  const n = code.replace('face:', '').split('-').map(Number);
  return Object.fromEntries(
    FACE_PARTS.map((p, i) => [p.key, Math.abs(Math.trunc(n[i] || 0)) % p.count]),
  ) as FaceLook;
}

export const faceCode = (f: FaceLook) => `face:${FACE_PARTS.map((p) => f[p.key]).join('-')}`;

/** A face to start from: the same person always starts from the same one. */
export function faceFrom(seed: string): FaceLook {
  let h = 7;
  return Object.fromEntries(
    FACE_PARTS.map((p) => {
      for (let i = 0; i < seed.length; i++) h = (h * 33 + seed.charCodeAt(i) + p.count) >>> 0;
      return [p.key, p.key === 'extra' && h % 3 ? 0 : (h >>> 5) % p.count];
    }),
  ) as FaceLook;
}
