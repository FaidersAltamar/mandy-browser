/**
 * The key each antidetect profile's 2FA codes are made from, sealed (sealed.ts). Settings and the menus are given codes,
 * never the key.
 */
import type { ProfileId } from '@chord/core';
import { SealedTexts } from './sealed';
import { readTwoFactor, twoFactorCode, type TwoFactorKey } from './two-factor';

export class TwoFactorKeys {
  private readonly keys: SealedTexts;

  constructor(file: string) {
    this.keys = new SealedTexts(file, 'the 2FA keys');
  }

  has(profileId: ProfileId): boolean {
    return this.keys.has(profileId);
  }

  /** What went wrong, if anything. Null: the profile has no codes any more. */
  set(profileId: ProfileId, text: string | null): string | null {
    const key = text === null ? null : readTwoFactor(text);
    if (text !== null && !key) return 'Esa clave no es válida. Pega la clave secreta que da el sitio, o la dirección otpauth:// de su código QR.';
    return this.keys.set(profileId, key && JSON.stringify(key)) ? null : 'Este sistema no tiene un llavero donde guardarla cifrada.';
  }

  /** The code now, and when the next one comes. Null: it has no key, or its key can't be opened. */
  async code(profileId: ProfileId): Promise<{ code: string; until: number } | null> {
    const key = this.keys.get(profileId);
    if (key === null) return null;
    try {
      return await twoFactorCode(JSON.parse(key) as TwoFactorKey, Date.now());
    } catch {
      return null;
    }
  }

  keepOnly(profiles: ReadonlySet<ProfileId>): void {
    this.keys.keepOnly(profiles);
  }
}
