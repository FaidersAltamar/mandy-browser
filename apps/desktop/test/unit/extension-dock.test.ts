import { describe, expect, it } from 'vitest';
import { dockAt, dockRect, draggedRect } from '../../src/main/extension-dock';

const frame = { x: 200, y: 10, width: 1000, height: 800 };

describe('the floating extensions panel', () => {
  it('hangs on its edge, centered at its point', () => {
    expect(dockRect(frame, { width: 20, height: 60 }, { edge: 'right', at: 0.5 })).toEqual({ x: 1180, y: 380, width: 20, height: 60 });
    expect(dockRect(frame, { width: 60, height: 20 }, { edge: 'bottom', at: 0.25 })).toEqual({ x: 420, y: 790, width: 60, height: 20 });
    expect(dockRect(frame, { width: 20, height: 60 }, { edge: 'left', at: 0.5 }).x).toBe(200);
    expect(dockRect(frame, { width: 60, height: 20 }, { edge: 'top', at: 0.5 }).y).toBe(10);
  });

  it('never leaves the frame at the ends of an edge', () => {
    expect(dockRect(frame, { width: 20, height: 60 }, { edge: 'right', at: 0 }).y).toBe(10);
    expect(dockRect(frame, { width: 20, height: 60 }, { edge: 'right', at: 1 }).y).toBe(750);
  });

  it('keeps the handle inside the open panel at the same point', () => {
    const handle = dockRect(frame, { width: 12, height: 64 }, { edge: 'right', at: 0.9 });
    const panel = dockRect(frame, { width: 56, height: 300 }, { edge: 'right', at: 0.9 });
    expect(panel.y).toBeLessThanOrEqual(handle.y);
    expect(panel.y + panel.height).toBeGreaterThanOrEqual(handle.y + handle.height);
  });

  it('follows the pointer inside the frame while dragged', () => {
    expect(draggedRect(frame, { width: 50, height: 100 }, { x: 600, y: 400 }, { x: 10, y: 20 })).toEqual({ x: 590, y: 380, width: 50, height: 100 });
    expect(draggedRect(frame, { width: 50, height: 100 }, { x: 0, y: 2000 }, { x: 10, y: 20 })).toEqual({ x: 200, y: 710, width: 50, height: 100 });
  });

  it('lands on the nearest edge, where its center was along it', () => {
    expect(dockAt(frame, { x: 1150, y: 200, width: 40, height: 100 })).toEqual({ edge: 'right', at: 0.3 });
    expect(dockAt(frame, { x: 210, y: 400, width: 40, height: 100 })).toEqual({ edge: 'left', at: 0.55 });
    expect(dockAt(frame, { x: 650, y: 760, width: 100, height: 40 }).edge).toBe('bottom');
    expect(dockAt(frame, { x: 650, y: 15, width: 100, height: 40 })).toEqual({ edge: 'top', at: 0.5 });
  });
});
