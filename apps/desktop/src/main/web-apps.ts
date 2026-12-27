/**
 * Install as App (Zigzag's web apps, macOS): a small app of its own in ~/Applications/Mandy Apps, with the site's
 * name and icon, for the Dock, Launchpad and Spotlight. It holds no browser: opening it hands the site to Mandy,
 * which opens it with your sign-ins, extensions and blocking.
 */
import { execFile } from 'node:child_process';
import { chmod, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';

const run = promisify(execFile);

export const WEB_APPS_DIR = join(homedir(), 'Applications', 'Mandy Apps');

const xml = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const shellQuote = (text: string) => `'${text.replace(/'/g, `'\\''`)}'`;

/** The running Mandy's .app bundle, which the little app hands its site to. */
export function mandyBundle(execPath = process.execPath): string | null {
  const at = execPath.indexOf('.app/');
  return at < 0 ? null : execPath.slice(0, at + 4);
}

/** A name the Finder takes: no slashes or colons, not empty. */
export function appName(title: string, host: string): string {
  const name = title
    .replace(/[/:\\]/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60);
  return name || host;
}

/** Makes (or replaces) the app; returns its path. `icon`: PNG bytes, made into the app's icon when given. */
export async function installWebApp(options: { url: string; name: string; host: string; icon: Uint8Array | null; bundle: string }): Promise<string> {
  const app = join(WEB_APPS_DIR, `${options.name}.app`);
  await rm(app, { recursive: true, force: true });
  const macos = join(app, 'Contents', 'MacOS');
  const resources = join(app, 'Contents', 'Resources');
  await mkdir(macos, { recursive: true });
  await mkdir(resources, { recursive: true });
  const launcher = join(macos, 'launcher');
  await writeFile(launcher, `#!/bin/sh\nexec /usr/bin/open -a ${shellQuote(options.bundle)} ${shellQuote(options.url)}\n`);
  await chmod(launcher, 0o755);
  const hasIcon = options.icon
    ? await makeIcon(options.icon, join(resources, 'icon.icns')).then(
        () => true,
        () => false,
      )
    : false;
  const id = `io.github.faidersaltamar.mandy.app.${options.host.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}`;
  await writeFile(
    join(app, 'Contents', 'Info.plist'),
    `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleName</key><string>${xml(options.name)}</string>
  <key>CFBundleDisplayName</key><string>${xml(options.name)}</string>
  <key>CFBundleIdentifier</key><string>${xml(id)}</string>
  <key>CFBundleExecutable</key><string>launcher</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleShortVersionString</key><string>1.0</string>
  <key>LSUIElement</key><true/>
  ${hasIcon ? '<key>CFBundleIconFile</key><string>icon</string>' : ''}
  <key>MandyURL</key><string>${xml(options.url)}</string>
</dict>
</plist>
`,
  );
  // The Finder and Dock pick up the new icon.
  await run('/usr/bin/touch', [app]).catch(() => undefined);
  return app;
}

/** PNG bytes to an .icns, through macOS's own `sips`, scaled up to 512 px. */
async function makeIcon(png: Uint8Array, out: string): Promise<void> {
  const dir = await mkdtemp(join(tmpdir(), 'mandy-icon-'));
  try {
    const source = join(dir, 'source.png');
    const big = join(dir, 'big.png');
    await writeFile(source, png);
    await run('/usr/bin/sips', ['-z', '512', '512', source, '--out', big]);
    await run('/usr/bin/sips', ['-s', 'format', 'icns', big, '--out', out]);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
