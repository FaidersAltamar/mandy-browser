/** Many antidetect spaces at once: one for each proxy pasted, or as many as you say with none. Each has a device of its own. */
import { generateSeed, isAntidetect, MAX_NEW_SPACES, numberedNames, parseProxyLine, proxyLoginProblem, type SystemId } from '@chord/core';
import type { CreateSpacesResult, SettingsSnapshot } from '@chord/ipc';
import type { PresetId } from '@chord/tokens';
import { useState } from 'react';
import { api } from '../settings/api';
import { SectionHeader } from '../settings/controls';
import settings from '../settings/Settings.module.css';
import styles from './antidetect.module.css';
import { ColorChoice, Field, SystemChoice } from './parts';

/** The proxies pasted, and what's wrong with the first line that can't be used. */
function readLines(text: string) {
  const lines = text.split(/\r?\n/).flatMap((line, i) => (line.trim() ? [{ n: i + 1, read: parseProxyLine(line) }] : []));
  const bad = lines.find((l) => !l.read || proxyLoginProblem(l.read.proxy, l.read.login));
  const problem = bad ? `Línea ${bad.n}: ${bad.read ? proxyLoginProblem(bad.read.proxy, bad.read.login) : 'no es un proxy que Mandy pueda leer.'}` : lines.length > MAX_NEW_SPACES ? `Como máximo ${MAX_NEW_SPACES} a la vez.` : null;
  return { proxies: lines.flatMap((l) => (l.read ? [l.read] : [])), problem };
}

export function BulkSpaces({ snapshot, host, onClose }: { snapshot: SettingsSnapshot; host: SystemId; onClose(): void }) {
  const { every } = snapshot.settings.identity;
  const [name, setName] = useState('');
  const [color, setColor] = useState<PresetId>('harbor');
  const [system, setSystem] = useState<SystemId>(every.preset === 'random' ? host : (every.preset as SystemId));
  const [lines, setLines] = useState('');
  const [typedCount, setCount] = useState('5');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const { proxies, problem } = readLines(lines);
  const count = proxies.length || (/^\d+$/.test(typedCount) ? Number(typedCount) : 0);
  const usable = !problem && count >= 1 && count <= MAX_NEW_SPACES;

  const create = async () => {
    setBusy(true);
    setFailed(null);
    const names = numberedNames(name, count, snapshot.chords.filter(isAntidetect).map((c) => c.name));
    const result = await api.antidetect
      .create(names.map((own, i) => ({ name: own, color, identity: { ...every, on: true, preset: system, seed: generateSeed() }, proxy: proxies[i]?.proxy ?? null, login: proxies[i]?.login ?? null, cookies: null })))
      .catch((): CreateSpacesResult => ({ ids: [], cookies: null, problem: 'No se pudieron crear los espacios.' }));
    setBusy(false);
    if (result.problem) setFailed(result.problem);
    else onClose();
  };

  return (
    <>
      <SectionHeader title="Crear varios espacios" description="Cada uno tendrá sus propios inicios de sesión y un dispositivo distinto." />
      <form
        className={settings.group}
        onSubmit={(e) => {
          e.preventDefault();
          if (usable && !busy) void create();
        }}
      >
        <Field label="Nombre" note="Se numeran: Tienda 1, Tienda 2…">
          <input className={styles.input} value={name} maxLength={58} placeholder="Espacio" aria-label="Nombre de los espacios" autoFocus onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="Color">
          <ColorChoice value={color} onChange={setColor} />
        </Field>
        <Field label="Sistema que se muestra a los sitios">
          <SystemChoice value={system} host={host} onChange={setSystem} />
        </Field>
        <Field label="Proxies" problem={problem} note={proxies.length > 0 ? `${proxies.length} ${proxies.length === 1 ? 'proxy: se creará un espacio' : 'proxies: se creará un espacio para cada uno'}.` : 'Uno por línea, como host:puerto:usuario:contraseña. Déjalo vacío para crearlos sin proxy propio.'}>
          <textarea className={styles.area} rows={6} value={lines} placeholder={'proxy.example:8080:usuario:contraseña'} aria-label="Proxies, uno por línea" spellCheck={false} onChange={(e) => setLines(e.target.value)} />
        </Field>
        {!lines.trim() && (
          <Field label="Cuántos" problem={typedCount.trim() && !usable ? `De 1 a ${MAX_NEW_SPACES}.` : null}>
            <input className={styles.port} value={typedCount} inputMode="numeric" aria-label="Cuántos espacios" onChange={(e) => setCount(e.target.value)} />
          </Field>
        )}
        <div className={styles.footer}>
          {failed && (
            <span className={styles.problem} role="alert">
              {failed}
            </span>
          )}
          <button type="button" className={styles.button} onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" className={styles.primary} disabled={!usable || busy}>
            {busy ? 'Creando…' : count === 1 ? 'Crear 1 espacio' : `Crear ${usable ? count : ''} espacios`}
          </button>
        </div>
      </form>
    </>
  );
}
