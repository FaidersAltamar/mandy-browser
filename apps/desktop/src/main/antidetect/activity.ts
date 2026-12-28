/**
 * *Historial de actividad*: what was done to the antidetect profiles, newest first. Never where they browse: that's each
 * one's own history. On this computer only.
 */
import { readFileSync } from 'node:fs';
import { mkdir, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { antidetectOptions, identityOf, isAntidetect, isTrashed, nodeOf, proxyLabel, tagName, type Chord, type State } from '@chord/core';
import type { AntidetectEvent } from '@chord/ipc';

const KEPT = 1000;
const WRITE_MS = 1000;

type Done = Omit<AntidetectEvent, 'at'>;

/** The profiles with a page open. */
const running = (state: State): Set<string> =>
  new Set(
    Object.keys(state.live).flatMap((id) => {
      const node = nodeOf(state, id);
      return node && isAntidetect(state.chords[node.chordId]) ? node.chordId : [];
    }),
  );

/** A page opened, or closed. */
const opened = ({ live: a }: State, { live: b }: State): boolean => Object.keys(a).some((id) => !b[id]) || Object.keys(b).some((id) => !a[id]);

/** What a change did to the profiles. */
export function doneBetween(before: State, after: State): Done[] {
  const out: Done[] = [];
  const say = (chord: Chord, what: string) => out.push({ chordId: chord.id, name: chord.name, what });
  // A page that loads or plays changes `live` too, and starts nothing.
  if (before.live !== after.live && opened(before, after)) {
    const [was, now] = [running(before), running(after)];
    for (const id of now) if (!was.has(id)) say(after.chords[id]!, 'Iniciado');
    for (const id of was) if (!now.has(id) && after.chords[id]) say(after.chords[id], 'En pausa');
  }
  if (before.chords === after.chords && before.settings.identity === after.settings.identity) return out;
  for (const chord of Object.values(after.chords)) {
    if (!isAntidetect(chord)) continue;
    const was = before.chords[chord.id];
    if (!was) {
      say(chord, 'Perfil creado');
      continue;
    }
    if (was.name !== chord.name) say(chord, `Nombre cambiado: antes, “${was.name}”`);
    if (JSON.stringify(was.proxy) !== JSON.stringify(chord.proxy)) say(chord, chord.proxy ? `Proxy cambiado a ${proxyLabel(chord.proxy)}` : 'Proxy quitado');
    const [a, b] = [before, after].map((s) => s.settings.identity.chords[chord.id]);
    if (a === b) continue;
    const trashed = isTrashed(after.settings, chord);
    if (trashed !== isTrashed(before.settings, chord)) say(chord, trashed ? 'Enviado a la papelera' : 'Restaurado');
    const { about: noteWas = {}, ...deviceWas } = identityOf(before.settings, chord);
    const { about: note = {}, ...device } = identityOf(after.settings, chord);
    if (JSON.stringify(deviceWas) !== JSON.stringify(device)) say(chord, 'Dispositivo cambiado');
    if (noteWas.group !== note.group) say(chord, note.group ? `Movido al grupo “${note.group}”` : 'Sacado de su grupo');
    if (noteWas.tag !== note.tag) say(chord, note.tag ? `Etiqueta: ${tagName(note.tag)}` : 'Sin etiqueta');
    if (noteWas.state !== note.state) say(chord, `Estado: ${antidetectOptions(after.settings).states.find((s) => s.id === note.state)?.name ?? 'ninguno'}`);
    else if (noteWas.due !== note.due) say(chord, note.due ? `Fecha límite: ${note.due.split('-').reverse().join('/')}` : 'Sin fecha límite');
    if (JSON.stringify(noteWas.notes) !== JSON.stringify(note.notes)) say(chord, 'Anotaciones cambiadas');
  }
  for (const chord of Object.values(before.chords)) if (isAntidetect(chord) && !after.chords[chord.id]) say(chord, 'Eliminado para siempre');
  return out;
}

export class ActivityLog {
  private readonly events: AntidetectEvent[];
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(private readonly file: string) {
    let saved: unknown = [];
    try {
      saved = JSON.parse(readFileSync(file, 'utf8'));
    } catch {
      // None yet.
    }
    this.events = Array.isArray(saved) ? (saved as AntidetectEvent[]).slice(0, KEPT) : [];
  }

  all(): AntidetectEvent[] {
    return [...this.events];
  }

  add(...done: Done[]): void {
    if (done.length === 0) return;
    const at = Date.now();
    this.events.unshift(...done.map((d) => ({ at, ...d })));
    this.events.length = Math.min(this.events.length, KEPT);
    this.save();
  }

  clear(): void {
    this.events.length = 0;
    this.save();
  }

  private save(): void {
    if (this.timer) return;
    this.timer = setTimeout(() => {
      this.timer = undefined;
      const text = JSON.stringify(this.events);
      void mkdir(dirname(this.file), { recursive: true })
        .then(() => writeFile(`${this.file}.tmp`, text, { mode: 0o600 }))
        .then(() => rename(`${this.file}.tmp`, this.file))
        .catch((error: unknown) => console.error('Antidetect: the activity couldn’t be saved:', (error as NodeJS.ErrnoException).code));
    }, WRITE_MS);
  }
}
