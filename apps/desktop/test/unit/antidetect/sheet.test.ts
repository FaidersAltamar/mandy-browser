import { describe, expect, it } from 'vitest';
import { readSheet, SHEET_COLUMNS, sheetProfiles, sheetTemplate, writeSheet } from '../../../src/renderer/antidetect/sheet';

const csv = (text: string) => readSheet(new TextEncoder().encode(text));

describe('a spreadsheet of profiles', () => {
  it('reads back what it writes', async () => {
    const rows = [
      ['Nombre', 'Nota'],
      ['Tienda <1> & "2"', 'á\nñ'],
    ];
    expect(await readSheet(writeSheet(rows))).toEqual(rows);
    expect(await readSheet(sheetTemplate())).toEqual([[...SHEET_COLUMNS]]);
  });

  it('reads a csv of either separator, quotes and line ends included', async () => {
    expect(await csv('\uFEFFNombre;Nota\r\nA;"uno; ""dos""\nlínea"\r\n')).toEqual([['Nombre', 'Nota'], ['A', 'uno; "dos"\nlínea'], ['']]);
    expect(await csv('Name,Tag\nA,B')).toEqual([
      ['Name', 'Tag'],
      ['A', 'B'],
    ]);
  });

  it('is null for what it can’t read', async () => {
    expect(await readSheet(new Uint8Array([0x50, 0x4b, 3, 4, 0, 0]))).toBeNull();
  });

  it('takes the columns by name, in either language and any order, and says what’s wrong with a row', () => {
    const rows = sheetProfiles([['Proxy', 'NAME', 'Tag', 'Annotation'], ['proxy.example:8080:yo:clave', 'Uno', 'Bloqueado', 'hola'], [], ['', '', '', ''], ['esto no', 'Dos'], ['', '', 'Mía']])!;
    expect(rows.map((r) => [r.row, r.name, r.tag, r.problem])).toEqual([
      [2, 'Uno', 'blocked', null],
      [5, 'Dos', null, 'El proxy no se entiende.'],
      [6, '', 'Mía', 'Falta el nombre.'],
    ]);
    expect(rows[0]!.proxy?.login).toEqual({ username: 'yo', password: 'clave' });
    expect(rows[0]!.notes).toBe('hola');
    expect(sheetProfiles([['Proxy'], ['a']])).toBeNull();
  });
});
