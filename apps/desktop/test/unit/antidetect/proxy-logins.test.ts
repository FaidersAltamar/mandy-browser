import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

const keychain = { there: true };
vi.mock('electron', () => ({
  net: {},
  safeStorage: {
    isEncryptionAvailable: () => keychain.there,
    encryptString: (text: string) => Buffer.from(text).reverse(),
    decryptString: (sealed: Buffer) => Buffer.from(sealed).reverse().toString(),
  },
}));
const { addressOf, ProxyLogins } = await import('../../../src/main/antidetect/proxy-logins');
const { proxyProblem } = await import('../../../src/main/antidetect/ask');

const file = () => join(mkdtempSync(join(tmpdir(), 'antidetect-')), 'Antidetect', 'proxy-logins.json');
const login = { username: 'ana', password: 'Zq9-never-in-the-open' };

describe('the proxies’ sign-ins', () => {
  it('are kept sealed, and read back in another run', async () => {
    const at = file();
    new ProxyLogins(at).set('anti-1', 'proxy.example:8080', login);
    await vi.waitFor(() => expect(existsSync(at)).toBe(true));
    expect(readFileSync(at, 'utf8')).not.toContain(login.password);
    expect(new ProxyLogins(at).for('anti-1', 'proxy.example:8080')).toEqual(login);
  });

  it('are only for the proxy they were typed for', () => {
    const logins = new ProxyLogins(file());
    logins.set('anti-1', 'proxy.example:8080', login);
    expect(logins.for('anti-1', 'evil.example:8080')).toBeNull();
    expect(logins.for('anti-1', 'proxy.example:81')).toBeNull();
    expect(logins.for('anti-1', null)).toBeNull();
    expect(logins.for('anti-2', 'proxy.example:8080')).toBeNull();
    logins.set('anti-1', '[::1]:8080', login);
    expect(logins.for('anti-1', '::1:8080')).toEqual(login);
  });

  it('with no keychain, last until you quit: never on disk in the open', async () => {
    keychain.there = false;
    const at = file();
    const logins = new ProxyLogins(at);
    logins.set('anti-1', 'proxy.example:8080', login);
    expect(logins.for('anti-1', 'proxy.example:8080')).toEqual(login);
    await vi.waitFor(() => expect(existsSync(at)).toBe(true));
    expect(readFileSync(at, 'utf8')).toBe('{}');
    keychain.there = true;
  });

  it('the one before is kept for Undo; one taken out is gone', () => {
    const logins = new ProxyLogins(file());
    logins.set('anti-1', 'a.example:1', login);
    logins.set('anti-1', 'b.example:1', { ...login, username: 'eva' });
    expect(logins.for('anti-1', 'a.example:1')).toEqual(login);
    expect(logins.for('anti-1', 'b.example:1')?.username).toBe('eva');
    logins.set('anti-1', 'a.example:1', null);
    expect(logins.for('anti-1', 'a.example:1')).toBeNull();
    expect(logins.for('anti-1', 'b.example:1')?.username).toBe('eva');
  });

  it('go with their space', async () => {
    const at = file();
    const logins = new ProxyLogins(at);
    logins.set('anti-1', 'a.example:1', login);
    logins.set('anti-2', 'b.example:1', login);
    logins.keepOnly(new Set(['anti-2']));
    await vi.waitFor(() => expect(Object.keys(JSON.parse(readFileSync(at, 'utf8')) as object)).toEqual(['anti-2']));
  });

  it('only a server that’s named has an address', () => {
    expect(addressOf({ mode: 'server', server: { scheme: 'http', host: 'p.example', port: 1, bypass: [] }, pac: null })).toBe('p.example:1');
    expect(addressOf({ mode: 'system', server: null, pac: null })).toBeNull();
    expect(addressOf(null)).toBeNull();
  });
});

it('a proxy’s failure is told apart from a service’s', () => {
  expect(proxyProblem('net::ERR_PROXY_CONNECTION_FAILED')).toContain('conectar');
  expect(proxyProblem('net::ERR_TUNNEL_CONNECTION_FAILED')).toContain('no dejó pasar');
  expect(proxyProblem('net::ERR_CONNECTION_RESET')).toBeNull();
});
