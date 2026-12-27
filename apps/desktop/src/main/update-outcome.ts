/**
 * A Windows update that setup couldn't install (issue #142; build/installer.nsh, customUnInstallCheck). The
 * in-app updater runs setup silently, so setup can't say why it stopped: it puts the old version back, leaves
 * this file in the profile folder ("agent" when an agent's relay still held Chord's files, else "other") and
 * reopens Chord, which says it once.
 */
import { readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';

const UPDATE_FAILED_FILE = 'Update Failed';

/** What to tell the user, once (the file goes as it's read); null when the last update didn't fail. */
export function takeUpdateFailure(userData: string): string | null {
  const file = join(userData, UPDATE_FAILED_FILE);
  let why: string;
  try {
    why = readFileSync(file, 'utf8').trim();
  } catch {
    return null;
  }
  rmSync(file, { force: true });
  return why === 'agent'
    ? 'Mandy no pudo actualizarse: un agente conectado a Mandy seguía usando sus archivos. Cierra el agente y luego reinicia Mandy para actualizar.'
    : 'Mandy no pudo actualizarse: otro programa seguía usando sus archivos. Reinicia tu computadora y luego abre Mandy para actualizar.';
}
