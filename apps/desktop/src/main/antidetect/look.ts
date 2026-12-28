/** A new antidetect space's icon and colors: always dark, so it's never taken for a normal one. */
import { lineIconId, type ChordThemeSpec } from '@chord/core';
import { PRESETS, presetStops, type PresetId } from '@chord/tokens';

const ICONS = (['briefcase', 'star', 'bolt', 'leaf', 'heart', 'book', 'code', 'music', 'home'] as const).map(lineIconId);
const isPreset = (value: string): value is PresetId => Object.hasOwn(PRESETS, value);

/** `n`: how many there are already, so the next one has another icon. `color`: a theme preset's id. */
export function antidetectLook(n: number, color: string): { icon: string; theme: ChordThemeSpec } {
  return { icon: ICONS[n % ICONS.length]!, theme: { stops: presetStops(isPreset(color) ? color : 'harbor'), grain: 0.2, appearance: 'dark' } };
}
