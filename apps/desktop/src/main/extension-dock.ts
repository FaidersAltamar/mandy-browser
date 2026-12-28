/**
 * Where the floating extensions panel goes over the pages (pure, for tests). It hangs on one edge of the pages' frame,
 * centered at a point along it, and never leaves the frame; let go after a drag, it lands on the nearest edge.
 */
import type { ExtensionDock } from '@chord/core';
import type { Rect } from '@chord/ipc';

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), Math.max(min, max));

/** The panel's rect in the frame (UI units), at its size: on its edge, centered at its point when it fits. */
export function dockRect(frame: Rect, size: { width: number; height: number }, dock: ExtensionDock): Rect {
  const width = Math.min(size.width, frame.width);
  const height = Math.min(size.height, frame.height);
  const across = (start: number, length: number, extent: number) => clamp(start + dock.at * length - extent / 2, start, start + length - extent);
  switch (dock.edge) {
    case 'left':
      return { x: frame.x, y: across(frame.y, frame.height, height), width, height };
    case 'right':
      return { x: frame.x + frame.width - width, y: across(frame.y, frame.height, height), width, height };
    case 'top':
      return { x: across(frame.x, frame.width, width), y: frame.y, width, height };
    case 'bottom':
      return { x: across(frame.x, frame.width, width), y: frame.y + frame.height - height, width, height };
  }
}

/** A rect dragged to `point` (its grab point inside it at `grab`), kept inside the frame. */
export function draggedRect(frame: Rect, size: { width: number; height: number }, point: { x: number; y: number }, grab: { x: number; y: number }): Rect {
  return {
    x: clamp(point.x - grab.x, frame.x, frame.x + frame.width - size.width),
    y: clamp(point.y - grab.y, frame.y, frame.y + frame.height - size.height),
    width: size.width,
    height: size.height,
  };
}

/** Where a panel let go at `rect` lands: the frame's nearest edge, at its center's place along it. */
export function dockAt(frame: Rect, rect: Rect): ExtensionDock {
  const cx = rect.x + rect.width / 2;
  const cy = rect.y + rect.height / 2;
  const distances: [ExtensionDock['edge'], number][] = [
    ['right', frame.x + frame.width - cx],
    ['left', cx - frame.x],
    ['bottom', frame.y + frame.height - cy],
    ['top', cy - frame.y],
  ];
  const [edge] = distances.reduce((best, next) => (next[1] < best[1] ? next : best));
  const vertical = edge === 'left' || edge === 'right';
  const at = vertical ? (cy - frame.y) / Math.max(1, frame.height) : (cx - frame.x) / Math.max(1, frame.width);
  return { edge, at: Math.round(clamp(at, 0, 1) * 1000) / 1000 };
}
