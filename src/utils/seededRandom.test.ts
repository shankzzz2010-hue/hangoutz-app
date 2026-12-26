import { hashString, seededRandom } from './seededRandom';

describe('seededRandom', () => {
  it('is deterministic for the same seed', () => {
    const a = seededRandom('plan-123');
    const b = seededRandom('plan-123');
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
  });

  it('differs across seeds and stays in [0, 1)', () => {
    const a = seededRandom(1);
    const b = seededRandom(2);
    expect(a()).not.toEqual(b());
    const r = seededRandom('x');
    for (let i = 0; i < 1000; i++) {
      const v = r();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });

  it('hashes strings to unsigned 32-bit ints', () => {
    expect(hashString('')).toBe(0x811c9dc5);
    expect(hashString('kaki')).toBeGreaterThan(0);
  });
});
