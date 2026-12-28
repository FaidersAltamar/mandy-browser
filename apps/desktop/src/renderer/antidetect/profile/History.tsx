/** Historial de navegación: the pages this profile has been to, and no other's. */
import type { VisitedPage } from '@chord/ipc';
import { useCallback, useEffect, useState } from 'react';
import { api } from '../../settings/api';
import { SectionHeader } from '../../settings/controls';
import settings from '../../settings/Settings.module.css';
import styles from '../antidetect.module.css';
import type { PageProps } from './shared';

export function HistoryPage({ chord }: PageProps) {
  const [query, setQuery] = useState('');
  const [pages, setPages] = useState<VisitedPage[] | null>(null);
  const [sure, setSure] = useState(false);
  const [said, setSaid] = useState('');
  const read = useCallback(() => api.antidetect.history(chord.id, query), [chord.id, query]);
  useEffect(() => {
    // A slow answer to what was typed before isn't shown over a newer one's.
    let current = true;
    read().then(
      (found) => current && setPages(found),
      () => current && setPages([]),
    );
    return () => void (current = false);
  }, [read]);
  const clear = async () => {
    if (!sure) return setSure(true);
    setSure(false);
    try {
      await api.antidetect.clearHistory(chord.id);
      setSaid('Historial borrado.');
      setPages(await read());
    } catch {
      setSaid('No se pudo borrar.');
    }
  };
  return (
    <>
      <SectionHeader title="Historial de navegación" description={`Las páginas que has visitado en ${chord.name}. Ningún otro perfil las ve.`} />
      <div className={styles.toolbar}>
        <input className={styles.input} type="search" value={query} placeholder="Buscar en el historial" aria-label="Buscar en el historial" onChange={(e) => setQuery(e.target.value)} />
        <button type="button" className={styles.danger} disabled={!pages?.length && !query} onBlur={() => setSure(false)} onClick={() => void clear()}>
          {sure ? 'Confirmar: borrar todo' : 'Limpiar historial'}
        </button>
      </div>
      <p className={settings.groupNote} role="status">
        {said || 'Se muestran las más recientes. Limpiar no cierra tus sesiones ni tus pestañas.'}
      </p>
      {pages && pages.length === 0 && (
        <div className={styles.empty}>
          <p className={styles.fieldLabel}>{query ? 'Nada coincide' : 'Sin historial'}</p>
        </div>
      )}
      {pages && pages.length > 0 && (
        <div className={settings.group}>
          {pages.map((page) => (
            <div key={page.url} className={styles.row}>
              <button type="button" className={styles.page} title={page.url} onClick={() => void api.antidetect.visit(chord.id, page.url)}>
                <span className={styles.rowText}>
                  <span className={styles.fieldLabel}>{page.title || page.url}</span>
                  <span className={styles.fieldNote}>{page.url}</span>
                </span>
              </button>
              <time className={styles.fieldNote} dateTime={new Date(page.at).toISOString()}>
                {new Date(page.at).toLocaleString('es', { dateStyle: 'short', timeStyle: 'short' })}
              </time>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
