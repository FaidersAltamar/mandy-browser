/** A profile's 2FA codes (TOTP, RFC 6238), from the key a site gives: its letters, or the whole `otpauth://` address its QR holds. */

export interface TwoFactorKey {
  /** Base32, as the site gave it. */
  secret: string;
  digits: number;
  period: number;
  algorithm: 'SHA-1' | 'SHA-256' | 'SHA-512';
}

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function bytesOf(secret: string): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(Math.floor((secret.length * 5) / 8));
  let bits = 0;
  let held = 0;
  let at = 0;
  for (const letter of secret) {
    held = (held << 5) | LETTERS.indexOf(letter);
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      out[at++] = (held >> bits) & 0xff;
      held &= (1 << bits) - 1;
    }
  }
  return out;
}

/** Null when it isn't one. */
export function readTwoFactor(text: string): TwoFactorKey | null {
  const typed = text.trim();
  if (typed.length > 1000) return null;
  let letters = typed;
  const key = { digits: 6, period: 30, algorithm: 'SHA-1' as TwoFactorKey['algorithm'] };
  if (/^otpauth:/i.test(typed)) {
    if (!URL.canParse(typed) || !/^otpauth:\/\/totp\//i.test(typed)) return null;
    const { searchParams } = new URL(typed);
    letters = searchParams.get('secret') ?? '';
    key.digits = Number(searchParams.get('digits') ?? 6);
    key.period = Number(searchParams.get('period') ?? 30);
    const named = (searchParams.get('algorithm') ?? 'SHA1').toUpperCase().replace(/^SHA-?/, 'SHA-');
    if (named !== 'SHA-1' && named !== 'SHA-256' && named !== 'SHA-512') return null;
    key.algorithm = named;
  }
  const secret = letters.replace(/[\s-]/g, '').replace(/=+$/, '').toUpperCase();
  if (secret.length < 8 || [...secret].some((c) => !LETTERS.includes(c))) return null;
  if (![6, 7, 8].includes(key.digits) || !Number.isInteger(key.period) || key.period < 10 || key.period > 300) return null;
  return { secret, ...key };
}

/** The code at `now` (ms), and when the next one comes. */
export async function twoFactorCode(key: TwoFactorKey, now: number): Promise<{ code: string; until: number }> {
  const step = Math.floor(now / 1000 / key.period);
  const counter = new DataView(new ArrayBuffer(8));
  counter.setBigUint64(0, BigInt(step));
  const signer = await crypto.subtle.importKey('raw', bytesOf(key.secret), { name: 'HMAC', hash: key.algorithm }, false, ['sign']);
  const mac = new DataView(await crypto.subtle.sign('HMAC', signer, counter.buffer));
  const at = mac.getUint8(mac.byteLength - 1) & 0xf;
  const number = mac.getUint32(at) & 0x7fffffff;
  return { code: String(number % 10 ** key.digits).padStart(key.digits, '0'), until: (step + 1) * key.period * 1000 };
}
