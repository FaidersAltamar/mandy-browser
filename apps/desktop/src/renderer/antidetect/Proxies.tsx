/** Gestionar proxies: the ones you keep by name, which profiles go out by each, and giving one to a profile. */
import { proxyHost, proxyLabel, readProxyLines } from '@chord/core';
import type { KeptProxyRequest, ProxyTest, SavedProxy, SettingsSnapshot } from '@chord/ipc';
import { useCallback, useEffect, useState } from 'react';
import { api } from '../settings/api';
import { SectionHeader } from '../settings/controls';
import settings from '../settings/Settings.module.css';
import styles from './antidetect.module.css';
import { Field, NO_PROXY, placeText, ProxyFields, ProxyTester, readDraft, type ProxyDraft } from './parts';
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
  const { proxy, login, problem } = readDraft(draft);
  // The password is never shown again: left empty for the same proxy and user, the one kept stays.
  const keeps = Boolean(saved?.username) && proxyHost(draft.host) === server?.host && draft.port.trim() === String(server?.port) && draft.username.trim() === saved?.username && !draft.password;
  const save = async () => {
    if (!proxy) return;
    const result = await api.antidetect.keepProxies([{ id: saved?.id ?? null, name, proxy, login: keeps ? 'keep' : login }]).catch(() => ({ problem: FAILED }));
    if (result.problem) setFailed(result.problem);
    else onDone();
  };
  return (
    <form
      className={settings.group}
      onSubmit={(e) => {
        e.preventDefault();
        if (problem === null) void save();
      }}
    >
      <Field label="Nombre" note={saved && saved.usedBy.length > 0 ? 'Los perfiles que lo usan cambian con él, y sus pestañas se recargan.' : undefined}>
        <input className={styles.input} value={name} maxLength={80} placeholder="Como quieras llamarlo" aria-label="Nombre del proxy" onChange={(e) => setName(e.target.value)} />
      </Field>
      <ProxyFields draft={draft} onChange={setDraft} savedPassword={keeps} />
      {!keeps && (
        <div className={styles.field}>
          <ProxyTester draft={draft} />
        </div>
      )}
      <div className={styles.footer}>
        {failed && (
          <span className={styles.problem} role="alert">
            {failed}
          </span>
        )}
        <button type="button" className={styles.button} onClick={onDone}>
          Cancelar
        </button>
        <button type="submit" className={styles.primary} disabled={problem !== null}>
          Guardar
        </button>
      </div>
    </form>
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
    <form
      className={settings.group}
      onSubmit={(e) => {
        e.preventDefault();
        if (proxies.length > 0 && !problem) void save();
      }}
    >
      <Field label="Importar proxies" problem={problem ?? failed} note="Uno por línea, como host:puerto:usuario:contraseña. También con http://, https:// o socks5:// delante.">
        <textarea
          className={styles.area}
          rows={8}
          value={text}
          placeholder={'proxy.example:8080:usuario:contraseña'}
          aria-label="Proxies, uno por línea"
          spellCheck={false}
          autoFocus
          onChange={(e) => setText(e.target.value)}
        />
      </Field>
      <div className={styles.footer}>
        <button type="button" className={styles.button} onClick={onDone}>
          Cancelar
        </button>
        <button type="submit" className={styles.primary} disabled={proxies.length === 0 || problem !== null}>
          {proxies.length > 0 ? `Importar ${proxies.length}` : 'Importar'}
        </button>
      </div>
    </form>
  );
}

function SavedRow({ saved, names, onEdit, onGone }: { saved: SavedProxy; names: string[]; onEdit(): void; onGone(): void }) {
  const [test, setTest] = useState<ProxyTest | 'running' | null>(null);
  const [sure, setSure] = useState(false);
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
      <button type="button" className={styles.button} onClick={onEdit}>
        Editar
      </button>
      <button type="button" className={styles.danger} onBlur={() => setSure(false)} onClick={() => (sure ? void api.antidetect.forgetProxies([saved.id]).then(onGone) : setSure(true))}>
        {sure ? 'Confirmar' : 'Quitar'}
      </button>
    </div>
  );
}

export function ProxiesPage({ snapshot }: { snapshot: SettingsSnapshot }) {
  const { proxies, read } = useProxies();
  const [open, setOpen] = useState<{ edit: SavedProxy | null } | 'import' | null>(null);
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
      <SectionHeader title="Gestionar proxies" description="Guárdalos una vez y dáselos a cualquier perfil. Se guardan cifrados en esta computadora." />
      <div className={styles.toolbar}>
        <input
          className={styles.input}
          type="search"
          value={search}
          placeholder="Buscar por nombre, dirección, puerto o perfil"
          aria-label="Buscar proxy"
          onChange={(e) => setSearch(e.target.value)}
        />
        <button type="button" className={styles.button} onClick={() => setOpen('import')}>
          Importar
        </button>
        <button type="button" className={styles.primary} onClick={() => setOpen({ edit: null })}>
          Agregar proxy
        </button>
      </div>
      <div className={styles.after}>
        {open === 'import' && <Importer onDone={done} />}
        {open && open !== 'import' && <Editor key={open.edit?.id ?? 'new'} saved={open.edit} onDone={done} />}
      </div>
      {proxies?.length === 0 && !open && (
        <div className={styles.empty}>
          <p className={styles.fieldLabel}>No hay proxies guardados</p>
          <p className={styles.fieldNote}>Agrega uno, o importa la lista de tu proveedor.</p>
        </div>
      )}
      {shown.length > 0 && (
        <div className={`${settings.group} ${styles.list}`}>
          {shown.map((p) => (
            <SavedRow key={p.id} saved={p} names={names(p)} onEdit={() => setOpen({ edit: p })} onGone={read} />
          ))}
        </div>
      )}
      {proxies && proxies.length > 0 && shown.length === 0 && <p className={settings.groupNote}>Ningún proxy coincide con la búsqueda.</p>}
      <p className={settings.groupNote}>Quitar uno de aquí no lo quita de los perfiles que ya lo usan.</p>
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
