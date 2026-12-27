import { describe, expect, it } from 'vitest';
import { chordIconLabel, chordIconText, LINE_ICON_NAMES, lineIconId, lineIconOf } from '../src';

describe('chord icons', () => {
  it('a drawn icon is saved by name, and reads as its emoji where only text shows', () => {
    expect(lineIconId('home')).toBe('i:home');
    expect(lineIconOf('i:home')).toBe('home');
    expect(chordIconText('i:briefcase')).toBe('💼');
    expect(chordIconLabel('i:briefcase')).toBe('Maletín');
  });

  it('a typed character, or a name Mandy doesn’t draw, stays as it is', () => {
    expect(lineIconOf('W')).toBeNull();
    expect(lineIconOf('i:unicorn')).toBeNull();
    expect(lineIconOf('i:toString')).toBeNull();
    expect(chordIconText('✦')).toBe('✦');
    expect(chordIconText('i:unicorn')).toBe('i:unicorn');
  });

  it('every drawn icon fits a chord’s icon field', () => {
    for (const name of LINE_ICON_NAMES) expect(lineIconId(name).length).toBeLessThanOrEqual(16);
  });
});
