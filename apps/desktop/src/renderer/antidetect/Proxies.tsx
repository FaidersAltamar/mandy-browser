/** Gestionar proxies: the ones you keep by name, which profiles go out by each, and giving one to a profile. */
import { isAntidetect, isTrashed, proxyHost, proxyLabel, readProxyLines } from '@chord/core';
import type { KeptProxyRequest, ProxyTest, SavedProxy, SettingsSnapshot } from '@chord/ipc';
import { FileDown } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { api } from '../settings/api';
import { SectionHeader } from '../settings/controls';
import settings from '../settings/Settings.module.css';
import styles from './antidetect.module.css';
import { Dialog } from './Dialog';
import pages from './pages.module.css';
import { ChangeUrlField, changeUrlOf, Field, NO_PROXY, placeText, ProxyFields, ProxyTester, readDraft, type ProxyDraft } from './parts';
import { Select } from './profile/shared';

/** The saved ones; null until they're known. */
export function useProxies(): { proxies: SavedProxy[] | null; read(): void } {
  const [proxies, setProxies] = useState<SavedProxy[] | null>(null);
  const read = useCallback(() => void api.antidetect.proxies().then(setProxies, () => setProxies([])), []);
  useEffect(read, [read]);
  return { proxies, read };
}

const FAILED = 'No se pudo guardar el proxy.';

function Editor({ saved, onDone }: { saved: SavedProxy | null; onDone(): void }) {
  const server = saved?.proxy.mode === 'server' ? saved.proxy.server : null;
  const [name, setName] = useState(saved?.name ?? '');
  const [draft, setDraft] = useState<ProxyDraft>({
    ...NO_PROXY,
    on: true,
    ...(server ? { scheme: server.scheme, host: server.host, port: String(server.port) } : {}),
    username: saved?.username ?? '',
  });
  const [failed, setFailed] = useState<string | null>(null);
  const [change, setChange] = useState('');
  const [savedAt, setSavedAt] = useState(saved?.changesAt ?? null);
  const changeUrl = changeUrlOf(change);
  const { proxy, login, problem: wrong } = readDraft(draft);
  const problem = wrong ?? (changeUrl === undefined ? '' : null);
  // The password is never shown again: left empty for the same proxy and user, the one kept stays.
  const keeps = Boolean(saved?.username) && proxyHost(draft.host) === server?.host && draft.port.trim() === String(server?.port) && draft.username.trim() === saved?.username && !draft.password;
  const save = async () => {
    if (!proxy) return;
    const result = await api.antidetect.keepProxies([{ id: saved?.id ?? null, name, proxy, login: keeps ? 'keep' : login, ...(changeUrl === null && savedAt ? {} : { changeUrl }) }]).catch(() => ({ problem: FAILED }));
    if (result.problem) setFailed(result.problem);
    else onDone();
  };
  return (
    <Dialog
      title={saved ? 'Editar proxy' : 'Agregar proxy'}
      problem={failed}
      onClose={onDone}
      onSubmit={() => problem === null && void save()}
      foot={
        <>
          <button type="button" className={styles.button} onClick={onDone}>
            Cancelar
          </button>
          <button type="submit" className={styles.primary} disabled={problem !== null}>
            Guardar
          </button>
        </>
      }
    >
      <Field label="Nombre" note={saved && saved.usedBy.length > 0 ? 'Los perfiles que lo usan cambian con él, y sus pestañas se recargan.' : undefined}>
        <input className={styles.input} data-first value={name} maxLength={80} placeholder="Como quieras llamarlo" aria-label="Nombre del proxy" onChange={(e) => setName(e.target.value)} />
      </Field>
      <ProxyFields draft={draft} onChange={setDraft} savedPassword={keeps} />
      <ChangeUrlField value={change} savedAt={savedAt} onChange={setChange} onForget={() => setSavedAt(null)} />
      {!keeps && (
        <div className={styles.field}>
          <ProxyTester draft={draft} />
        </div>
      )}
    </Dialog>
  );
}

function Importer({ onDone }: { onDone(): void }) {
  const [text, setText] = useState('');
  const [failed, setFailed] = useState<string | null>(null);
  const { proxies, problem } = readProxyLines(text, 500);
  const save = async () => {
    const kept = proxies.map(({ proxy, login }): KeptProxyRequest => ({
      id: null,
      name: '',
      proxy,
      login,
    }));
    const result = await api.antidetect.keepProxies(kept).catch(() => ({ problem: FAILED }));
    if (result.problem) setFailed(result.problem);
    else onDone();
  };
  return (
    <Dialog
      title="Importar proxies"
      onClose={onDone}
      onSubmit={() => proxies.length > 0 && !problem && void save()}
      foot={
        <>
          <button type="button" className={styles.button} onClick={onDone}>
            Cancelar
          </button>
          <button type="submit" className={styles.primary} disabled={proxies.length === 0 || problem !== null}>
            {proxies.length > 0 ? `Importar ${proxies.length}` : 'Importar'}
          </button>
        </>
      }
    >
      <Field label="Proxies" problem={problem ?? failed} note="Uno por línea, como host:puerto:usuario:contraseña. También con http://, https:// o socks5:// delante.">
        <textarea
          className={styles.area}
          data-first
          rows={8}
          value={text}
          placeholder={'proxy.example:8080:usuario:contraseña'}
          aria-label="Proxies, uno por línea"
          spellCheck={false}
          onChange={(e) => setText(e.target.value)}
        />
      </Field>
    </Dialog>
  );
}

/** Gives one to a profile, which goes out by it from now on. */
function Linker({ saved, snapshot, onDone }: { saved: SavedProxy; snapshot: SettingsSnapshot; onDone(): void }) {
  const profiles = snapshot.chords.filter((c) => isAntidetect(c) && !isTrashed(snapshot.settings, c) && !saved.usedBy.includes(c.id));
  const [id, setId] = useState('');
  const [failed, setFailed] = useState<string | null>(null);
  const link = async () => {
    if (!id) return;
    const result = await api.antidetect.useProxy(id, saved.id).then(
      () => null,
      () => 'No se pudo vincular el proxy.',
    );
    if (result) setFailed(result);
    else onDone();
  };
  return (
    <Dialog
      title="Vincular a un perfil"
      problem={failed}
      note={saved.usedBy.length > 0 ? 'Otro perfil ya lo usa: con la misma IP pueden relacionarse.' : ''}
      onClose={onDone}
      onSubmit={() => void link()}
      foot={
        <>
          <button type="button" className={styles.button} onClick={onDone}>
            Cancelar
          </button>
          <button type="submit" className={styles.primary} disabled={!id}>
            Vincular
          </button>
        </>
      }
    >
      <p className={pages.lead}>El perfil saldrá por “{saved.name}”, y sus pestañas abiertas se recargarán.</p>
      <Field label="Perfil">
        <div className={styles.inline}>
          <Select
            label="Perfil"
            value={id}
            options={[{ value: '', label: profiles.length > 0 ? 'Elegir…' : 'Todos los perfiles lo usan' }, ...profiles.map((c) => ({ value: c.id, label: c.name }))]}
            onChange={setId}
          />
        </div>
      </Field>
    </Dialog>
  );
}

function Forget({ saved, onDone }: { saved: SavedProxy; onDone(): void }) {
  return (
    <Dialog
      title="Eliminar proxy"
      onClose={onDone}
      onSubmit={() => void api.antidetect.forgetProxies([saved.id]).then(onDone, onDone)}
      foot={
        <>
          <button type="button" className={styles.button} onClick={onDone}>
            Cancelar
          </button>
          <button type="submit" className={styles.dangerPrimary}>
            Eliminar
          </button>
        </>
      }
    >
      <p className={pages.lead}>¿Eliminar “{saved.name}” de la lista? Los perfiles que ya lo usan siguen saliendo por él.</p>
    </Dialog>
  );
}

function SavedRow({ saved, names, onOpen }: { saved: SavedProxy; names: string[]; onOpen(kind: 'edit' | 'link' | 'forget'): void }) {
  const [test, setTest] = useState<ProxyTest | 'running' | null>(null);
  const run = () => {
    setTest('running');
    void api.antidetect.testSaved(saved.id).then(setTest, () => setTest({ ok: false, message: 'No se pudo probar el proxy.' }));
  };
  const said = test === 'running' ? 'Probando…' : test?.ok ? `Funciona (${test.ms} ms). ${test.place ? placeText(test.place) : ''}` : test?.message;
  return (
    <div className={styles.profile}>
      <div className={`${styles.profileText} ${styles.grow}`}>
        <span className={styles.fieldLabel}>{saved.name}</span>
        <span className={styles.fieldNote}>
          {proxyLabel(saved.proxy)}
          {saved.username ? ` · ${saved.username}` : ''}
        </span>
        <span className={styles.fieldNote} title={names.join(', ')}>
          {names.length === 0 ? 'Sin usar' : `En ${names.length} ${names.length === 1 ? 'perfil' : 'perfiles'}: ${names.join(', ')}`}
        </span>
        {said && (
          <span className={test !== 'running' && test?.ok === false ? styles.problem : styles.fieldNote} role="status" data-whole>
            {said}
          </span>
        )}
      </div>
      <button type="button" className={styles.button} disabled={test === 'running'} onClick={run}>
        Probar
      </button>
      <button type="button" className={styles.button} onClick={() => onOpen('link')}>
        Vincular
      </button>
      <button type="button" className={styles.button} onClick={() => onOpen('edit')}>
        Editar
      </button>
      <button type="button" className={styles.danger} onClick={() => onOpen('forget')}>
        Eliminar
      </button>
    </div>
  );
}

type Open = { kind: 'add' | 'import' } | { kind: 'edit' | 'link' | 'forget'; saved: SavedProxy };

export function ProxiesPage({ snapshot }: { snapshot: SettingsSnapshot }) {
  const { proxies, read } = useProxies();
  const [open, setOpen] = useState<Open | null>(null);
  const [search, setSearch] = useState('');
  const names = (p: SavedProxy) => p.usedBy.flatMap((id) => snapshot.chords.find((c) => c.id === id)?.name ?? []);
  const wanted = search.trim().toLowerCase();
  const shown = (proxies ?? []).filter((p) => [p.name, proxyLabel(p.proxy), p.username ?? '', ...names(p)].some((t) => t.toLowerCase().includes(wanted)));
  const done = () => {
    setOpen(null);
    read();
  };
  return (
    <>
      <div className={pages.top}>
        <SectionHeader title="Gestionar proxies" description="Guárdalos una vez y dáselos a cualquier perfil. Se guardan cifrados en esta computadora." />
        <button type="button" className={styles.button} aria-label="Importar proxies" title="Importar proxies" onClick={() => setOpen({ kind: 'import' })}>
          <FileDown size={15} strokeWidth={1.75} aria-hidden />
        </button>
        <button type="button" className={styles.primary} onClick={() => setOpen({ kind: 'add' })}>
          Agregar proxy
        </button>
      </div>
      {open?.kind === 'import' && <Importer onDone={done} />}
      {open?.kind === 'add' && <Editor saved={null} onDone={done} />}
      {open?.kind === 'edit' && <Editor saved={open.saved} onDone={done} />}
      {open?.kind === 'link' && <Linker saved={open.saved} snapshot={snapshot} onDone={done} />}
      {open?.kind === 'forget' && <Forget saved={open.saved} onDone={done} />}
      <h2 className={settings.groupTitle}>Lista de proxies</h2>
      <p className={settings.groupNote}>Los que tienes y qué perfiles salen por cada uno.</p>
      {proxies?.length === 0 && (
        <div className={styles.empty}>
          <p className={styles.fieldLabel}>No hay proxies guardados</p>
          <p className={styles.fieldNote}>Agrega uno, o importa la lista de tu proveedor.</p>
        </div>
      )}
      {proxies && proxies.length > 0 && (
        <div className={`${styles.toolbar} ${pages.find}`}>
          <input
            className={styles.input}
            type="search"
            value={search}
            placeholder="Buscar por nombre, dirección, puerto o perfil"
            aria-label="Buscar proxy"
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      )}
      {shown.length > 0 && (
        <div className={`${settings.group} ${styles.list}`}>
          {shown.map((p) => (
            <SavedRow key={p.id} saved={p} names={names(p)} onOpen={(kind) => setOpen({ kind, saved: p })} />
          ))}
        </div>
      )}
      {proxies && proxies.length > 0 && shown.length === 0 && <p className={settings.groupNote}>Ningún proxy coincide con la búsqueda.</p>}
    </>
  );
}

/** *Usar proxy guardado*: which one; it says when another profile goes out by it. `except`: the profile it's for. */
export function SavedProxyChoice({
  snapshot,
  proxies,
  except,
  value,
  onChange,
}: {
  snapshot: SettingsSnapshot;
  proxies: SavedProxy[] | null;
  except?: string;
  value: string;
  onChange(saved: SavedProxy | null): void;
}) {
  if (!proxies || proxies.length === 0) return null;
  const others = proxies.find((p) => p.id === value)?.usedBy.filter((id) => id !== except) ?? [];
  const names = others.flatMap((id) => snapshot.chords.find((c) => c.id === id)?.name ?? []);
  return (
    <Field label="Usar proxy guardado" note={names.length > 0 ? `Ya lo usa ${names.join(', ')}: dos perfiles con la misma IP pueden relacionarse.` : 'De los que guardaste en Gestionar proxies.'}>
      <Select
        label="Usar proxy guardado"
        value={value}
        options={[
          { value: '', label: 'Elegir…' },
          ...proxies.map((p) => ({
            value: p.id,
            label: `${p.name} (${proxyLabel(p.proxy)})`,
          })),
        ]}
        onChange={(id) => onChange(proxies.find((p) => p.id === id) ?? null)}
      />
    </Field>
  );
}
