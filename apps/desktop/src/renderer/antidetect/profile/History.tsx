/** Historial de navegación: the pages this profile has been to, and no other's. */
import { dayKey } from '@chord/core';
import type { VisitedPage } from '@chord/ipc';
import { X } from 'lucide-react';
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
  /** Those marked, by address. */
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const chosen = (pages ?? []).filter((p) => picked.has(p.url)).map((p) => p.url);
  const forget = async (urls: string[]) => {
    try {
      await api.antidetect.forgetPages(chord.id, urls);
      setSaid(urls.length === 1 ? 'Página quitada del historial.' : `${urls.length} páginas quitadas del historial.`);
      setPicked(new Set());
      setPages(await read());
    } catch {
      setSaid('No se pudo borrar.');
    }
  };
  const toggle = (url: string) => setPicked(picked.has(url) ? new Set([...picked].filter((other) => other !== url)) : new Set([...picked, url]));
  const days = Map.groupBy(pages ?? [], (p) => dayOf(p.at));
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
        {chosen.length > 0 && (
          <button type="button" className={styles.danger} onClick={() => void forget(chosen)}>
            Eliminar {chosen.length}
          </button>
        )}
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
      <div
        onKeyDown={(e) => {
          if (e.key.toLowerCase() !== 'a' || !(e.metaKey || e.ctrlKey)) return;
          e.preventDefault();
          setPicked(new Set(pages?.map((p) => p.url)));
        }}
      >
        {[...days].map(([day, visited]) => (
          <section key={day} aria-label={day}>
            <h2 className={settings.groupTitle}>{day}</h2>
            <div className={settings.group}>
              {visited.map((page) => (
                <div key={page.url} className={styles.row}>
                  <input type="checkbox" checked={picked.has(page.url)} aria-label={`Seleccionar ${page.title || page.url}`} onChange={() => toggle(page.url)} />
                  <button type="button" className={styles.page} title={page.url} onClick={() => void api.antidetect.visit(chord.id, page.url)}>
                    <span className={styles.rowText}>
                      <span className={styles.fieldLabel}>{page.title || page.url}</span>
                      <span className={styles.fieldNote}>{page.url}</span>
                    </span>
                  </button>
                  <time className={styles.fieldNote} dateTime={new Date(page.at).toISOString()}>
                    {new Date(page.at).toLocaleTimeString('es', { timeStyle: 'short' })}
                  </time>
                  <button type="button" className={styles.button} aria-label={`Quitar del historial ${page.title || page.url}`} title="Quitar del historial" onClick={() => void forget([page.url])}>
                    <X size={14} strokeWidth={2} aria-hidden />
                  </button>
                </div>
              ))}
            </div>
          </section>
        ))}
      </div>
    </>
  );
}

/** *Hoy*, *Ayer*, or the date. */
function dayOf(at: number): string {
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const day = dayKey(at);
  if (day === dayKey(Date.now())) return 'Hoy';
  if (day === dayKey(yesterday)) return 'Ayer';
  return new Date(at).toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}
