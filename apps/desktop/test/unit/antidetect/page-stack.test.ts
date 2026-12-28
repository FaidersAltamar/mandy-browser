import { describe, expect, it } from 'vitest';
import { PageStack, pagesRect, placeOfView } from '../../../src/main/antidetect/page-stack';

describe('the antidetect version’s pages', () => {
  it('go where each belongs', () => {
    expect(['general', 'new', 'anti-1/info', 'bulk', 'activity', 'select', 'card'].map(placeOfView)).toEqual(['page', 'page', 'page', 'dialog', 'drawer', 'beside', 'card']);
    const size = { width: 1200, height: 800 };
    expect(pagesRect('dialog', size, 260)).toEqual({ x: 0, y: 0, width: 1200, height: 800 });
    expect(pagesRect('page', size, 260)).toEqual({ x: 0, y: 80, width: 1200, height: 720 });
    expect(pagesRect('beside', size, 260)).toEqual({ x: 260, y: 80, width: 940, height: 720 });
    // A card never goes past the window's end, nor over its bars.
    expect(pagesRect('card', size, 260, { top: 790, height: 200 })).toMatchObject({ x: 260, y: 600, height: 200 });
    expect(pagesRect('card', size, 260, { top: 10, height: 200 }).y).toBe(80);
  });

  it('go back and forward between them, and back to the tabs', () => {
    const s = new PageStack();
    s.open('general');
    s.open('proxies');
    expect(s.bar).toEqual({ view: 'proxies', place: 'page', forward: false });
    s.go(false);
    expect(s.bar).toEqual({ view: 'general', place: 'page', forward: true });
    s.go(true);
    expect(s.front?.view).toBe('proxies');
    s.go(false);
    s.go(false);
    expect(s.front).toBeNull();
    expect(s.bar).toBeNull();
  });

  it('keep the page under a box', () => {
    const s = new PageStack();
    s.open('select');
    s.open('tag', ['a', 'b']);
    expect(s.front).toMatchObject({ view: 'tag', ids: ['a', 'b'] });
    expect(s.bar?.view).toBe('select');
    // The page is still seen under it, beside the panel and below the bars.
    expect(s.told(260)?.under).toMatchObject({ view: 'select', x: 260, y: 80 });
    s.close();
    expect(s.told(260)?.under).toBeNull();
    expect(s.front?.view).toBe('select');
    s.close();
    expect(s.front).toBeNull();
  });

  it('leave the trash and the selection out of the way back', () => {
    const s = new PageStack();
    s.open('deleted');
    s.open('general');
    s.go(false);
    expect(s.front).toBeNull();
  });
});
