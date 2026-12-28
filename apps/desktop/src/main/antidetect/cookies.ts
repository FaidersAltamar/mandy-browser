/** Cookies you brought (core's antidetect/cookies.ts), set in a space's own session. What's in them is never logged. */
import type { Session } from 'electron';
import { parseCookies, type ImportedCookie } from '@chord/core';
import type { CookiesResult } from '@chord/ipc';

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
