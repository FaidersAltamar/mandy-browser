/**
 * An extension from your computer (Extensions.installLocal): a .zip or a .crx you chose, unpacked in the worker without
 * the store's signatures. A .crx keeps its developer key, so it gets the ID it has everywhere else.
 */
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { idFromKey, localPackage } from '../../src/main/extensions/crx';
import { unpackInWorker } from '../../src/main/extensions/unpack';
import { crx3, keyPair, spki, zip } from '../fixtures/crx';
import { buildUnpackWorker } from '../fixtures/extension-worker';

const developer = keyPair('rsa');
const publisher = keyPair('ec');
const manifest = (extra: Record<string, unknown> = {}) => JSON.stringify({ manifest_version: 3, name: 'Local', version: '2.1', ...extra });

let dir: string;
let workerPath: string;

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'chord-ext-local-'));
  workerPath = await buildUnpackWorker(dir);
}, 60_000);

afterAll(() => rmSync(dir, { recursive: true, force: true, maxRetries: 3 }));

let n = 0;
const dest = () => join(dir, 'Extensions', 'default', 'local', `case-${n++}`);
const unpack = (crx: Buffer, folder: string) => unpackInWorker(workerPath, { crx, id: '', version: '', dest: folder, local: true });
const written = (folder: string) => JSON.parse(readFileSync(join(folder, 'manifest.json'), 'utf8')) as Record<string, unknown>;

describe('localPackage', () => {
  it('passes a .zip through, with no key', () => {
    const archive = zip({ 'manifest.json': manifest() });
    expect(localPackage(archive)).toEqual({ archive, publicKey: null });
  });

  it("finds a .crx's archive and its developer key", () => {
    const archive = zip({ 'manifest.json': manifest() });
    const { archive: inside, publicKey } = localPackage(crx3(archive, developer, [developer, publisher]));
    expect(inside.equals(archive)).toBe(true);
    expect(publicKey && idFromKey(publicKey)).toBe(idFromKey(spki(developer.publicKey)));
  });
});

describe('unpacking an extension from your computer', () => {
  it('unpacks a .zip whose files sit in one folder inside', async () => {
    const folder = dest();
    await unpack(zip({ 'my-extension/manifest.json': manifest(), 'my-extension/popup.html': '<p>hi</p>' }), folder);
    expect(readdirSync(folder).sort()).toEqual(['manifest.json', 'popup.html']);
    expect(written(folder)).toMatchObject({ name: 'Local', version: '2.1' });
  });

  it("gives a .crx's manifest its developer key", async () => {
    const folder = dest();
    await unpack(crx3(zip({ 'manifest.json': manifest() }), developer, [developer, publisher]), folder);
    expect(written(folder).key).toBe(spki(developer.publicKey).toString('base64'));
  });

  it('refuses what is not an extension, and leaves nothing behind', async () => {
    const notZip = dest();
    await expect(unpack(Buffer.from('hello, not a zip'), notZip)).rejects.toThrow(/no es una extensión/);
    const noManifest = dest();
    await expect(unpack(zip({ 'readme.txt': 'hi' }), noManifest)).rejects.toThrow(/manifest\.json/);
    const nameless = dest();
    await expect(unpack(zip({ 'manifest.json': JSON.stringify({ manifest_version: 3 }) }), nameless)).rejects.toThrow(/nombre o la versión/);
    for (const folder of [notZip, noManifest, nameless]) {
      expect(existsSync(folder)).toBe(false);
      expect(existsSync(`${folder}.unzip`)).toBe(false);
    }
  });
});
