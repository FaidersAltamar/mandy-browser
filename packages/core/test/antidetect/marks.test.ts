import { describe, expect, it } from 'vitest';
import { arrangeFolders, changedAbout, cleanIdentity, cleanLooks, cleanNotes, cleanOptions, dayKey, dueOf, favoriteUrl, isDay, lookCss, lookFor, ORIGINAL_LOOK } from '../../src';

describe('a profile’s state', () => {
  const states = [{ id: 'a', name: 'Calentando', color: 'gray' as const }];
  const now = new Date(2027, 0, 15, 12).getTime();

  it('starts again with another state: no day to leave it, nothing said of it', () => {
    const was = { state: 'a', since: 1, due: '2027-01-20', remark: 'x', group: 'G' };
    expect(changedAbout(was, { state: 'b' }, now)).toEqual({ state: 'b', since: now, group: 'G' });
    expect(changedAbout(was, { state: null }, now)).toEqual({ group: 'G' });
    expect(changedAbout(was, { state: 'a', tag: 't' }, now)).toEqual({ ...was, tag: 't' });
  });

  it('is late, or due today', () => {
    expect(dueOf({ state: 'a', due: '2027-01-14' }, states, now)).toBe('late');
    expect(dueOf({ state: 'a', due: dayKey(now) }, states, now)).toBe('today');
    expect(dueOf({ state: 'a', due: '2027-01-16' }, states, now)).toBeNull();
    expect(dueOf({ state: 'gone', due: '2027-01-14' }, states, now)).toBeNull();
  });

  it('keeps real days only, and none without a state', () => {
    expect([isDay('2027-02-28'), isDay('2027-02-30'), isDay('mañana')]).toEqual([true, false, false]);
    expect(cleanIdentity({ about: { due: '2027-01-20', remark: 'x' } }).about).toBeUndefined();
  });
});

describe('notes', () => {
  it('makes the one a profile had before the first of several', () => {
    expect(cleanNotes('Cuenta principal')).toEqual([{ id: 'first', title: '', text: 'Cuenta principal', at: 0 }]);
    expect(cleanNotes('  ')).toEqual([]);
    expect(cleanNotes([{ id: 'a', title: ' T ', text: 'x', at: 5 }, { id: 'a', title: 'again', text: '' }, { id: 'b' }])).toEqual([{ id: 'a', title: 'T', text: 'x', at: 5 }]);
  });
});

describe('what a device says', () => {
  it('reads what’s new, and drops what it can’t', () => {
    expect(cleanIdentity({ values: { media: { cameras: 0, microphones: 1, speakers: 1 }, ports: [80, 80, 70_000], webrtc: 'off', dnt: true, mute: 'yes' } }).values).toEqual({
      media: { cameras: 0, microphones: 1, speakers: 1 },
      ports: [80],
      webrtc: 'off',
      dnt: true,
    });
  });
});

describe('favorites and folders', () => {
  it('takes a site’s address, with or without its scheme', () => {
    expect(favoriteUrl('example.com/a')).toBe('https://example.com/a');
    expect(favoriteUrl('http://example.com')).toBe('http://example.com');
    expect([favoriteUrl('javascript://x'), favoriteUrl('dos palabras'), favoriteUrl('')]).toEqual([null, null, null]);
  });
  it('fills in what options saved before lack', () => {
    expect(cleanOptions({ favoritesBar: true })).toMatchObject({ view: 'groups', groups: [], every: [], folders: [], looks: {} });
  });
});

describe('a favorite dragged between folders', () => {
  const folder = (id: string, ...items: string[]) => ({ id, name: id, chordId: null, items });
  const items = (all: { items: string[] }[]) => all.map((f) => f.items.join(''));
  const all = [folder('A', 'a', 'b', 'c'), folder('B', 'd')];
  it('goes before another, last, or out of them all, and is only ever in one', () => {
    expect(items(arrangeFolders(all, 'c', 'A', 'a'))).toEqual(['cab', 'd']);
    expect(items(arrangeFolders(all, 'a', 'B', null))).toEqual(['bc', 'da']);
    expect(items(arrangeFolders(all, 'x', 'B', 'gone'))).toEqual(['abc', 'dx']);
    expect(items(arrangeFolders(all, 'b', null, null))).toEqual(['ac', 'd']);
  });
});

describe('a site’s look', () => {
  const looks = cleanLooks({ '*': { mode: 'dark' }, 'a.example': { ...ORIGINAL_LOOK, sepia: 500 } });
  it('is its own, or every site’s, and never a sign-in page’s', () => {
    expect(lookFor(looks, 'a.example').sepia).toBe(100);
    expect(lookFor(looks, 'b.example').mode).toBe('dark');
    expect(lookFor(looks, 'accounts.google.com')).toEqual(ORIGINAL_LOOK);
  });
  it('turns over only a page that isn’t so already', () => {
    expect(lookCss({ ...ORIGINAL_LOOK, mode: 'dark' }, true)).toBeNull();
    expect(lookCss({ ...ORIGINAL_LOOK, mode: 'dark' }, false)).toContain('invert(1)');
    expect(lookCss(ORIGINAL_LOOK, false)).toBeNull();
  });
});
