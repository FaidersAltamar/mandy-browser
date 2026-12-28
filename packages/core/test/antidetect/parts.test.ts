import { describe, expect, it } from 'vitest';
import { languagesFor, numberedNames, parseCookies, parseProxyLine, proxyLoginProblem, readPlace } from '../../src/antidetect';

describe('where a space goes out by', () => {
  it('reads either service’s answer', () => {
    expect(readPlace({ ip: '1.2.3.4', city: 'Chicago', country: 'US', loc: '41.85,-87.65', timezone: 'America/Chicago' })).toEqual({
      ip: '1.2.3.4', city: 'Chicago', country: 'US', timezone: 'America/Chicago', latitude: 41.85, longitude: -87.65,
    });
    expect(readPlace({ ip: '1.2.3.4', country: 'Colombia', country_code: 'CO', city: 'Cali', latitude: 3.4, longitude: -76.5, timezone: { id: 'America/Bogota' } })).toMatchObject({ country: 'CO', timezone: 'America/Bogota' });
  });

  it('half a place is none', () => {
    const whole = { ip: '1.2.3.4', city: 'X', country: 'US', loc: '1,1', timezone: 'America/Chicago' };
    for (const broken of [{ ip: '<b>' }, { country: 'United States' }, { loc: '' }, { loc: '99,1' }, { timezone: 'Nowhere/X' }]) expect(readPlace({ ...whole, ...broken })).toBeNull();
    expect(readPlace(null)).toBeNull();
    expect(readPlace({ success: false })).toBeNull();
  });

  it('a country’s languages', () => {
    expect(languagesFor('co')).toEqual(['es-CO', 'es', 'en-US', 'en']);
    expect(languagesFor('GB')).toEqual(['en-GB', 'en-US', 'en']);
    expect(languagesFor('US')).toEqual(['en-US', 'en']);
    expect(languagesFor('ZZ')).toEqual(['en-US', 'en']);
  });
});

describe('a proxy on one line', () => {
  const read = (line: string) => {
    const p = parseProxyLine(line);
    return p && [p.proxy.server.scheme, p.proxy.server.host, p.proxy.server.port, p.login?.username ?? null, p.login?.password ?? null];
  };
  it.each([
    ['proxy.example:8080', ['http', 'proxy.example', 8080, null, null]],
    ['10.0.0.2:8080:ana:s3cret', ['http', '10.0.0.2', 8080, 'ana', 's3cret']],
    ['10.0.0.2:8080:ana:a:b', ['http', '10.0.0.2', 8080, 'ana', 'a:b']],
    ['http://ana:s%40c@proxy.example:3128', ['http', 'proxy.example', 3128, 'ana', 's@c']],
    ['ana-country-co:p@ss@proxy.example:3128/', ['http', 'proxy.example', 3128, 'ana-country-co', 'p@ss']],
    ['socks5://proxy.example:1080', ['socks5', 'proxy.example', 1080, null, null]],
    ['https://[::1]:8443', ['https', '[::1]', 8443, null, null]],
  ])('%s', (line, expected) => expect(read(line)).toEqual(expected));

  it.each(['', 'proxy.example', 'proxy.example:99999', 'socks4://proxy.example:1080', 'a b:80', '10.0.0.2:8080:ana', 'http://ana@proxy.example:80'])('not one: %s', (line) => expect(read(line)).toBeNull());

  it('a SOCKS5 one can’t be signed in to', () => {
    const { proxy, login } = parseProxyLine('socks5://ana:x@proxy.example:1080')!;
    expect(proxyLoginProblem(proxy, login)).toContain('SOCKS5');
    expect(proxyLoginProblem(proxy, null)).toBeNull();
  });
});

describe('cookies from another browser', () => {
  const NOW = 1_800_000_000;
  it('JSON, as the extensions and Playwright write it', () => {
    const extension = [{ name: 'a', value: '1', domain: '.site.test', path: '/', secure: true, httpOnly: true, sameSite: 'no_restriction', hostOnly: false, expirationDate: NOW + 10 }];
    expect(parseCookies(JSON.stringify(extension), NOW)).toEqual({
      cookies: [{ name: 'a', value: '1', domain: 'site.test', hostOnly: false, path: '/', secure: true, httpOnly: true, sameSite: 'no_restriction', expires: NOW + 10 }],
      skipped: 0,
    });
    const state = { cookies: [{ name: 'b', value: '', domain: 'site.test', path: '/x', expires: -1, sameSite: 'Lax' }] };
    expect(parseCookies(JSON.stringify(state), NOW)!.cookies).toEqual([{ name: 'b', value: '', domain: 'site.test', hostOnly: true, path: '/x', secure: false, httpOnly: false, sameSite: 'lax' }]);
  });

  it('cookies.txt, with its HttpOnly lines', () => {
    const text = `# Netscape HTTP Cookie File\n.site.test\tTRUE\t/\tTRUE\t${NOW + 5}\ta\t1\r\n#HttpOnly_site.test\tFALSE\t/\tFALSE\t0\tb\t2\n`;
    expect(parseCookies(text, NOW)!.cookies.map((c) => [c.name, c.value, c.domain, c.hostOnly, c.httpOnly, c.expires])).toEqual([
      ['a', '1', 'site.test', false, false, NOW + 5],
      ['b', '2', 'site.test', true, true, undefined],
    ]);
  });

  it('counts what it leaves out, and says when it’s neither', () => {
    expect(parseCookies(JSON.stringify([{ name: 'old', value: '1', domain: 'a.test', expires: 5 }, { name: 'x' }, { name: 'y', value: '', domain: 'a.test/../b' }]), NOW)).toEqual({ cookies: [], skipped: 3 });
    for (const text of ['', 'hello', '{', '{"a":1}', '3']) expect(parseCookies(text, NOW)).toBeNull();
  });
});

it('many spaces are numbered past the names already used', () => {
  expect(numberedNames(' Tienda ', 3, ['Tienda 2'])).toEqual(['Tienda 1', 'Tienda 3', 'Tienda 4']);
  expect(numberedNames('', 1, [])).toEqual(['Espacio 1']);
});
