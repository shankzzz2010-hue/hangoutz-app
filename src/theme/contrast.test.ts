import { contrastRatio } from './contrast';
import { palette as p } from './tokens';

/**
 * Every text/background pair the components actually use. If you add a new pairing in a
 * component, add it here. AA: 4.5 for normal text, 3.0 for large text (>=18pt bold / 24pt)
 * and for non-text UI such as icons and focus rings.
 */
const TEXT_PAIRS: [string, string, string][] = [
  ['ink on paper', p.ink, p.paper],
  ['ink on paper-2', p.ink, p.paper2],
  ['ink on white', p.ink, p.white],
  ['white on ink', p.white, p.ink],
  ['white on ink-2', p.white, p.ink2],
  ['white on ink-3', p.white, p.ink3],
  ['white on signal (pill label)', p.white, p.signal],
  ['white on signal-deep', p.white, p.signalDeep],
  ['ink on success (plan pill)', p.ink, p.success],
  ['white on canvas', p.white, p.canvas],
  ['white on canvas-dark', p.white, p.canvasDark],
  ['ink on canvas-light', p.ink, p.canvasLight],
  ['muted-ink on canvas-light', p.mutedInk, p.canvasLight],
  ['signal-text on canvas-light', p.signalText, p.canvasLight],
  ['muted on canvas-dark', p.muted, p.canvasDark],
  ['muted on ink', p.muted, p.ink],
  ['muted on ink-2', p.muted, p.ink2],
  ['muted on ink-3', p.muted, p.ink3],
  ['muted-ink on paper', p.mutedInk, p.paper],
  ['muted-ink on paper-2', p.mutedInk, p.paper2],
  ['muted-ink on white', p.mutedInk, p.white],
  ['signalText on paper', p.signalText, p.paper],
  ['signalText on paper-2', p.signalText, p.paper2],
  ['signalText on white', p.signalText, p.white],
  ['signalOnDark on ink', p.signalOnDark, p.ink],
  ['signalOnDark on ink-2', p.signalOnDark, p.ink2],
  ['signalOnDark on ink-3', p.signalOnDark, p.ink3],
  // Spec v2 listing components: confirmed statuses and "Open for registration".
  ['success text on ink-2', p.success, p.ink2],
  ['success text on ink-3', p.success, p.ink3],
  ['successText on paper', p.successText, p.paper],
  ['successText on paper-2', p.successText, p.paper2],
  ['successText on white', p.successText, p.white],
  ['signalOnDark on canvas-dark', p.signalOnDark, p.canvasDark],
  // Reasons (ADR-079).
  ['goldText on goldSoft', p.goldText, p.goldSoft],
  ['goldOnDark on goldDeep', p.goldOnDark, p.goldDeep],
  ['goldText on white', p.goldText, p.white],
  ['goldOnDark on ink-2', p.goldOnDark, p.ink2],
  ['goldOnDark on ink', p.goldOnDark, p.ink],
  ['white on violet pill', p.white, p.violetDeep],
  ['muted on the lightest part of a dark card', p.muted, '#262120'],
  ['white on the top of a red button', p.white, '#DC0A2B'],
];

// prettier-ignore
const BLUSH: [string, string, string][] = [
  // Light mode's own pairs (ADR-099).
  ['ink on blush', p.ink, p.blush],
  ['muted-ink on blush', p.mutedInk, p.blush],
  ['signalText on blush', p.signalText, p.blush],
  ['signalText on blush-deep (icon circle, soft button)', p.signalText, p.blushDeep],
  ['signalDeep on blush-deep (soft button label)', p.signalDeep, p.blushDeep],
  ['ink on blush-deep (plan status)', p.ink, p.blushDeep],
  ['muted-ink on petal', p.mutedInk, p.petal],
  ['signalText on petal', p.signalText, p.petal],
  ['white on the foot of a topic card', p.white, '#5E0616'],
];

const NON_TEXT_PAIRS: [string, string, string][] = [
  ['signal icon on paper', p.signal, p.paper],
  ['signal icon on white', p.signal, p.white],
  ['signal icon on ink', p.signal, p.ink],
  ['signal icon on ink-2', p.signal, p.ink2],
  ['success tick on ink', p.success, p.ink],
  ['successOnLight tick on paper', p.successOnLight, p.paper],
  ['gold edge on white', p.gold, p.white],
  ['gold edge on ink-2', p.gold, p.ink2],
];

describe('colour contrast (WCAG AA)', () => {
  it.each([...TEXT_PAIRS, ...BLUSH])('%s >= 4.5:1', (_name, fg, bg) => {
    expect(contrastRatio(fg, bg)).toBeGreaterThanOrEqual(4.5);
  });

  it.each(NON_TEXT_PAIRS)('%s >= 3:1', (_name, fg, bg) => {
    expect(contrastRatio(fg, bg)).toBeGreaterThanOrEqual(3);
  });

  it('documents why raw signal is not used for small text', () => {
    expect(contrastRatio(p.signal, p.blush)).toBeLessThan(4.5);
    expect(contrastRatio(p.signal, p.ink)).toBeLessThan(4.5);
  });
});
