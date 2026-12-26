import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { useState } from 'react';

import { initials } from '../Avatar';
import { ChipGroup } from '../ChipGroup';
import { friendStackLabel } from '../FriendStack';
import { HeartButton } from '../HeartButton';
import { parseGlyphs, spokenText } from '../InlineGlyphHeadline';
import { PillButton } from '../PillButton';
import { placeMeta } from '../PlaceCard';

describe('pure helpers', () => {
  it('parses glyph tokens and speaks only the words', () => {
    const t = 'Find the spot {arrow} and go again {loop}';
    expect(parseGlyphs(t).map((s) => s.kind)).toEqual(['text', 'glyph', 'text', 'glyph']);
    expect(spokenText(t)).toBe('Find the spot and go again');
    // Unknown tokens are left as text, not swallowed.
    expect(spokenText('Hi {nope}')).toBe('Hi {nope}');
  });

  it('labels friend overlap like the spec ("Aisha, Ben +1 hearted this")', () => {
    expect(friendStackLabel(['Aisha', 'Ben', 'Chloe'], 3, 'hearted this')).toBe(
      'Aisha, Ben +1 hearted this',
    );
    expect(friendStackLabel(['Aisha'], 1, 'hearted this')).toBe('Aisha hearted this');
    expect(friendStackLabel(['Aisha', 'Ben'], 9, 'want to go')).toBe('Aisha, Ben +7 want to go');
  });

  it('makes initials', () => {
    expect(initials('Aisha Rahman')).toBe('AR');
    expect(initials('ben')).toBe('B');
    expect(initials('  ')).toBe('?');
  });

  it('formats place meta', () => {
    expect(
      placeMeta({
        id: '1',
        name: 'x',
        category: 'cafe',
        area: 'Clementi',
        nearestMrtCode: 'EW23',
        walkMinutes: 4,
        priceBand: 2,
        tags: [],
      }),
    ).toBe('Clementi · EW23 4 min · $10 – $25');
    expect(
      placeMeta({ id: '1', name: 'x', category: 'outdoor', area: 'Dover', priceBand: 0, tags: [] }),
    ).toBe('Dover · Free');
  });
});

describe('PillButton', () => {
  it('fires onPress, and not when disabled', async () => {
    const onPress = jest.fn();
    await render(
      <>
        <PillButton label="Go" onPress={onPress} />
        <PillButton label="Nope" onPress={onPress} disabled />
      </>,
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Go' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Nope' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});

describe('ChipGroup', () => {
  function Harness({ multiple }: { multiple: boolean }) {
    const [sel, setSel] = useState<string[]>(['a']);
    return (
      <ChipGroup
        multiple={multiple}
        options={[
          { value: 'a', label: 'Alpha' },
          { value: 'b', label: 'Beta' },
        ]}
        selected={sel}
        onChange={setSel}
      />
    );
  }

  it('multi-select toggles independently', async () => {
    await render(<Harness multiple />);
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Beta' }));
    expect(screen.getByRole('checkbox', { name: 'Alpha', checked: true })).toBeTruthy();
    expect(screen.getByRole('checkbox', { name: 'Beta', checked: true })).toBeTruthy();
  });

  it('single-select replaces the selection', async () => {
    await render(<Harness multiple={false} />);
    await fireEvent.press(screen.getByRole('radio', { name: 'Beta' }));
    expect(screen.getByRole('radio', { name: 'Beta', selected: true })).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'Alpha', selected: false })).toBeTruthy();
  });
});

// RNTL's `checked` query filter only covers checkbox/radio/switch, so read toggle state directly.
const heartState = (name: string) =>
  (
    screen.getByRole('togglebutton', { name }).props as {
      accessibilityState?: { checked?: boolean };
    }
  ).accessibilityState?.checked;

describe('HeartButton', () => {
  it('flips optimistically and rolls back when the save fails', async () => {
    let reject: (e: Error) => void = () => undefined;
    const onError = jest.fn();
    await render(
      <HeartButton
        hearted={false}
        subject="Kopi Corner"
        onError={onError}
        onToggle={() => new Promise((_, r) => (reject = r))}
      />,
    );
    await fireEvent.press(screen.getByRole('togglebutton', { name: 'Heart Kopi Corner' }));
    expect(heartState('Heart Kopi Corner')).toBe(true);

    await act(async () => reject(new Error('offline')));
    expect(heartState('Heart Kopi Corner')).toBe(false);
    expect(onError).toHaveBeenCalledTimes(1);
  });

  it('settles when the parent confirms the new value', async () => {
    function Harness() {
      const [on, setOn] = useState(false);
      return <HeartButton hearted={on} subject="x" onToggle={(next) => setOn(next)} />;
    }
    await render(<Harness />);
    await fireEvent.press(screen.getByRole('togglebutton', { name: 'Heart x' }));
    expect(heartState('Heart x')).toBe(true);
    await fireEvent.press(screen.getByRole('togglebutton', { name: 'Heart x' }));
    expect(heartState('Heart x')).toBe(false);
  });
});
