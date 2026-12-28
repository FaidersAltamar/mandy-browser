/** Cookies you brought (core's antidetect/cookies.ts), set in a space's own session. What's in them is never logged. */
import { BaseWindow, clipboard, dialog, type Session } from 'electron';
import { readFile, stat, writeFile } from 'node:fs/promises';
import { parseCookies, type ImportedCookie } from '@chord/core';
import { MAX_COOKIE_BYTES, type CookiesResult } from '@chord/ipc';

/** One as Electron takes it. Chromium refuses a cookie for any site without Secure, so that one is left unsaid. */
function details(c: ImportedCookie): Electron.CookiesSetDetails {
  return {
    url: `${c.secure ? 'https' : 'http'}://${c.domain}${c.path}`,
    name: c.name,
    value: c.value,
    // A `__Host-` cookie can't name a domain.
    ...(c.hostOnly || c.name.startsWith('__Host-') ? {} : { domain: `.${c.domain}` }),
    path: c.path,
    secure: c.secure,
    httpOnly: c.httpOnly,
    sameSite: c.sameSite === 'no_restriction' && !c.secure ? 'unspecified' : c.sameSite,
    ...(c.expires === undefined ? {} : { expirationDate: c.expires }),
  };
}

export async function importCookies(ses: Pick<Session, 'cookies'>, bytes: Uint8Array): Promise<CookiesResult> {
  const parsed = parseCookies(new TextDecoder().decode(bytes), Date.now() / 1000);
  if (!parsed) return null;
  let added = 0;
  for (const cookie of parsed.cookies) {
    try {
      await ses.cookies.set(details(cookie));
      added++;
    } catch {
      // One the browser refuses (a public suffix, a name with a space): counted with those left out.
    }
  }
  await ses.cookies.flushStore();
  return { added, skipped: parsed.skipped + parsed.cookies.length - added };
}

/** A space's cookies in a file you choose, as `importCookies` (and the cookie extensions) reads them. Null: none chosen. */
export async function exportCookies(ses: Pick<Session, 'cookies'>, name: string): Promise<number | null> {
  const parent = BaseWindow.getFocusedWindow();
  const options = { title: 'Exportar cookies', defaultPath: `${name.replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'Perfil'} cookies.json`, filters: [{ name: 'JSON', extensions: ['json'] }] };
  const chosen = parent ? await dialog.showSaveDialog(parent, options) : await dialog.showSaveDialog(options);
  if (chosen.canceled || !chosen.filePath) return null;
  const cookies = await ses.cookies.get({});
  // Whoever has them is signed in as you: readable by this user only.
  await writeFile(chosen.filePath, JSON.stringify(cookies, null, 2), { mode: 0o600 });
  return cookies.length;
}

/** The same, copied. */
export async function copyCookies(ses: Pick<Session, 'cookies'>): Promise<number> {
  const cookies = await ses.cookies.get({});
  clipboard.writeText(JSON.stringify(cookies, null, 2));
  return cookies.length;
}

/** From a file you choose. `chosen` false: none was. */
export async function importCookieFile(ses: Pick<Session, 'cookies'>): Promise<{ chosen: boolean; result: CookiesResult }> {
  const parent = BaseWindow.getFocusedWindow();
  const options: Electron.OpenDialogOptions = { title: 'Importar cookies', properties: ['openFile'], filters: [{ name: 'Cookies', extensions: ['json', 'txt'] }] };
  const { canceled, filePaths } = parent ? await dialog.showOpenDialog(parent, options) : await dialog.showOpenDialog(options);
  if (canceled || !filePaths[0]) return { chosen: false, result: null };
  try {
    if ((await stat(filePaths[0])).size > MAX_COOKIE_BYTES) return { chosen: true, result: null };
    return { chosen: true, result: await importCookies(ses, await readFile(filePaths[0])) };
  } catch {
    return { chosen: true, result: null };
  }
}
