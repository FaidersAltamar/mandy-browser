import { describe, expect, it } from 'vitest';
import { cleanIdentity, changedAbout, PETS, petOf, randomPet } from '../../src';

describe('a profile’s pet', () => {
  it('is the one it was given, or always the same one by its id', () => {
    expect(petOf('a', { pet: 'thor' })).toBe('thor');
    expect(petOf('some-id', undefined)).toBe(petOf('some-id', {}));
    expect(new Set(Array.from({ length: 60 }, (_, i) => petOf(`id-${i}`, undefined))).size).toBe(PETS.length);
  });

  it('is given at random among those used least', () => {
    expect(randomPet(['cookie', 'lulu', 'odin', 'wiri'])).toBe('thor');
    expect(randomPet([], () => 0)).toBe('cookie');
    expect(randomPet([], () => 0.999)).toBe('wiri');
  });

  it('is kept with what’s yours to say of it, and only one there is', () => {
    const identity = { on: true, preset: 'random', seed: 'abcdef0123456789', vectors: [] };
    expect(cleanIdentity({ ...identity, about: { pet: 'lulu' } }).about).toEqual({ pet: 'lulu' });
    expect(cleanIdentity({ ...identity, about: { pet: 'gato' } }).about).toBeUndefined();
    expect(changedAbout({ pet: 'lulu', tag: 'ads' }, { pet: 'wiri' }, 1)).toEqual({ pet: 'wiri', tag: 'ads' });
  });
});
