import { cleanIdentity, cleanStates, DEFAULT_ANTIDETECT_OPTIONS } from '@chord/core';
import { describe, expect, it } from 'vitest';
import { listProfiles } from '../../../src/renderer/antidetect/order';

const profile = (id: string, name: string, createdAt: number) => ({ id, name, createdAt, profileId: `anti-${id}` });
const profiles = [profile('a', 'Tienda 10', 2), profile('b', 'Tienda 2', 3), profile('c', 'Álvaro', 1)];
const settings = { identity: { every: cleanIdentity(null), chords: { a: cleanIdentity({ about: { group: 'Ventas', notes: 'Cuenta de México' } }) } } };
const names = (order: 'mine' | 'newest' | 'oldest' | 'az' | 'za', search = '') => listProfiles(profiles, { identity: { ...settings.identity, chords: {} } }, { order, search }).flatMap((g) => g.profiles.map((p) => p.name));

describe('the profiles’ list', () => {
  it('orders them, numbers by their value', () => {
    expect(names('mine')).toEqual(['Tienda 10', 'Tienda 2', 'Álvaro']);
    expect(names('newest')).toEqual(['Tienda 2', 'Tienda 10', 'Álvaro']);
    expect(names('oldest')).toEqual(['Álvaro', 'Tienda 10', 'Tienda 2']);
    expect(names('az')).toEqual(['Álvaro', 'Tienda 2', 'Tienda 10']);
    expect(names('za')).toEqual(['Tienda 10', 'Tienda 2', 'Álvaro']);
  });

  it('puts those with no group last, and finds by name, group or note, accents aside', () => {
    const list = (search: string) => listProfiles(profiles, settings, { order: 'mine', search }).map((g) => [g.group, g.profiles.map((p) => p.id)]);
    expect(list('')).toEqual([['Ventas', ['a']], ['', ['b', 'c']]]);
    expect(list('alvaro')).toEqual([['', ['c']]]);
    expect(list('ventas')).toEqual([['Ventas', ['a']]]);
    expect(list('mexico')).toEqual([['Ventas', ['a']]]);
    expect(list('nadie')).toEqual([]);
  });

  it('keeps the groups in the order you gave them, and by name when sorted', () => {
    const grouped = { identity: { ...settings.identity, options: { ...DEFAULT_ANTIDETECT_OPTIONS, groups: ['Ventas', 'Anuncios'] }, chords: { ...settings.identity.chords, b: cleanIdentity({ about: { group: 'Anuncios' } }), c: cleanIdentity({ about: { group: 'Bodega' } }) } } };
    const groups = (order: 'mine' | 'az') => listProfiles(profiles, grouped, { order, search: '' }).map((g) => g.group);
    expect(groups('mine')).toEqual(['Ventas', 'Anuncios', 'Bodega']);
    expect(groups('az')).toEqual(['Anuncios', 'Bodega', 'Ventas']);
  });

  it('puts the pinned ones first, out of their group', () => {
    const pinned = { identity: { ...settings.identity, chords: { a: cleanIdentity({ about: { group: 'Ventas', pinned: true } }) } } };
    expect(listProfiles(profiles, pinned, { order: 'mine', search: '' }).map((g) => [g.pinned, g.group, g.profiles.map((p) => p.id)])).toEqual([
      [true, '', ['a']],
      [false, '', ['b', 'c']],
    ]);
  });

  it('orders by tag and by state, those with none last, and finds by either', () => {
    const states = [{ id: 'x', name: 'Listo', color: 'blue' }, { id: 'y', name: 'En uso', color: 'green' }];
    const marked = { identity: { ...settings.identity, options: { ...DEFAULT_ANTIDETECT_OPTIONS, states: cleanStates(states) }, chords: { a: cleanIdentity({ about: { tag: 'waiting', state: 'y' } }), c: cleanIdentity({ about: { tag: 'ads', state: 'x' } }) } } };
    const ids = (order: 'tag' | 'state' | 'mine', search = '') => listProfiles(profiles, marked, { order, search }).flatMap((g) => g.profiles.map((p) => p.id));
    expect(ids('tag')).toEqual(['c', 'a', 'b']);
    expect(ids('state')).toEqual(['c', 'a', 'b']);
    expect(ids('mine', 'anunciando')).toEqual(['c']);
    expect(ids('mine', 'en uso')).toEqual(['a']);
  });
});
