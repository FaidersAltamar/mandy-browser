import { describe, expect, it } from 'vitest';
import { cleanIdentity, cleanStates, cleanTags, DEFAULT_IDENTITY_SETTINGS, dropTag, marksUsed, putTag, MAX_STATES, namesFrom, STATE_TEMPLATES, suggestedSites, tagName, tagOf } from '../../src';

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

describe('tags of your own', () => {
  it('are kept once each, with an icon there is, and never as one of Mandy’s', () => {
    expect(cleanTags([{ name: ' VIP ', icon: 'user' }, { name: 'VIP', icon: 'ok' }, { name: 'Otro' }, { name: '' }, { name: 'B', icon: 'x' }, null])).toEqual([
      { name: 'VIP', icon: 'user' },
      { name: 'B', icon: 'none' },
    ]);
  });

  it('stay to choose from with no profile, and go from those that had them', () => {
    const made = putTag(putTag({ ...DEFAULT_IDENTITY_SETTINGS, chords: { a: { ...cleanIdentity({}), about: { tag: 'VIP', group: 'G' } } } }, { name: 'VIP', icon: 'ok' }), {
      name: 'VIP',
      icon: 'user',
    });
    expect(made.options?.tags).toEqual([{ name: 'VIP', icon: 'user' }]);
    expect(marksUsed({ identity: { ...made, chords: {} } } as never).tags).toContain('VIP');
    const gone = dropTag(made, 'VIP');
    expect(gone.options?.tags).toEqual([]);
    expect(gone.chords['a']?.about).toEqual({ group: 'G' });
  });
});
