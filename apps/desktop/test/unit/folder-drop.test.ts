/** Where a row dropped on or around a folder lands (renderer/shell/tree.ts). */
import { describe, expect, it } from 'vitest';
import { dropsInto, projectAcross, type FlatRow } from '../../src/renderer/shell/tree';

const row = (id: string, kind: FlatRow['kind'], depth = 0, parentId: string | null = null, collapsed = false): FlatRow => ({ id, kind, depth, parentId, collapsed });

describe('dropping on a folder’s row', () => {
  it('goes inside from another list, but for its top edge, and a closed one’s bottom edge', () => {
    expect(dropsInto(0.5, null, true)).toBe(true);
    expect(dropsInto(0.1, null, true)).toBe(false);
    expect(dropsInto(0.9, null, true)).toBe(false);
    expect(dropsInto(0.9, null, false)).toBe(true);
    // The row overlaps the folder with the pointer past it.
    expect(dropsInto(1.4, null, false)).toBe(false);
  });

  it('goes inside within the list until the pointer is at the far edge', () => {
    expect([0.05, 0.5, 0.9].map((y) => dropsInto(y, 'down', false))).toEqual([true, true, false]);
    expect([0.95, 0.5, 0.1].map((y) => dropsInto(y, 'up', false))).toEqual([true, true, false]);
  });
});

describe('dropping a tab from Today around a folder', () => {
  const rows = [row('folder', 'folder'), row('a', 'tab', 1, 'folder'), row('b', 'tab', 1, 'folder'), row('after', 'tab')];

  it('under the folder’s last tab is still in the folder', () => {
    expect(projectAcross(rows, 2, true, 0)).toEqual({ parentId: 'folder', index: 2, depth: 1 });
  });

  it('above the row after the folder is out of it', () => {
    expect(projectAcross(rows, 3, false, 0)).toEqual({ parentId: null, index: 1, depth: 0 });
  });

  it('above the folder is out of it, and a drag to the left changes nothing', () => {
    expect(projectAcross(rows, 0, false, -5)).toEqual({ parentId: null, index: 0, depth: 0 });
    expect(projectAcross(rows, 2, true, -5)).toEqual({ parentId: 'folder', index: 2, depth: 1 });
  });
});
