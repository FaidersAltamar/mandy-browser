import { cleanIdentity } from '@chord/core';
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

  it('puts those with no group first, and finds by name, group or note, accents aside', () => {
    const list = (search: string) => listProfiles(profiles, settings, { order: 'mine', search }).map((g) => [g.group, g.profiles.map((p) => p.id)]);
    expect(list('')).toEqual([['', ['b', 'c']], ['Ventas', ['a']]]);
    expect(list('alvaro')).toEqual([['', ['c']]]);
    expect(list('ventas')).toEqual([['Ventas', ['a']]]);
    expect(list('mexico')).toEqual([['Ventas', ['a']]]);
    expect(list('nadie')).toEqual([]);
  });

  it('puts the pinned ones first, out of their group', () => {
    const pinned = { identity: { ...settings.identity, chords: { a: cleanIdentity({ about: { group: 'Ventas', pinned: true } }) } } };
    expect(listProfiles(profiles, pinned, { order: 'mine', search: '' }).map((g) => [g.pinned, g.group, g.profiles.map((p) => p.id)])).toEqual([
      [true, '', ['a']],
      [false, '', ['b', 'c']],
    ]);
  });
});
