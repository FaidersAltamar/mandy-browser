/**
 * The Pinned tree as the sidebar draws it (DESIGN.md §3.2): one flat list of
 * rows, each with its depth, so it can be dragged like a list. Where a drop
 * lands in the tree comes from the row above, the row below, and how far the
 * pointer moved sideways (one level per indent, the way dnd-kit's own
 * sortable tree works).
 */
import { childrenShared, type ChordId, type NodeId, type State } from '@chord/core';

/** One indent level, in px (DESIGN.md §3.2: 12 px per level). */
const INDENT = 12;
/** Indents stop growing past this depth; the tree can go deeper. */
export const MAX_VISUAL_DEPTH = 4;

/** What the sidebar's lists are drawn from: the nodes (a state, or just its nodes). */
export type Nodes = Pick<State, 'nodes'>;

export interface FlatRow {
  id: NodeId;
  /** A split is one row (its tabs show under it when it's opened, but never take drops). */
  kind: 'tab' | 'folder' | 'split';
  depth: number;
  parentId: NodeId | null;
  collapsed: boolean;
}

/**
 * Pinned rows in sidebar order. Children of collapsed folders aren't rows,
 * and neither are the children of `hiding` (a folder being dragged travels
 * closed, as one row).
 */
export function flattenPinned(state: Nodes, chordId: ChordId, hiding: NodeId | null = null): readonly FlatRow[] {
  let byChord = flattened.get(state.nodes);
  if (!byChord) flattened.set(state.nodes, (byChord = new Map()));
  const key = `${chordId}\0${hiding ?? ''}`;
  const known = byChord.get(key);
  if (known) return known;
  const rows: FlatRow[] = [];
  const walk = (parentId: NodeId | null, depth: number) => {
    for (const node of childrenShared(state, chordId, 'pinned', parentId)) {
      const collapsed = node.kind === 'folder' && (node.collapsed || node.id === hiding);
      rows.push({ id: node.id, kind: node.kind, depth, parentId, collapsed });
      if (node.kind === 'folder' && !collapsed) walk(node.id, depth + 1);
    }
  };
  walk(null, 0);
  byChord.set(key, rows);
  return rows;
}

/**
 * Flattened Pinned trees by the nodes they came from: the state is never
 * changed in place, so the same nodes flatten the same way. A sidebar redraws
 * (a scroll, a drag's every move) far more often than its nodes change, and
 * with thousands of pinned tabs a flattening costs milliseconds.
 */
const flattened = new WeakMap<State['nodes'], Map<string, readonly FlatRow[]>>();

export interface Drop {
  parentId: NodeId | null;
  /** Position among the new parent's children. */
  index: number;
  depth: number;
}

/**
 * Where a row lands when dropped at `toIndex` of `rows` (the list without
 * it), having started at `fromDepth` and moved `offset` levels sideways.
 * It can go as deep as the row above allows (inside an open folder, or level
 * with a tab) and no shallower than the row below, so a folder's children
 * stay together.
 */
export function projectDrop(rows: readonly FlatRow[], toIndex: number, fromDepth: number, offset: number): Drop {
  const at = Math.max(0, Math.min(toIndex, rows.length));
  const above = rows[at - 1];
  const below = rows[at];
  const maxDepth = above ? (above.kind === 'folder' && !above.collapsed ? above.depth + 1 : above.depth) : 0;
  const minDepth = below ? Math.min(below.depth, maxDepth) : 0;
  const depth = Math.max(minDepth, Math.min(maxDepth, fromDepth + offset));

  let parentId: NodeId | null = null;
  if (above && depth > 0) {
    if (depth > above.depth) {
      parentId = above.id;
    } else {
      // Climb from the row above to its ancestor at this depth; the drop shares that ancestor's parent.
      const byId = new Map(rows.map((r) => [r.id, r]));
      let row: FlatRow | undefined = above;
      while (row && row.depth > depth) row = row.parentId ? byId.get(row.parentId) : undefined;
      parentId = row?.parentId ?? null;
    }
  }
  const index = rows.slice(0, at).filter((r) => r.parentId === parentId).length;
  return { parentId, index, depth };
}

/** A folder row's edge, as a share of its height: past it, a drop goes beside the folder; before it, inside. */
const FOLDER_EDGE = 0.25;

/**
 * Whether a drop on a folder's row goes inside it. `y`: the pointer's place on the row, from 0 (its top) to 1.
 * `passing`: a row of the same list is on its way past the folder, down or up. It goes inside until the pointer reaches the
 * folder's far edge, where the rows make room and it's past it. From another list (null) nothing makes room: the top edge
 * is above the folder, and a closed one's bottom edge below it (right under an open one is inside it anyway).
 */
export function dropsInto(y: number, passing: 'down' | 'up' | null, collapsed: boolean): boolean {
  if (passing === 'down') return y <= 1 - FOLDER_EDGE;
  if (passing === 'up') return y >= FOLDER_EDGE;
  return y >= FOLDER_EDGE && y <= (collapsed ? 1 - FOLDER_EDGE : 1);
}

/**
 * Where a row from another list lands, dropped on the upper or lower half of row `at`: level with that row, so just under a
 * folder's last tab is still in the folder. `offset`: levels moved to the right, to go deeper.
 */
export function projectAcross(rows: readonly FlatRow[], at: number, below: boolean, offset: number): Drop {
  return projectDrop(rows, at + (below ? 1 : 0), rows[at]?.depth ?? 0, Math.max(0, offset));
}

/** Droppable ids for chords in the switcher: drop a tab there to move it to that chord. */
export const CHORD_DROP = 'chord:';

/** Levels moved sideways for a pointer offset, in whole indents. */
export const levelsFor = (dx: number) => Math.round(dx / INDENT);
