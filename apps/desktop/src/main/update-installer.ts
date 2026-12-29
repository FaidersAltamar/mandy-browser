/**
 * In-app updates on macOS, Windows (the per-user installer) and the Linux AppImage
 * (ARCHITECTURE.md §14.4). When the update check (updates.ts) finds a newer
 * release, this downloads it in the background, but only once the release's
 * manifest passes Chord's Ed25519 check (update-signing.ts). electron-updater
 * then checks the download against the manifest's sha512, and "Restart to
 * update" installs it and reopens Chord.
 *
 * On macOS, Squirrel also checks that the new copy is signed by who signed this
 * one, so an ad-hoc build only says a new version is out. It needs no notarizing:
 * what Mandy downloads itself isn't quarantined.
 *
 * The .deb and .rpm (their package managers should update them), copies run from
 * an unpacked folder or a disk image, and any build without the signing key stay
 * notify-only.
 */
import { accessSync, constants, existsSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { app, autoUpdater as squirrel, session } from 'electron';
import { autoUpdater, Provider, type AppUpdater, type ProgressInfo, type ResolvedUpdateFileInfo, type UpdateInfo } from 'electron-updater';
import { NET_SESSION_NAME } from 'electron-updater/out/electronHttpExecutor';
import { parseUpdateInfo, resolveFiles, type ProviderRuntimeOptions } from 'electron-updater/out/providers/Provider';
import { ownAppImage } from './app-image';
import { proxies } from './proxy';
import type { Release } from './releases';
import { UPDATE_PUBLIC_KEY } from './update-key';
import { RELEASE_DOWNLOADS, downloadsFor, manifestFor, signatureFile, verifyManifest } from './update-signing';

/** Squirrel unpacks the download and checks its signature: seconds, but on a busy old Mac. */
const SQUIRREL_LIMIT_MS = 5 * 60_000;

interface ChordFeed {
  provider: 'custom';
  updateProvider: typeof SignedReleaseProvider;
  /** The release's download folder. */
  downloads: string;
  manifest: string;
  publicKey: string;
}

/** Reads one release's manifest and refuses it unless it's signed with Chord's update key. */
class SignedReleaseProvider extends Provider<UpdateInfo> {
  constructor(
    private readonly feed: ChordFeed,
    _updater: AppUpdater,
    runtimeOptions: ProviderRuntimeOptions,
  ) {
    // GitHub's downloads answer one byte range per request, as electron-updater's own GitHub provider assumes.
    super({ ...runtimeOptions, isUseMultipleRangeRequest: false });
  }

  async getLatestVersion(): Promise<UpdateInfo> {
    const url = new URL(this.feed.manifest, this.feed.downloads);
    const [manifest, signature] = await Promise.all([this.httpRequest(url), this.httpRequest(new URL(signatureFile(this.feed.manifest), this.feed.downloads))]);
    if (!manifest || !signature || !verifyManifest(manifest, signature, this.feed.publicKey)) {
      throw new Error(`${this.feed.manifest} isn't signed with Chord's update key`);
    }
    return parseUpdateInfo(manifest, this.feed.manifest, url);
  }

  resolveFiles(info: UpdateInfo): ResolvedUpdateFileInfo[] {
    return resolveFiles(info, new URL(this.feed.downloads));
  }
}

/** Whether the .app around this executable can be swapped: not on its disk image, nor where macOS runs a copy just downloaded from. */
function replaceable(execPath: string): boolean {
  const bundle = resolve(execPath, '../../..');
  if (!bundle.endsWith('.app') || bundle.startsWith('/Volumes/') || bundle.includes('/AppTranslocation/')) return false;
  try {
    accessSync(bundle, constants.W_OK);
    accessSync(dirname(bundle), constants.W_OK);
    return true;
  } catch {
    return false;
  }
}

/** Squirrel's word that it has the update, checked and ready: electron-updater's own promise ends as it hands over the file. Listened for from before the download. */
function squirrelTakes(): { taken(): Promise<void>; stop(): void } {
  let took = () => undefined as void;
  let failed = (_error: Error) => undefined as void;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const answer = new Promise<void>((resolve, reject) => {
    took = () => resolve();
    failed = (error) => reject(error);
  });
  // Heard even when the download fails first.
  answer.catch(() => undefined);
  squirrel.once('update-downloaded', took);
  squirrel.once('error', failed);
  return {
    taken: () => {
      timer = setTimeout(() => failed(new Error('Squirrel didn’t answer')), SQUIRREL_LIMIT_MS);
      return answer;
    },
    stop: () => {
      clearTimeout(timer);
      squirrel.off('update-downloaded', took);
      squirrel.off('error', failed);
    },
  };
}

export class UpdateInstaller {
  private readonly manifest = manifestFor(process.platform, process.arch);
  /** Development and E2E only: a test key and a local download folder. */
  private readonly publicKey = app.isPackaged ? UPDATE_PUBLIC_KEY : (process.env['CHORD_UPDATE_PUBLIC_KEY'] ?? '');
  private readonly downloads = app.isPackaged ? RELEASE_DOWNLOADS : process.env['CHORD_UPDATE_DOWNLOADS'];
  private updater: AppUpdater | null = null;
  private readyVersion: string | null = null;

  /** Whether this copy installs updates itself (otherwise it only says a new version is out). */
  readonly supported: boolean = Boolean(this.manifest && this.publicKey.trim() && this.downloads) && this.installable();

  /** The version waiting for a restart, if any. */
  get ready(): string | null {
    return this.readyVersion;
  }

  /** Download and verify a release in the background. Resolves when it's ready to install; rejects if it can't be. */
  async prepare(release: Release, onProgress: (percent: number) => void): Promise<void> {
    if (!this.supported) throw new Error('This copy of Chord can’t install updates itself');
    if (this.readyVersion === release.version) return;
    const updater = this.configure();
    const feed: ChordFeed = {
      provider: 'custom',
      updateProvider: SignedReleaseProvider,
      downloads: downloadsFor(release.tag, this.downloads),
      manifest: this.manifest!,
      publicKey: this.publicKey,
    };
    updater.setFeedURL(feed as unknown as Parameters<AppUpdater['setFeedURL']>[0]);
    const progress = (info: ProgressInfo) => onProgress(Math.round(info.percent));
    updater.on('download-progress', progress);
    const mac = process.platform === 'darwin' ? squirrelTakes() : null;
    try {
      // electron-updater downloads through a session of its own, made here first so the proxy for every chord is in
      // place before its first request (otherwise it would make it lazily, and ask at once).
      await proxies.ready(session.fromPartition(NET_SESSION_NAME, { cache: false }));
      const result = await updater.checkForUpdates();
      if (!result?.isUpdateAvailable || !result.downloadPromise) throw new Error(`Release ${release.tag} has no update for this build`);
      await result.downloadPromise;
      await mac?.taken();
      this.readyVersion = release.version;
    } finally {
      mac?.stop();
      updater.off('download-progress', progress);
    }
  }

  /** Quit, install the downloaded update, and reopen Chord. Development builds stop at "ready": their download is a test file. */
  restart(): void {
    if (!app.isPackaged || !this.readyVersion || !this.updater) return;
    if (process.platform !== 'darwin') return this.updater.quitAndInstall(true, true);
    this.restarting = true;
    app.quit();
  }

  /** macOS, after *Restart to update*: Squirrel ends Chord, puts the new one in its place and opens it. False: nothing to install so. */
  installAtQuit(): boolean {
    if (!this.restarting || !this.updater) return false;
    this.updater.quitAndInstall();
    return true;
  }
  private restarting = false;

  /**
   * Chord was started again as it quits (#826): which file to start once it's gone; null when an update's installer does it.
   *
   * - **After *Restart to update*** Windows' installer waits for Chord to go and opens the new one. An AppImage is replaced at
   *   once, and the new one starts while the old still saves. That one finds Chord running, ends, and is how Chord got here:
   *   so it's started again, where it is now.
   * - **On macOS** Squirrel waits for Chord to go, and one started meanwhile would be replaced as it runs: it isn't started.
   * - **One that only waits** would be installed as Chord goes, from under the one that starts. It waits for the next quit.
   */
  startAgain(): { execPath?: string } | null {
    if (process.platform === 'darwin' && this.readyVersion) return null;
    const updater = app.isPackaged && this.readyVersion ? (this.updater as (AppUpdater & { quitAndInstallCalled?: boolean }) | null) : null;
    if (updater?.quitAndInstallCalled) {
      if (process.platform === 'win32') return null;
    } else if (updater) updater.autoInstallOnAppQuit = false;
    const execPath = this.appImage ?? ownAppImage();
    return execPath ? { execPath } : {};
  }

  /** Where an update has put this AppImage, if it isn't where it was (its name has the version). */
  private appImage: string | null = null;

  /** An installed copy: the Windows installer's uninstaller sits beside Chord.exe; an AppImage says where it is; a Mac one is in a folder it can be replaced in. */
  private installable(): boolean {
    if (!app.isPackaged) return process.platform === 'win32'; // E2E stops at "ready", so nothing is installed
    if (process.platform === 'win32') return existsSync(join(dirname(process.execPath), `Uninstall ${app.getName()}.exe`));
    if (process.platform === 'darwin') return replaceable(process.execPath);
    return process.platform === 'linux' && ownAppImage() !== undefined;
  }

  private configure(): AppUpdater {
    if (this.updater) return this.updater;
    const updater = autoUpdater;
    updater.autoDownload = true;
    // An update that's ready also installs when you quit, as in Chrome (never in development, whose download is a test file).
    updater.autoInstallOnAppQuit = app.isPackaged;
    // Only the blocks that changed are downloaded (the installer's .blockmap; an AppImage carries its
    // own). What they make is still checked against the signed manifest's SHA-512, and anything that
    // goes wrong falls back to the whole file. The web installer isn't used.
    // On a Mac that would keep a second copy of every download.
    updater.disableDifferentialDownload = process.platform === 'darwin';
    updater.disableWebInstaller = true;
    updater.logger = null;
    // electron-updater reports failures as 'error' events too; prepare() already rejects with them.
    updater.on('error', () => undefined);
    (updater as unknown as NodeJS.EventEmitter).on('appimage-filename-updated', (path: string) => (this.appImage = path));
    if (!app.isPackaged) {
      // Development reads its config from a file it names itself; this one only names the download cache.
      const config = join(app.getPath('userData'), 'dev-app-update.yml');
      writeFileSync(config, 'provider: generic\nurl: http://127.0.0.1/\nupdaterCacheDirName: chord-dev-updater\n');
      updater.forceDevUpdateConfig = true;
      updater.updateConfigPath = config;
    }
    this.updater = updater;
    return updater;
  }
}
