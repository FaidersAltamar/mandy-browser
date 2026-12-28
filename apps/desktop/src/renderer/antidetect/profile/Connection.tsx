/** Conexión y proxy: where the profile goes out from. Saved with its button, since its open tabs reload. */
import type { AntidetectView, SettingsSnapshot } from '@chord/ipc';
import { useState } from 'react';
import { api } from '../../settings/api';
import { Row, SectionHeader, Switch } from '../../settings/controls';
import settings from '../../settings/Settings.module.css';
import styles from '../antidetect.module.css';
import { ChangeUrlField, changeUrlOf, NO_PROXY, placeText, ProxyFields, ProxyTester, readDraft, type ProxyDraft } from '../parts';
import { SavedProxyChoice, useProxies } from '../Proxies';
import { Shield, useView, type PageProps, type ProfileChord } from './shared';

function Proxy({ snapshot, chord, view, onSaved }: { snapshot: SettingsSnapshot; chord: ProfileChord; view: AntidetectView; onSaved(): void }) {
  const server = chord.proxy?.mode === 'server' ? chord.proxy.server : null;
  const saved: ProxyDraft = { ...NO_PROXY, on: Boolean(server), ...(server ? { scheme: server.scheme, host: server.host, port: String(server.port) } : {}), username: view.username ?? '' };
  const [draft, setDraft] = useState(saved);
  const [checking, setChecking] = useState(false);
  const { proxies } = useProxies();
  const inUse = proxies?.find((p) => p.usedBy.includes(chord.id));
  const [change, setChange] = useState('');
  const [savedAt, setSavedAt] = useState(view.changesAt);
  const changeUrl = changeUrlOf(change);
  const other = JSON.stringify(draft) !== JSON.stringify(saved);
  const changed = other || change.trim() !== '' || savedAt !== view.changesAt;
  const { proxy, login, problem: wrong } = readDraft(draft);
  const problem = wrong ?? (changeUrl === undefined ? '' : null);
  const sameServer = draft.host.trim() === saved.host && draft.port.trim() === saved.port;
  // The password is never shown again: left empty for the same proxy and user, the one kept stays.
  const keeps = Boolean(view.username) && sameServer && draft.username.trim() === view.username && !draft.password;
  const check = async () => {
    setChecking(true);
    await api.antidetect.view(chord.id, true).catch(() => null);
    setChecking(false);
    onSaved();
  };
  const take = async (id: string) => {
    await api.antidetect.useProxy(chord.id, id);
    await check();
  };
  const save = async () => {
    const bypass = proxy?.mode === 'server' && server && sameServer ? { ...proxy, server: { ...proxy.server, bypass: server.bypass } } : proxy;
    await api.antidetect.proxy(chord.id, bypass, !other || keeps ? 'keep' : login, changeUrl === null && savedAt && sameServer ? undefined : changeUrl);
    setChange('');
    setDraft({ ...draft, password: '' });
    if (proxy && other) await check();
    else onSaved();
  };
  return (
    <div className={settings.group}>
      <Row
        label="Navegar usando un proxy"
        description={chord.proxy && !server ? 'Usa una configuración especial. Al guardar aquí se reemplaza.' : 'Solo las pestañas de este perfil salen por él.'}
        control={<Switch label="Navegar usando un proxy" checked={draft.on} onChange={(on) => setDraft({ ...draft, on })} />}
      />
      {draft.on && <SavedProxyChoice snapshot={snapshot} except={chord.id} value={inUse?.id ?? ''} proxies={proxies} onChange={(p) => p && void take(p.id)} />}
      {draft.on && <ProxyFields draft={draft} onChange={setDraft} savedPassword={keeps} />}
      {draft.on && <ChangeUrlField value={change} savedAt={sameServer ? savedAt : null} onChange={setChange} onForget={() => setSavedAt(null)} />}
      {/* With the password kept and not shown, only main can try it: *Comprobar*. */}
      {draft.on && other && !keeps && (
        <div className={styles.field}>
          <ProxyTester draft={draft} />
        </div>
      )}
      <div className={styles.footer}>
        <span className={view.problem && !changed ? styles.problem : styles.fieldNote} role="status">
          {other ? 'Las pestañas de este perfil se recargarán.' : view.place ? <Shield>{placeText(view.place)}</Shield> : (view.problem ?? (server ? '' : <Shield real>Los sitios ven la IP de tu conexión.</Shield>))}
        </span>
        {!changed && server && (
          <button type="button" className={styles.button} disabled={checking} onClick={() => void check()}>
            {checking ? 'Comprobando…' : 'Comprobar'}
          </button>
        )}
        {!changed && view.changesAt && (
          <button type="button" className={styles.button} onClick={() => void api.antidetect.show('ip', [chord.id])}>
            Cambiar IP
          </button>
        )}
        <button type="button" className={styles.primary} disabled={!changed || problem !== null || checking} onClick={() => void save()}>
          Guardar
        </button>
      </div>
    </div>
  );
}

export function ConnectionPage(props: PageProps) {
  const { view, read } = useView(props);
  return (
    <>
      <SectionHeader title="Conexión y proxy" description={`Desde dónde sale ${props.chord.name}. La zona horaria, el idioma y la ubicación se ajustan solos a la IP del proxy.`} />
      {view && <Proxy key={JSON.stringify([props.chord.proxy, view.username, view.changesAt])} snapshot={props.snapshot} chord={props.chord} view={view} onSaved={read} />}
    </>
  );
}
