import { describe, expect, it } from 'vitest';

import { PLACE_TAGS, TAG_LABELS, priceBandLabel } from './constants.ts';

describe('constants', () => {
  it('labels every tag', () => {
    for (const tag of PLACE_TAGS) expect(TAG_LABELS[tag]).toBeTruthy();
  });

  it('formats price bands', () => {
    expect(priceBandLabel(0)).toBe('Free');
    expect(priceBandLabel(1)).toBe('$0 – $10');
    expect(priceBandLabel(5)).toBe('$75+');
  });
});
