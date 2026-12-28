/**
 * Profiles from a spreadsheet (*Importar en masa*): an .xlsx or .csv with a row for each. Read here, with nothing but
 * the platform's own inflate, and never a formula run: a cell is its saved text.
 */
import { MAX_GROUP, MAX_NOTES, parseProxyLine, proxyLoginProblem, tagOf, type ProxyLine } from '@chord/core';

export const SHEET_COLUMNS = ['Nombre', 'Etiqueta', 'Grupo', 'Proxy', 'Cookies', 'Nota'] as const;
export const MAX_SHEET_BYTES = 32 * 1024 * 1024;
const MAX_ROWS = 5000;
/** What one of its files can grow to: a small one can say it's enormous. */
const MAX_PART = 128 * 1024 * 1024;

/* ---------- Its cells ---------- */

const utf8 = (bytes: Uint8Array) => new TextDecoder().decode(bytes);

async function inflated(bytes: Uint8Array<ArrayBuffer>): Promise<Uint8Array> {
  const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_PART) {
      await reader.cancel();
      throw new RangeError('too big');
    }
    parts.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.byteLength;
  }
  return out;
}

/** A zip's files, by name, opened when asked for. */
function zipOf(bytes: Uint8Array): Map<string, () => Promise<string>> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = bytes.byteLength - 22;
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new RangeError('not a zip');
  const files = new Map<string, () => Promise<string>>();
  let at = view.getUint32(end + 16, true);
  for (let n = view.getUint16(end + 10, true); n > 0; n--) {
    if (view.getUint32(at, true) !== 0x02014b50) throw new RangeError('not a zip');
    const [method, size, name, extra, comment, start] = [
      view.getUint16(at + 10, true),
      view.getUint32(at + 20, true),
      view.getUint16(at + 28, true),
      view.getUint16(at + 30, true),
      view.getUint16(at + 32, true),
      view.getUint32(at + 42, true),
    ];
    files.set(utf8(bytes.subarray(at + 46, at + 46 + name)), async () => {
      const from = start + 30 + view.getUint16(start + 26, true) + view.getUint16(start + 28, true);
      const data = bytes.slice(from, from + size);
      if (method !== 0 && method !== 8) throw new RangeError('not a zip Mandy reads');
      return utf8(method === 8 ? await inflated(data) : data);
    });
    at += 46 + name + extra + comment;
  }
  return files;
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const unescaped = (xml: string) =>
  xml.replace(/&(?:#x([\da-f]{1,6})|#(\d{1,7})|(\w+));/gi, (whole, hex?: string, dec?: string, name?: string) => {
    if (name) return ENTITIES[name] ?? whole;
    const point = hex ? parseInt(hex, 16) : Number(dec);
    return point <= 0x10ffff ? String.fromCodePoint(point) : whole;
  });
/** A cell's text, without how it's said in another script (rPh). */
const textIn = (xml: string) => [...xml.replace(/<(?:\w+:)?rPh\b[\s\S]*?<\/(?:\w+:)?rPh>/g, '').matchAll(/<(?:\w+:)?t(?:\s[^>]*)?>([^<]*)<\/(?:\w+:)?t>/g)].map((m) => unescaped(m[1]!)).join('');

async function xlsxRows(bytes: Uint8Array): Promise<string[][]> {
  const files = zipOf(bytes);
  // The first sheet there is: Excel names them in order.
  const [sheet] = [...files.keys()].filter((f) => /^xl\/worksheets\/[^/]+\.xml$/.test(f)).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
  if (!sheet) throw new RangeError('no sheet');
  const shared = [...((await files.get('xl/sharedStrings.xml')?.()) ?? '').matchAll(/<(?:\w+:)?si>([\s\S]*?)<\/(?:\w+:)?si>/g)].map((m) => textIn(m[1]!));
  const rows: string[][] = [];
  for (const [, row] of (await files.get(sheet)!()).matchAll(/<(?:\w+:)?row\b[^>]*?(?<!\/)>([\s\S]*?)<\/(?:\w+:)?row>/g)) {
    const cells: string[] = [];
    let next = 0;
    for (const [, attributes, inside] of row!.matchAll(/<(?:\w+:)?c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?c>)/g)) {
      const letters = /\br="([A-Z]{1,3})\d+"/.exec(attributes!)?.[1];
      const column = letters ? [...letters].reduce((n, l) => n * 26 + l.charCodeAt(0) - 64, 0) - 1 : next;
      next = column + 1;
      if (column >= 50 || !inside) continue;
      const value = unescaped(/<(?:\w+:)?v>([^<]*)<\/(?:\w+:)?v>/.exec(inside)?.[1] ?? '');
      cells[column] = /\bt="s"/.test(attributes!) ? (shared[Number(value)] ?? '') : /\bt="inlineStr"/.test(attributes!) ? textIn(inside) : value;
    }
    rows.push(Array.from(cells, (c) => c ?? ''));
    if (rows.length > MAX_ROWS) break;
  }
  return rows;
}

function csvRows(text: string): string[][] {
  const body = text.replace(/^\uFEFF/, '');
  // Excel writes what your system separates lists with.
  const first = body.split(/\r?\n/, 1)[0]!;
  const separator = [';', '\t', ','].find((s) => first.includes(s)) ?? ',';
  const rows: string[][] = [[]];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < body.length; i++) {
    const c = body[i]!;
    if (quoted) {
      if (c !== '"') cell += c;
      else if (body[i + 1] === '"') cell += body[++i]!;
      else quoted = false;
    } else if (c === '"' && !cell) quoted = true;
    else if (c === separator || c === '\n') {
      rows.at(-1)!.push(cell.replace(/\r$/, ''));
      cell = '';
      if (c === '\n') rows.push([]);
      if (rows.length > MAX_ROWS) break;
    } else cell += c;
  }
  rows.at(-1)!.push(cell);
  return rows;
}

/** Null when it can't be read. */
export async function readSheet(bytes: Uint8Array): Promise<string[][] | null> {
  if (bytes.byteLength > MAX_SHEET_BYTES) return null;
  try {
    return bytes[0] === 0x50 && bytes[1] === 0x4b ? await xlsxRows(bytes) : csvRows(utf8(bytes));
  } catch {
    return null;
  }
}

/* ---------- Its profiles ---------- */

export interface SheetProfile {
  /** As the sheet numbers it. */
  row: number;
  name: string;
  tag: string | null;
  group: string;
  notes: string;
  proxy: ProxyLine | null;
  cookies: string;
  /** Why it can't be made as it is. */
  problem: string | null;
}

const NAMES: Record<string, readonly string[]> = {
  name: ['nombre', 'name', 'nome', 'perfil'],
  tag: ['etiqueta', 'tag'],
  group: ['grupo', 'group'],
  proxy: ['proxy'],
  cookies: ['cookies', 'cookie'],
  notes: ['nota', 'notas', 'anotacion', 'anotaciones', 'annotation', 'anotacao', 'notes'],
};
const heading = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[^a-z]/gi, '')
    .toLowerCase();

/** Its first row names the columns, in any order; null when none is a name. Empty rows are left out. */
export function sheetProfiles(rows: readonly (readonly string[])[]): SheetProfile[] | null {
  const [head = [], ...rest] = rows;
  const at = Object.fromEntries(Object.entries(NAMES).map(([key, names]) => [key, head.findIndex((h) => names.includes(heading(h)))]));
  if (at['name']! < 0) return null;
  const out: SheetProfile[] = [];
  rest.forEach((cells, i) => {
    const cell = (key: string) => (at[key]! < 0 ? '' : (cells[at[key]!] ?? '').trim());
    const [name, line, cookies] = [cell('name').slice(0, 64), cell('proxy'), cell('cookies')];
    const said = [name, line, cookies, cell('tag'), cell('group')].some(Boolean);
    if (!said) return;
    const proxy = line ? parseProxyLine(line) : null;
    out.push({
      row: i + 2,
      name,
      tag: tagOf(cell('tag')),
      group: cell('group').slice(0, MAX_GROUP),
      notes: cell('notes').slice(0, MAX_NOTES),
      proxy,
      cookies,
      // One it says and that can't be read: never made without it, which would show this computer's address.
      problem: !name ? 'Falta el nombre.' : line && !proxy ? 'El proxy no se entiende.' : proxy ? proxyLoginProblem(proxy.proxy, proxy.login) : null,
    });
  });
  return out;
}

/* ---------- The one to fill in ---------- */

function crc32(bytes: Uint8Array): number {
  let crc = ~0;
  for (const b of bytes) {
    crc ^= b;
    for (let k = 0; k < 8; k++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return ~crc >>> 0;
}

/** Files as a zip, uncompressed. */
function zipped(files: readonly (readonly [string, string])[]): Uint8Array<ArrayBuffer> {
  const parts: Uint8Array[] = [];
  const index: Uint8Array[] = [];
  const made = (size: number, fill: (v: DataView) => void) => {
    const bytes = new Uint8Array(size);
    fill(new DataView(bytes.buffer));
    return bytes;
  };
  let at = 0;
  for (const [name, text] of files) {
    const [label, data] = [new TextEncoder().encode(name), new TextEncoder().encode(text)];
    /** What both of its headers say alike. */
    const same = (v: DataView, from: number) => {
      v.setUint16(from, 20, true);
      v.setUint16(from + 8, 0x21, true);
      v.setUint32(from + 10, crc32(data), true);
      v.setUint32(from + 14, data.length, true);
      v.setUint32(from + 18, data.length, true);
      v.setUint16(from + 22, label.length, true);
    };
    const header = made(30, (v) => (v.setUint32(0, 0x04034b50, true), same(v, 4)));
    const entry = made(46, (v) => (v.setUint32(0, 0x02014b50, true), v.setUint16(4, 20, true), same(v, 6), v.setUint32(42, at, true)));
    parts.push(header, label, data);
    index.push(entry, label);
    at += header.length + label.length + data.length;
  }
  const size = index.reduce((n, p) => n + p.length, 0);
  const end = made(22, (v) => (v.setUint32(0, 0x06054b50, true), v.setUint16(8, files.length, true), v.setUint16(10, files.length, true), v.setUint32(12, size, true), v.setUint32(16, at, true)));
  const out = new Uint8Array(at + size + end.length);
  let to = 0;
  for (const part of [...parts, ...index, end]) {
    out.set(part, to);
    to += part.length;
  }
  return out;
}

const escaped = (text: string) => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const OFFICE = 'http://schemas.openxmlformats.org';

/** An .xlsx of these rows, every cell a text. */
export function writeSheet(rows: readonly (readonly string[])[]): Uint8Array<ArrayBuffer> {
  const cells = rows
    .map(
      (row, r) => `<row r="${r + 1}">${row.map((text, c) => `<c r="${String.fromCharCode(65 + c)}${r + 1}" t="inlineStr"><is><t xml:space="preserve">${escaped(text)}</t></is></c>`).join('')}</row>`,
    )
    .join('');
  const type = `${OFFICE}/officeDocument/2006`;
  return zipped([
    [
      '[Content_Types].xml',
      `${XML}<Types xmlns="${OFFICE}/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`,
    ],
    ['_rels/.rels', `${XML}<Relationships xmlns="${OFFICE}/package/2006/relationships"><Relationship Id="r1" Type="${type}/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `${XML}<workbook xmlns="${OFFICE}/spreadsheetml/2006/main" xmlns:r="${type}/relationships"><sheets><sheet name="Perfiles" sheetId="1" r:id="r1"/></sheets></workbook>`],
    [
      'xl/_rels/workbook.xml.rels',
      `${XML}<Relationships xmlns="${OFFICE}/package/2006/relationships"><Relationship Id="r1" Type="${type}/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`,
    ],
    [
      'xl/worksheets/sheet1.xml',
      `${XML}<worksheet xmlns="${OFFICE}/spreadsheetml/2006/main"><cols><col min="1" max="6" width="28" customWidth="1"/></cols><sheetData>${cells}</sheetData></worksheet>`,
    ],
  ]);
}

export const sheetTemplate = (): Uint8Array<ArrayBuffer> => writeSheet([SHEET_COLUMNS]);
