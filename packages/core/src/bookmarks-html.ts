/**
 * Pinned tabs and favorites as a Netscape bookmarks file (Zigzag's "Export your data"): the HTML every browser imports.
 * Each chord is a folder with its pinned tabs and folders inside; favorites have a folder of their own. Pure.
 */
import type { NodeId, State } from './model';
import { children } from './nodes';
import { sortedChords, sortedFavorites } from './select';

const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const seconds = (ms: number) => Math.floor(ms / 1000);

/** The file's text, and how many bookmarks it holds. */
export function bookmarksHtml(state: State, now = Date.now()): { html: string; count: number } {
  let count = 0;
  const lines: string[] = [
    '<!DOCTYPE NETSCAPE-Bookmark-file-1>',
    '<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">',
    '<TITLE>Marcadores</TITLE>',
    '<H1>Marcadores</H1>',
    '<DL><p>',
  ];
  const link = (pad: string, url: string, title: string, at: number) => {
    if (!/^https?:/i.test(url)) return;
    count++;
    lines.push(`${pad}<DT><A HREF="${escape(url)}" ADD_DATE="${seconds(at)}">${escape(title || url)}</A>`);
  };
  const folder = (pad: string, title: string, at: number, inside: () => void) => {
    lines.push(`${pad}<DT><H3 ADD_DATE="${seconds(at)}">${escape(title)}</H3>`, `${pad}<DL><p>`);
    inside();
    lines.push(`${pad}</DL><p>`);
  };
  const pinned = (chordId: string, parentId: NodeId | null, pad: string) => {
    for (const node of children(state, chordId, 'pinned', parentId)) {
      if (node.kind === 'folder') folder(pad, node.title, node.createdAt, () => pinned(chordId, node.id, `${pad}    `));
      else if (node.kind === 'split') pinned(chordId, node.id, pad);
      else link(pad, node.pinnedUrl ?? node.url, node.customTitle ?? node.title, node.createdAt);
    }
  };
  const favorites = sortedFavorites(state);
  if (favorites.length) folder('    ', 'Favoritos', now, () => favorites.forEach((f) => link('        ', f.url, f.title, f.createdAt)));
  for (const chord of sortedChords(state)) folder('    ', chord.name, chord.createdAt, () => pinned(chord.id, null, '        '));
  lines.push('</DL><p>', '');
  return { html: lines.join('\n'), count };
}
