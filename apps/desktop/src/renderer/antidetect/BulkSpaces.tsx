/** Many antidetect spaces at once: one for each proxy pasted, or as many as you say with none. Each has a device of its own. */
import { generateSeed, isAntidetect, marksUsed, MAX_GROUP, MAX_NEW_SPACES, numberedNames, readProxyLines, tagOf, type SystemId } from '@chord/core';
import type { CreateSpacesResult, SettingsSnapshot } from '@chord/ipc';
import type { PresetId } from '@chord/tokens';
import { useState } from 'react';
import { api } from '../settings/api';
import styles from './antidetect.module.css';
import { Dialog } from './Dialog';
import pages from './pages.module.css';
import { ColorChoice, colorAt, Field, SystemChoice } from './parts';
import { PLATFORM_CHOICES } from './Platforms';
import { Line, PickBox } from './profile/Boxes';
import { useTagBox } from './Tags';

export function BulkSpaces({ snapshot, host, onClose }: { snapshot: SettingsSnapshot; host: SystemId; onClose(): void }) {
  const { every } = snapshot.settings.identity;
  const used = marksUsed(snapshot.settings);
  const [name, setName] = useState('');
  const [group, setGroup] = useState('');
  const [tag, setTag] = useState('');
  const [color, setColor] = useState<PresetId | null>(null);
  const [system, setSystem] = useState<SystemId>(every.preset === 'random' ? host : (every.preset as SystemId));
  const [platform, setPlatform] = useState('');
  const tags = useTagBox(snapshot, tag, setTag);
  const [lines, setLines] = useState('');
  const [typedCount, setCount] = useState('5');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const { proxies, problem } = readProxyLines(lines, MAX_NEW_SPACES);
  const count = proxies.length || (/^\d+$/.test(typedCount) ? Number(typedCount) : 0);
  const usable = !problem && count >= 1 && count <= MAX_NEW_SPACES;

  const create = async () => {
    setBusy(true);
    setFailed(null);
    const profiles = snapshot.chords.filter(isAntidetect);
    const mark = tagOf(tag);
    const about = { ...(mark ? { tag: mark } : {}), ...(platform ? { platform } : {}), ...(group.trim() ? { group: group.trim() } : {}) };
    const names = numberedNames(
      name,
      count,
      profiles.map((c) => c.name),
    );
    const result = await api.antidetect
      .create(
        names.map((own, i) => ({
          name: own,
          color: color ?? colorAt(profiles.length + i),
          identity: { ...every, on: true, preset: system, seed: generateSeed(), about },
          proxy: proxies[i]?.proxy ?? null,
          login: proxies[i]?.login ?? null,
          saved: null,
          cookies: null,
        })),
      )
      .catch((): CreateSpacesResult => ({ ids: [], cookies: null, unread: 0, problem: 'No se pudieron crear los perfiles.' }));
    setBusy(false);
    if (result.problem) setFailed(result.problem);
    else onClose();
  };

  return (
    <>
      <Dialog
        wide
        title="Crear en masa"
        note="Cada uno tendrá sus propias sesiones y un dispositivo distinto."
        problem={failed}
        onClose={onClose}
        onSubmit={() => usable && !busy && void create()}
        foot={
          <>
            <button type="button" className={styles.button} onClick={onClose}>
              Cancelar
            </button>
            <button type="submit" className={styles.primary} disabled={!usable || busy}>
              {busy ? 'Creando…' : count === 1 ? 'Crear 1 perfil' : `Crear ${usable ? count : ''} perfiles`}
            </button>
          </>
        }
      >
        <div className={pages.pair}>
          <Field label="Cantidad" note={proxies.length > 0 ? 'Uno por cada proxy.' : undefined} problem={typedCount.trim() && !usable && !problem ? `De 1 a ${MAX_NEW_SPACES}.` : null}>
            <input
              className={styles.input}
              data-first
              value={proxies.length || typedCount}
              disabled={proxies.length > 0}
              inputMode="numeric"
              aria-label="Cantidad de perfiles"
              onChange={(e) => setCount(e.target.value)}
            />
          </Field>
          <Field label="Grupo">
            <input className={styles.input} value={group} maxLength={MAX_GROUP} list="bulk-groups" placeholder="Sin grupo" aria-label="Grupo" onChange={(e) => setGroup(e.target.value)} />
            <datalist id="bulk-groups">
              {used.groups.map((g) => (
                <option key={g} value={g} />
              ))}
            </datalist>
          </Field>
        </div>
        <Field label="Nombre" note="Se numeran: Tienda 1, Tienda 2…">
          <input className={styles.input} value={name} maxLength={58} placeholder="Perfil" aria-label="Nombre de los perfiles" onChange={(e) => setName(e.target.value)} />
        </Field>
        <Line>
          <PickBox label="Plataforma" value={platform} options={PLATFORM_CHOICES} onChange={setPlatform} />
          {tags.box}
        </Line>
        <Field label="Color" note={color ? undefined : 'Uno distinto para cada perfil, si no eliges.'}>
          <ColorChoice value={color} onChange={setColor} />
        </Field>
        <Field label="Sistema que se muestra a los sitios">
          <SystemChoice value={system} host={host} onChange={setSystem} />
        </Field>
        <Field label="Proxies" problem={problem} note="Uno por línea, como host:puerto:usuario:contraseña: se crea un perfil para cada uno. Déjalo vacío para crearlos sin proxy.">
          <textarea
            className={styles.area}
            rows={4}
            value={lines}
            placeholder={'proxy.example:8080:usuario:contraseña'}
            aria-label="Proxies, uno por línea"
            spellCheck={false}
            onChange={(e) => setLines(e.target.value)}
          />
        </Field>
      </Dialog>
      {tags.dialog}
    </>
  );
}
