import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { ChordDatabase } from '../src/db';

it('clears one profile’s history, its search and its picks, and no other’s', () => {
  const dir = mkdtempSync(join(tmpdir(), 'chord-clear-'));
  const db = new ChordDatabase(join(dir, 'chord.db'));
  try {
    const at = 1_700_000_000_000;
    for (const [profileId, chordId] of [
      ['anti-a', 'a'],
      ['anti-b', 'b'],
    ] as const) {
      db.write([], at, [
        { k: 'visit', profileId, url: `https://${chordId}.example/tienda`, title: 'Tienda', at },
        { k: 'choice', profileId, chordId, text: 'tie', destination: `https://${chordId}.example/tienda`, address: null, at },
      ] as never);
    }
    const found = (profile: string, chord: string) => [
      db.search('', chord, at, profile).history.length,
      db.search('tienda', chord, at, profile).history.length,
      db.search('tie', chord, at, profile).choices.length,
    ];
    expect(found('anti-a', 'a')).toEqual([1, 1, 1]);
    db.clearHistory('anti-a', 'a');
    expect(found('anti-a', 'a')).toEqual([0, 0, 0]);
    expect(found('anti-b', 'b')).toEqual([1, 1, 1]);
  } finally {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
