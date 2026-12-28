/**
 * Installing and updating Web Store extensions, off main (ARCHITECTURE.md
 * §12, performance rule 1): a worker thread verifies the CRX3 (signatures,
 * the developer's and the store's keys, the ID asked for, the hash the store
 * announced), unpacks its ZIP
 * within the size and file limits, checks the manifest's version and writes
 * the developer key into it. A large package (a password manager, an ad
 * blocker) takes seconds of RSA, inflate and file writes; none of it runs on
 * the thread that draws windows. Built as out/main/extension-unpack.js;
 * started for one package and ended after.
 */
import { GIVEN_KEY } from '@chord/core/extension-given-key';
import { createHash } from 'node:crypto';
import { mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parentPort, workerData } from 'node:worker_threads';
import { extractZip, localPackage, verifyCrx3, type ExtractLimits } from './crx';

export interface UnpackJob {
  /** The downloaded package (its memory is handed to the worker, not copied). */
  crx: Uint8Array;
  /** SHA-256 (hex) the Web Store's update service announced for the download, when it did. */
  sha256?: string;
  /** The extension ID the package must be for. */
  id: string;
  /** The version the store said it is; the manifest must agree. */
  version: string;
  /** The version's folder: emptied first, and removed again if anything fails. */
  dest: string;
  /** SHA-256 (hex) of the publisher key: the Web Store's unless a test says otherwise. */
  publisherKeyHash?: string;
  /** Tests only: smaller limits than a real package gets. */
  limits?: ExtractLimits;
  /** A package from your own computer (a .zip or a .crx you chose): not the store's, so `id`, `version` and `sha256` aren't checked. */
  local?: true;
}

export type UnpackReply = { ok: true; files: number } | { ok: false; error: string };

/** The whole job, also callable in-process (benchmarks); the worker is the only caller in the app. */
export async function unpack(job: UnpackJob): Promise<UnpackReply> {
  if (job.local) return unpackLocal(job);
  const crx = Buffer.from(job.crx.buffer, job.crx.byteOffset, job.crx.byteLength);
  let created = false;
  try {
    if (job.sha256 && createHash('sha256').update(crx).digest('hex') !== job.sha256.toLowerCase()) {
      throw new Error('La descarga no coincide con lo que describe Chrome Web Store');
    }
    const { archive, publicKey } = verifyCrx3(crx, job.id, job.publisherKeyHash ? { publisherKeyHash: job.publisherKeyHash } : {});
    await rm(job.dest, { recursive: true, force: true });
    await mkdir(job.dest, { recursive: true });
    created = true;
    const files = extractZip(archive, job.dest, job.limits);
    const manifestPath = join(job.dest, 'manifest.json');
    // Some manifests start with a byte-order mark, which JSON.parse rejects (\s matches it).
    const text = await readFile(manifestPath, 'utf8').catch(() => {
      throw new Error('El paquete no tiene manifest.json.');
    });
    const manifest = JSON.parse(text.replace(/^\s+/, '')) as Record<string, unknown>;
    if (manifest.version !== job.version) throw new Error(`El paquete es la versión ${String(manifest.version)}, no la ${job.version}.`);
    // With its public key in the manifest, the extension keeps the store's ID wherever it's unpacked.
    manifest.key = publicKey.toString('base64');
    // What only Chord writes there (given.ts).
    delete manifest[GIVEN_KEY];
    await writeFile(manifestPath, JSON.stringify(manifest, null, 2));
    return { ok: true, files };
  } catch (error) {
    if (created) await rm(job.dest, { recursive: true, force: true, maxRetries: 3 }).catch(() => undefined);
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}

/**
 * A package of your own, unpacked to `dest`: the folder with its manifest.json, whether that's the archive's top or the
 * one folder in it (a zipped folder). With the developer's key from a CRX in its manifest, it keeps its ID.
 */
async function unpackLocal(job: UnpackJob): Promise<UnpackReply> {
  const file = Buffer.from(job.crx.buffer, job.crx.byteOffset, job.crx.byteLength);
  const scratch = `${job.dest}.unzip`;
  try {
    const { archive, publicKey } = localPackage(file);
    await rm(scratch, { recursive: true, force: true });
    await rm(job.dest, { recursive: true, force: true });
    await mkdir(scratch, { recursive: true });
    let files: number;
    try {
      files = extractZip(archive, scratch, job.limits);
    } catch (error) {
      const why = error instanceof Error ? error.message : String(error);
      throw new Error(why === 'Not a ZIP archive' ? 'Ese archivo no es una extensión: elige un .zip o un .crx.' : why, { cause: error });
    }
    const top = (await readdir(scratch, { withFileTypes: true })).filter((d) => !d.name.startsWith('.') && d.name !== '__MACOSX');
    const inner = top.length === 1 && top[0]!.isDirectory() ? join(scratch, top[0]!.name) : null;
    const hasManifest = async (dir: string) => (await readdir(dir)).includes('manifest.json');
    const root = (await hasManifest(scratch)) ? scratch : inner && (await hasManifest(inner)) ? inner : null;
    if (!root) throw new Error('El paquete no tiene manifest.json: no es una extensión de Chrome.');
    await rename(root, job.dest);
    const manifestPath = join(job.dest, 'manifest.json');
    let manifest: Record<string, unknown>;
    try {
      manifest = JSON.parse((await readFile(manifestPath, 'utf8')).replace(/^\s+/, '')) as Record<string, unknown>;
    } catch {
      throw new Error('El manifest.json del paquete no se puede leer.');
    }
    if (typeof manifest.name !== 'string' || typeof manifest.version !== 'string') throw new Error('Al manifest.json del paquete le faltan el nombre o la versión.');
    if (publicKey && typeof manifest.key !== 'string') manifest.key = publicKey.toString('base64');
    delete manifest[GIVEN_KEY];
    await writeFile(manifestPath, JSON.stringify(manifest, null, 2));
    return { ok: true, files };
  } catch (error) {
    await rm(job.dest, { recursive: true, force: true, maxRetries: 3 }).catch(() => undefined);
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  } finally {
    await rm(scratch, { recursive: true, force: true, maxRetries: 3 }).catch(() => undefined);
  }
}

if (parentPort && (workerData as { chordExtensionUnpack?: UnpackJob } | null)?.chordExtensionUnpack) {
  const port = parentPort;
  void unpack((workerData as { chordExtensionUnpack: UnpackJob }).chordExtensionUnpack).then((reply) => port.postMessage(reply));
}
