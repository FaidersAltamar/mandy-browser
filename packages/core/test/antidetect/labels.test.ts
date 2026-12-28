import { describe, expect, it } from 'vitest';
import { cleanIdentity, cleanStates, MAX_STATES, namesFrom, platformStart, STATE_TEMPLATES, suggestedSites, tagName, tagOf } from '../../src';

describe('how profiles are told apart', () => {
  it('a tag is one of Mandy’s by its name, or your own words', () => {
    expect(tagOf('calentando')).toBe('warming');
    expect(tagOf('warming')).toBe('warming');
    expect(tagOf('  Cliente   VIP ')).toBe('Cliente VIP');
    expect(tagOf('  ')).toBeNull();
    expect([tagName('blocked'), tagName('Cliente VIP')]).toEqual(['Bloqueado', 'Cliente VIP']);
  });

  it('states are kept whole, and only so many', () => {
    const states = Array.from({ length: 20 }, (_, i) => ({ id: `s${i}`, name: `E${i}`, color: 'blue' }));
    expect(cleanStates(states)).toHaveLength(MAX_STATES);
    expect(cleanStates([{ id: 'a', name: ' ', color: 'red' }, { id: 'b', name: 'B', color: 'nope' }, { id: 'b', name: 'C' }, null])).toEqual([{ id: 'b', name: 'B', color: 'gray' }]);
    for (const t of STATE_TEMPLATES) expect(cleanStates(t.states.map(([name, color], i) => ({ id: `${i}`, name, color })))).toHaveLength(t.states.length);
  });

  it('a platform gives its start page and its sites', () => {
    expect(platformStart('meta')).toBe('https://www.facebook.com/');
    expect(platformStart(undefined)).toBeNull();
    expect(suggestedSites('meta').map((s) => s.title)).toContain('Anuncios');
    expect(suggestedSites(undefined).map((s) => s.title)).toEqual(['Iphey', 'Pixelscan']);
  });

  it('are kept with the profile, but for what isn’t there', () => {
    expect(cleanIdentity({ about: { tag: 'Anunciando', state: 'x-1', platform: 'meta' } }).about).toEqual({ tag: 'ads', state: 'x-1', platform: 'meta' });
    expect(cleanIdentity({ about: { tag: ' ', state: 'no válido', platform: 'otra' } }).about).toBeUndefined();
  });

  it('numbers new names from where you say', () => {
    expect(namesFrom(' Tienda ', 5, ['a', 'b'])).toEqual({ a: 'Tienda #5', b: 'Tienda #6' });
  });
});
