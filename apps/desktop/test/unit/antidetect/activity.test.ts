import { antidetectProfileId, emptyState, newIdentity, seedOf, type Chord, type State } from '@chord/core';
import { describe, expect, it } from 'vitest';
import { doneBetween } from '../../../src/main/antidetect/activity';

const theme = {
  stops: [{ l: 0.7, c: 0.1, h: 20 }],
  grain: 0,
  appearance: 'auto' as const,
};
const chord = (id: string, more: Partial<Chord> = {}): Chord => ({
  id,
  profileId: antidetectProfileId(id),
  name: id,
  icon: 'x',
  theme,
  rank: 'a0',
  createdAt: 0,
  ...more,
});
function state(chords: Chord[], about: Record<string, object> = {}): State {
  const s = emptyState();
  for (const c of chords) s.chords[c.id] = c;
  s.settings = {
    ...s.settings,
    identity: {
      ...s.settings.identity,
      chords: Object.fromEntries(chords.map((c) => [c.id, { ...newIdentity(seedOf(c.id)), about: about[c.id] ?? {} }])),
    },
  };
  return s;
}
const what = (before: State, after: State) => doneBetween(before, after).map((d) => `${d.name}: ${d.what}`);

describe('the activity', () => {
  it('says what was done to the antidetect profiles, and nothing of the normal spaces', () => {
    const normal = chord('normal', { profileId: 'default' });
    expect(what(state([]), state([chord('A'), normal]))).toEqual(['A: Perfil creado']);
    expect(what(state([chord('A'), normal]), state([]))).toEqual(['A: Eliminado para siempre']);
    expect(what(state([chord('A')]), state([chord('A', { name: 'B' })]))).toEqual(['B: Nombre cambiado: antes, “A”']);
    expect(what(state([chord('A')]), state([chord('A')], { A: { trashed: 5 } }))).toEqual(['A: Enviado a Eliminados']);
    expect(what(state([chord('A')], { A: { trashed: 5 } }), state([chord('A')]))).toEqual(['A: Restaurado']);
    expect(what(state([chord('A')]), state([chord('A')], { A: { group: 'Ventas', notes: 'x' } }))).toEqual(['A: Movido al grupo “Ventas”', 'A: Anotaciones cambiadas']);
  });
});
