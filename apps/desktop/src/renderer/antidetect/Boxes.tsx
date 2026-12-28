/** The boxes that aren't about how profiles are marked: a group's name, a favorite, a folder, a site's look, and another IP. */
import { antidetectOptions, canLook, EVERY_SITE, favoriteUrl, isOriginal, marksUsed, MAX_FOLDER_NAME, MAX_GROUP, ORIGINAL_LOOK, type Place, type SiteLook } from '@chord/core';
import type { SettingsSnapshot } from '@chord/ipc';
import { useEffect, useRef, useState } from 'react';
import { api } from '../settings/api';
import { Row, Segmented, Switch } from '../settings/controls';
import { Slider } from '../settings/Voice';
import styles from './antidetect.module.css';
import { Dialog } from './Dialog';
import pages from './pages.module.css';
import { Field, placeText } from './parts';
import { Select } from './profile/shared';

interface Props {
  snapshot: SettingsSnapshot;
  onClose(): void;
}

function Buttons({ can, onClose }: { can: boolean; onClose(): void }) {
  return (
    <>
      <button type="button" className={styles.button} onClick={onClose}>
        Cancelar
      </button>
      <button type="submit" className={styles.primary} disabled={!can}>
        Guardar
      </button>
    </>
  );
}

/** *Nuevo grupo* (`group` left out), and *Editar grupo*. */
export function GroupNameDialog({ snapshot, group, onClose }: Props & { group: string | undefined }) {
  const [name, setName] = useState(group ?? '');
  const said = name.trim();
  const taken = said !== group && marksUsed(snapshot.settings).groups.some((g) => g.toLowerCase() === said.toLowerCase() && g !== group);
  const can = Boolean(said) && !taken;
  const save = () => {
    if (!can) return;
    if (said !== group) void api.antidetect.edit({ t: 'antidetect.group', from: group ?? null, to: said });
    onClose();
  };
  return (
    <Dialog title={group ? 'Editar grupo' : 'Nuevo grupo'} problem={taken ? 'Ya hay un grupo con ese nombre.' : null} onClose={onClose} onSubmit={save} foot={<Buttons can={can} onClose={onClose} />}>
      <Field label="Nombre">
        <input className={styles.input} data-first value={name} maxLength={MAX_GROUP} aria-label="Nombre del grupo" onChange={(e) => setName(e.target.value)} />
      </Field>
    </Dialog>
  );
}

/** What the bar says of the favorite: `[profile, its id or "new", its folder or "none", address, name]`. */
export function FavoriteDialog({ snapshot, about, onClose }: Props & { about: string[] }) {
  const [chordId = '', id = 'new', folder = 'none', url = '', title = ''] = about;
  const options = antidetectOptions(snapshot.settings);
  const [draft, setDraft] = useState({ title, url, folder: folder === 'none' ? '' : folder, every: options.every.some((f) => f.id === id) });
  const folders = options.folders.filter((f) => f.chordId === null || (f.chordId === chordId && !draft.every));
  const can = favoriteUrl(draft.url) !== null;
  const save = () => {
    if (!can) return;
    void api.antidetect.edit({
      t: 'antidetect.favorite',
      chordId,
      favorite: { id: id === 'new' ? crypto.randomUUID() : id, url: draft.url, title: draft.title, folder: folders.some((f) => f.id === draft.folder) ? draft.folder : null, every: draft.every },
    });
    onClose();
  };
  return (
    <Dialog
      title={id === 'new' ? 'Añadir favorito' : 'Editar favorito'}
      problem={draft.url.trim() && !can ? 'Esa dirección no es la de un sitio web.' : null}
      onClose={onClose}
      onSubmit={save}
      foot={<Buttons can={can} onClose={onClose} />}
    >
      <Field label="Nombre">
        <input className={styles.input} data-first value={draft.title} maxLength={200} aria-label="Nombre" onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
      </Field>
      <Field label="URL">
        <input className={styles.input} value={draft.url} maxLength={4000} placeholder="https://" aria-label="URL" spellCheck={false} onChange={(e) => setDraft({ ...draft, url: e.target.value })} />
      </Field>
      <Field label="Carpeta">
        <Select
          label="Carpeta"
          value={draft.folder}
          options={[{ value: '', label: 'Barra de favoritos' }, ...folders.map((f) => ({ value: f.id, label: f.name }))]}
          onChange={(to) => setDraft({ ...draft, folder: to })}
        />
      </Field>
      <Row
        label="Mostrar en todos los perfiles"
        description="El mismo favorito en la barra de cada perfil."
        control={<Switch label="Mostrar en todos los perfiles" checked={draft.every} onChange={(every) => setDraft({ ...draft, every })} />}
      />
    </Dialog>
  );
}

/** `[profile]` for a new one, `[profile, folder]` to change it. */
export function FolderDialog({ snapshot, about, onClose }: Props & { about: string[] }) {
  const [chordId = '', id] = about;
  const { folders } = antidetectOptions(snapshot.settings);
  const was = folders.find((f) => f.id === id);
  const [name, setName] = useState(was?.name ?? '');
  const [every, setEvery] = useState(was?.chordId === null);
  const save = () => {
    if (!name.trim()) return;
    const next = { id: was?.id ?? crypto.randomUUID(), name: name.trim(), chordId: every ? null : (was?.chordId ?? chordId), items: was?.items ?? [] };
    void api.antidetect.edit({ t: 'antidetect.options', options: { folders: was ? folders.map((f) => (f.id === was.id ? next : f)) : [...folders, next] } });
    onClose();
  };
  return (
    <Dialog title={was ? 'Editar carpeta' : 'Nueva carpeta'} onClose={onClose} onSubmit={save} foot={<Buttons can={Boolean(name.trim())} onClose={onClose} />}>
      <Field label="Nombre">
        <input className={styles.input} data-first value={name} maxLength={MAX_FOLDER_NAME} aria-label="Nombre de la carpeta" onChange={(e) => setName(e.target.value)} />
      </Field>
      <Row
        label="Mostrar en todos los perfiles"
        description="Cada perfil ve en ella los favoritos que tiene."
        control={<Switch label="Mostrar en todos los perfiles" checked={every} onChange={setEvery} />}
      />
    </Dialog>
  );
}

const MODES: { value: SiteLook['mode']; label: string }[] = [
  { value: 'original', label: 'Original' },
  { value: 'dark', label: 'Oscuro' },
  { value: 'light', label: 'Claro' },
];
const WHERE: { value: 'site' | 'every'; label: string }[] = [
  { value: 'site', label: 'Este sitio' },
  { value: 'every', label: 'Todos los sitios' },
];

/** Seen on the page as it's moved, and kept. */
export function SiteLookDialog({ snapshot, host, onClose }: Props & { host: string }) {
  const { looks } = antidetectOptions(snapshot.settings);
  const [where, setWhere] = useState<'site' | 'every'>(looks[EVERY_SITE] && !looks[host] ? 'every' : 'site');
  const key = where === 'site' ? host : EVERY_SITE;
  const look = looks[key] ?? (where === 'site' ? looks[EVERY_SITE] : undefined) ?? ORIGINAL_LOOK;
  const save = (next: SiteLook | null) => {
    const { [key]: _, ...others } = looks;
    // A site shown as it is, while the rest aren't, is said so.
    const kept = next && (!isOriginal(next) || (where === 'site' && looks[EVERY_SITE])) ? { ...others, [key]: next } : others;
    void api.antidetect.edit({ t: 'antidetect.options', options: { looks: kept } });
  };
  const set = (change: Partial<SiteLook>) => save({ ...look, ...change });
  const percent = (label: string, of: 'brightness' | 'contrast' | 'sepia', min: number, max: number) => (
    <Row label={label} control={<Slider label={label} value={look[of]} range={{ min, max, step: 5 }} text={`${look[of]} %`} onChange={(value) => set({ [of]: value })} />} />
  );
  return (
    <Dialog
      title="Apariencia del sitio"
      note={canLook(host) ? 'Cambia solo cómo lo ves tú.' : ''}
      onClose={onClose}
      onSubmit={onClose}
      foot={
        <>
          <button type="button" className={styles.button} disabled={!looks[key]} onClick={() => save(null)}>
            Restablecer
          </button>
          <button type="submit" className={styles.primary}>
            Listo
          </button>
        </>
      }
    >
      {canLook(host) ? (
        <>
          <Field label="Aplicar a">
            <Segmented label="Aplicar a" value={where} options={WHERE} onChange={(to) => setWhere(to)} />
          </Field>
          <Field label="Modo" note={where === 'site' ? host : undefined}>
            <Segmented label="Modo" value={look.mode} options={MODES} onChange={(mode) => set({ mode })} />
          </Field>
          {percent('Brillo', 'brightness', 50, 150)}
          {percent('Contraste', 'contrast', 50, 150)}
          {percent('Sepia', 'sepia', 0, 100)}
        </>
      ) : (
        <p className={pages.lead}>En las páginas donde inicias sesión no se cambia la apariencia, para que puedas reconocer si son las de verdad.</p>
      )}
    </Dialog>
  );
}

/** *Cambiar IP*: asked for as it opens. */
export function ChangeIpDialog({ chordId, name, onClose }: { chordId: string; name: string; onClose(): void }) {
  const [result, setResult] = useState<{ problem: string | null; place: Place | null } | null>(null);
  const asked = useRef(false);
  const ask = () => {
    setResult(null);
    void api.antidetect.changeIp(chordId).then(setResult, () => setResult({ problem: 'No se pudo cambiar la IP.', place: null }));
  };
  useEffect(() => {
    // Once: each time counts for the seller.
    if (asked.current) return;
    asked.current = true;
    void api.antidetect.changeIp(chordId).then(setResult, () => setResult({ problem: 'No se pudo cambiar la IP.', place: null }));
  }, [chordId]);
  return (
    <Dialog
      title="Cambiar IP"
      onClose={onClose}
      onSubmit={onClose}
      foot={
        <>
          {result?.problem && (
            <button type="button" className={styles.button} onClick={ask}>
              Intentar de nuevo
            </button>
          )}
          <button type="submit" className={styles.primary}>
            {result ? 'Listo' : 'Ocultar'}
          </button>
        </>
      }
    >
      <p className={result?.problem ? styles.problem : pages.lead} role="status">
        {!result
          ? `Realizando cambio de IP de ${name}… Espera unos segundos mientras la red de tu proveedor se actualiza.`
          : (result.problem ?? (result.place ? `Ahora sale por ${placeText(result.place)}` : 'La IP se cambió, pero no se pudo saber desde dónde sale.'))}
      </p>
    </Dialog>
  );
}
