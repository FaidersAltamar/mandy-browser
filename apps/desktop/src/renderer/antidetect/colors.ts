import type { PresetId } from '@chord/tokens';

/** The colors a profile is given: the themes its version offers. */
export const COLORS: { id: PresetId; name: string }[] = [
  { id: 'harbor', name: 'Puerto' },
  { id: 'lagoon', name: 'Laguna' },
  { id: 'dusk', name: 'Anochecer' },
  { id: 'aurora', name: 'Aurora' },
  { id: 'ember', name: 'Brasa' },
  { id: 'citrus', name: 'Cítrico' },
  { id: 'meadow', name: 'Pradera' },
];
