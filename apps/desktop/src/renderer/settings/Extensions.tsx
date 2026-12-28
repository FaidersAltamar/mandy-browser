/**
 * Settings → Extensions (ARCHITECTURE.md §12): open Mandy's extension store,
 * add an extension by its link or from your computer, see what's installed, open an extension's options, and
 * remove one. Removing asks a second time in place, never in a dialog.
 */
import { DEFAULT_SETTINGS, type ExtensionButtons } from '@chord/core';
import type { ExtensionInfo, SettingsSnapshot } from '@chord/ipc';
import { FileArchive, FolderOpen, HardDrive, Puzzle, RefreshCw, Store } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { api } from './api';
import { Row, SectionHeader, Segmented } from './controls';
import styles from './Extensions.module.css';
import settingsStyles from './Settings.module.css';

type Status = { kind: 'idle' } | { kind: 'busy'; text: string } | { kind: 'done'; text: string } | { kind: 'error'; text: string };

function AddExtension() {
  const [input, setInput] = useState('');
  const [status, setStatus] = useState<Status>({ kind: 'idle' });
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const text = input.trim();
    if (!text || status.kind === 'busy') return;
    setStatus({ kind: 'busy', text: 'Agregando…' });
    const result = await api.extensions.install(text).catch(() => ({ ok: false as const, error: 'No se pudo agregar esa extensión.', canceled: undefined }));
    if (result.ok) {
      setInput('');
      setStatus({ kind: 'done', text: `Se agregó ${result.name}.` });
    } else if (result.canceled) {
      setStatus({ kind: 'idle' });
    } else {
      setStatus({ kind: 'error', text: result.error });
    }
  };
  return (
    <form className={styles.add} onSubmit={(e) => void submit(e)}>
      <input
        className={styles.input}
        value={input}
        onChange={(e) => {
          setInput(e.target.value);
          if (status.kind !== 'busy') setStatus({ kind: 'idle' });
        }}
        placeholder="Pega un enlace de Chrome Web Store o un ID de extensión"
        aria-label="Enlace de Chrome Web Store o ID de extensión"
        aria-describedby="extension-add-status"
        spellCheck={false}
      />
      <button type="submit" className={styles.primary} disabled={!input.trim() || status.kind === 'busy'}>
        {status.kind === 'busy' ? 'Agregando…' : 'Agregar'}
      </button>
      <p id="extension-add-status" className={styles.status} data-kind={status.kind} role="status">
        {status.kind === 'idle' ? '' : status.text}
      </p>
    </form>
  );
}

/** Desde tu computadora: the extension's folder (as Chrome's "Load unpacked"), or its .zip or .crx. */
function AddFromComputer() {
  const [status, setStatus] = useState<Status>({ kind: 'idle' });
  const choose = async (kind: 'folder' | 'file') => {
    if (status.kind === 'busy') return;
    setStatus({ kind: 'busy', text: 'Instalando…' });
    const result = await api.extensions.installLocal(kind).catch(() => ({ ok: false as const, error: 'No se pudo instalar esa extensión.', canceled: undefined }));
    if (result.ok) setStatus({ kind: 'done', text: `Se instaló ${result.name}.` });
    else if (result.canceled) setStatus({ kind: 'idle' });
    else setStatus({ kind: 'error', text: result.error });
  };
  return (
    <div className={styles.localCard}>
      <HardDrive size={20} aria-hidden />
      <p>
        <strong>Desde tu computadora</strong>
        Instala una extensión que tengas descargada: su carpeta (la que tiene manifest.json) o su archivo .zip o .crx.
      </p>
      <div className={styles.localActions}>
        <button type="button" className={styles.secondary} disabled={status.kind === 'busy'} onClick={() => void choose('folder')}>
          <FolderOpen size={14} strokeWidth={2} aria-hidden /> Carpeta
        </button>
        <button type="button" className={styles.secondary} disabled={status.kind === 'busy'} onClick={() => void choose('file')}>
          <FileArchive size={14} strokeWidth={2} aria-hidden /> Archivo .zip o .crx
        </button>
      </div>
      <p className={styles.localStatus} data-kind={status.kind} role="status">
        {status.kind === 'idle' ? '' : status.text}
      </p>
    </div>
  );
}

/** *November 28*, and the year when it's another one. */
const dayOf = (at: number) => new Date(at).toLocaleDateString('es', { month: 'long', day: 'numeric', ...(new Date(at).getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }) });

/** An update that asks for more waits for you (#591). */
function HeldRow({ extension, held }: { extension: ExtensionInfo; held: NonNullable<ExtensionInfo['held']> }) {
  return (
    <div className={`${settingsStyles.row} ${styles.held}`}>
      <div className={settingsStyles.rowText}>
        <span className={settingsStyles.rowLabel}>Una actualización {held.already ? 'necesita tu aprobación' : 'pide más permisos'}</span>
        <span className={settingsStyles.rowDescription}>En espera desde el {dayOf(held.since)}. No recibirá actualizaciones, ni siquiera de seguridad, hasta que lo permitas.</span>
      </div>
      <button type="button" className={styles.review} aria-label={`Revisar la actualización de ${extension.name}`} onClick={() => void api.extensions.review(extension.profileId, extension.id)}>
        Revisar
      </button>
    </div>
  );
}

export function ExtensionRow({ extension }: { extension: ExtensionInfo }) {
  const [confirming, setConfirming] = useState(false);
  // "Remove" asks once more in place; the question goes away if it isn't answered.
  useEffect(() => {
    if (!confirming) return;
    const timer = setTimeout(() => setConfirming(false), 4000);
    return () => clearTimeout(timer);
  }, [confirming]);
  const row = (
    <div className={settingsStyles.row}>
      {extension.icon ? <img className={styles.icon} src={extension.icon} alt="" draggable={false} /> : <Puzzle className={styles.iconFallback} size={20} strokeWidth={1.75} aria-hidden />}
      <div className={settingsStyles.rowText}>
        <span className={settingsStyles.rowLabel}>
          {extension.name}
          <span className={styles.version}>{extension.version}</span>
          {extension.source === 'unpacked' && <span className={styles.tag}>Manual</span>}
          {!extension.loaded && <span className={styles.tag}>No se cargó</span>}
        </span>
        {extension.description && <span className={`${settingsStyles.rowDescription} ${styles.description}`}>{extension.description}</span>}
      </div>
      {extension.hasOptions && extension.loaded && (
        <button type="button" className={styles.quiet} onClick={() => void api.extensions.options(extension.profileId, extension.id)}>
          Opciones
        </button>
      )}
      <button
        type="button"
        className={styles.quiet}
        data-danger={confirming || undefined}
        aria-label={confirming ? `Quitar ${extension.name} definitivamente` : `Quitar ${extension.name}`}
        onClick={() => {
          if (!confirming) return setConfirming(true);
          void api.extensions.remove(extension.profileId, extension.id);
        }}
      >
        {confirming ? '¿Quitar definitivamente?' : 'Quitar'}
      </button>
    </div>
  );
  return (
    <div role="listitem" aria-label={extension.name}>
      {row}
      {extension.held && <HeldRow extension={extension} held={extension.held} />}
    </div>
  );
}

function CheckForUpdates({ waiting }: { waiting: boolean }) {
  const [status, setStatus] = useState<Status>({ kind: 'idle' });
  return (
    <span className={styles.updates}>
      <span className={styles.status} data-kind={status.kind} role="status">
        {status.kind === 'idle' ? '' : status.text === 'none' ? (waiting ? 'No hay otras actualizaciones.' : 'Todo está actualizado.') : status.text}
      </span>
      <button
        type="button"
        className={styles.quiet}
        disabled={status.kind === 'busy'}
        onClick={() => {
          setStatus({ kind: 'busy', text: 'Buscando…' });
          void api.extensions
            .update()
            .then((n) => setStatus({ kind: 'done', text: n > 0 ? `${n === 1 ? 'Se actualizó' : 'Se actualizaron'} ${n}.` : 'none' }))
            .catch(() => setStatus({ kind: 'error', text: 'No se pudo buscar actualizaciones.' }));
        }}
      >
        <RefreshCw size={14} strokeWidth={2} aria-hidden /> Buscar actualizaciones
      </button>
    </span>
  );
}

export function ExtensionsSection({ snapshot }: { snapshot: SettingsSnapshot }) {
  const { extensions, settings } = snapshot;
  return (
    <>
      <SectionHeader
        title="Extensiones"
        description="Extensiones de Chrome de Chrome Web Store: administradores de contraseñas, bloqueadores y más. Cada una se verifica con la firma de la tienda antes de instalarse."
      />
      <div className={settingsStyles.group}>
        <Row
          label="Mostrar botones de extensiones"
          description="Flotando: un panel oculto en el borde de la página que aparece al acercar el cursor; arrástralo a cualquier borde. En la barra de título: las fijadas tienen un botón."
          changed={settings.extensionButtons !== DEFAULT_SETTINGS.extensionButtons}
          onReset={() => void api.settings.set({ extensionButtons: DEFAULT_SETTINGS.extensionButtons })}
          control={
            <Segmented<ExtensionButtons>
              label="Mostrar botones de extensiones"
              value={settings.extensionButtons}
              options={[
                { value: 'floating', label: 'Flotando sobre la página' },
                { value: 'titleBar', label: 'En la barra de título' },
              ]}
              onChange={(extensionButtons) => void api.settings.set({ extensionButtons })}
            />
          }
        />
      </div>

      <h2 className={settingsStyles.groupTitle}>Agregar una extensión</h2>
      <div className={styles.storeCard}>
        <Store size={20} aria-hidden />
        <p>
          <strong>Tienda de extensiones de Mandy</strong>
          Busca entre todas las extensiones de Chrome Web Store, mira qué permisos piden e instálalas con un clic.
        </p>
        <button type="button" className={styles.primary} onClick={() => void api.settings.openStore()}>
          Abrir la tienda
        </button>
      </div>
      <AddExtension />
      <p className={styles.hint}>¿Ya tienes el enlace o el ID de una extensión? Pégalo aquí arriba.</p>
      <AddFromComputer />

      <div className={styles.listHead}>
        <h2 className={settingsStyles.groupTitle}>Instaladas</h2>
        {extensions.some((e) => e.source === 'store') && <CheckForUpdates waiting={extensions.some((e) => e.held !== null)} />}
      </div>
      {extensions.length === 0 ? (
        <p className={styles.empty}>Aún no hay extensiones.</p>
      ) : (
        <div className={settingsStyles.group} role="list" aria-label="Extensiones instaladas">
          {extensions.map((e) => (
            <ExtensionRow key={`${e.profileId}:${e.id}`} extension={e} />
          ))}
        </div>
      )}
    </>
  );
}
