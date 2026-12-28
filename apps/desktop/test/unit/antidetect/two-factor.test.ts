import { describe, expect, it } from 'vitest';
import { readTwoFactor, twoFactorCode } from '../../../src/main/antidetect/two-factor';

/** RFC 6238's own key ("12345678901234567890"), in base32. */
const KEY = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';

describe('2FA codes', () => {
  it('are RFC 6238’s', async () => {
    const key = readTwoFactor(`otpauth://totp/Sitio:yo?secret=${KEY}&digits=8`)!;
    const at = async (seconds: number) => (await twoFactorCode(key, seconds * 1000)).code;
    expect(await at(59)).toBe('94287082');
    expect(await at(1111111109)).toBe('07081804');
    expect(await at(1234567890)).toBe('89005924');
    expect(await at(20000000000)).toBe('65353130');
  });

  it('have six digits and last until the half minute', async () => {
    expect(await twoFactorCode(readTwoFactor(KEY)!, 59_000)).toEqual({ code: '287082', until: 60_000 });
  });

  it('take a key as sites write it, and nothing else', () => {
    expect(readTwoFactor(' gezd gnbv-gy3t qojq ')).toEqual({ secret: 'GEZDGNBVGY3TQOJQ', digits: 6, period: 30, algorithm: 'SHA-1' });
    for (const bad of ['', '123456', 'no es una clave!', 'otpauth://hotp/a?secret=GEZDGNBVGY3TQOJQ', 'otpauth://totp/a', `otpauth://totp/a?secret=${KEY}&period=0`])
      expect(readTwoFactor(bad)).toBeNull();
  });
});
