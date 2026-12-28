/** Importar en masa: a profile for each row of a spreadsheet, looked over before any is made. */
import { generateSeed, isAntidetect, MAX_NEW_SPACES, proxyLabel, tagName } from '@chord/core';
import { MAX_COOKIE_BYTES, type NewSpaceRequest, type SettingsSnapshot } from '@chord/ipc';
import { useRef, useState } from 'react';
import { api } from '../settings/api';
import { SectionHeader } from '../settings/controls';
import settings from '../settings/Settings.module.css';
import styles from './antidetect.module.css';
import { colorAt, Field } from './parts';
import { MAX_SHEET_BYTES, readSheet, SHEET_COLUMNS, sheetProfiles, sheetTemplate, type SheetProfile } from './sheet';

const SHOWN = 200;

/** As many at once as a request takes. */
function batches(spaces: readonly NewSpaceRequest[]): NewSpaceRequest[][] {
  const out: NewSpaceRequest[][] = [[]];
  let bytes = 0;
  for (const space of spaces) {
    const size = space.cookies?.byteLength ?? 0;
    if (out.at(-1)!.length > 0 && (out.at(-1)!.length === MAX_NEW_SPACES || bytes + size > MAX_COOKIE_BYTES)) {
      out.push([]);
      bytes = 0;
    }
    out.at(-1)!.push(space);
    bytes += size;
  }
  return out;
}

export function ImportPage({ snapshot, onClose }: { snapshot: SettingsSnapshot; onClose(): void }) {
  const [file, setFile] = useState<{ name: string; rows: SheetProfile[] } | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [said, setSaid] = useState('');
  const [done, setDone] = useState<number | null>(null);
  const good = file?.rows.filter((r) => !r.problem) ?? [];
  const bad = (file?.rows.length ?? 0) - good.length;

  const open = async (chosen: File | undefined) => {
    if (!chosen) return;
    setFile(null);
    setSaid('');
    setProblem(null);
    const cells = chosen.size > MAX_SHEET_BYTES ? null : await readSheet(new Uint8Array(await chosen.arrayBuffer())).catch(() => null);
    if (!cells) return setProblem('No se pudo leer. Usa un archivo .xlsx o .csv.');
    const rows = sheetProfiles(cells);
    if (!rows) return setProblem('La primera fila debe tener los nombres de las columnas, y una debe ser “Nombre”.');
    if (rows.length === 0) return setProblem('Ese archivo no tiene perfiles: escribe uno en cada fila, debajo de los nombres de las columnas.');
    setFile({ name: chosen.name, rows: rows.map((r) => (r.problem || new Blob([r.cookies]).size <= MAX_COOKIE_BYTES ? r : { ...r, problem: 'Tiene demasiadas cookies.' })) });
  };

  const create = async () => {
    const { every } = snapshot.settings.identity;
    const had = snapshot.chords.filter(isAntidetect).length;
    const spaces = good.map((r, i): NewSpaceRequest => ({
      name: r.name,
      color: colorAt(had + i),
      identity: { ...every, on: true, seed: generateSeed(), about: { ...(r.tag ? { tag: r.tag } : {}), ...(r.group ? { group: r.group } : {}), ...(r.notes ? { notes: r.notes } : {}) } },
      proxy: r.proxy?.proxy ?? null,
      login: r.proxy?.login ?? null,
      saved: null,
      cookies: r.cookies ? new TextEncoder().encode(r.cookies) : null,
    }));
    let made = 0;
    let unread = 0;
    let failed: string | null = null;
    setDone(0);
    for (const batch of batches(spaces)) {
      const result = await api.antidetect.create(batch).catch(() => null);
      failed = result ? result.problem : 'No se pudieron crear todos los perfiles.';
      if (failed) break;
      made += result!.ids.length;
      unread += result!.unread;
      setDone(made);
    }
    setDone(null);
    setProblem(failed);
    // Those made aren't offered again.
    setFile(failed && file ? { ...file, rows: good.slice(made) } : null);
    setSaid(`${made} ${made === 1 ? 'perfil creado' : 'perfiles creados'}.${unread > 0 ? ` En ${unread}, las cookies no se pudieron leer.` : ''}`);
  };

  return (
    <>
      <SectionHeader title="Importar en masa" description="Crea un perfil por cada fila de una hoja de cálculo, con su proxy y sus cookies." />
      <div className={settings.group}>
        <Field label="1. Rellena la plantilla" note={`Columnas: ${SHEET_COLUMNS.join(', ')}. Solo el nombre es obligatorio. El proxy va como host:puerto:usuario:contraseña.`}>
          <div className={styles.inline}>
            <button
              type="button"
              className={styles.button}
              onClick={() =>
                void api.antidetect.saveTemplate(sheetTemplate()).then(
                  (saved) => saved && setSaid('Plantilla guardada.'),
                  () => setProblem('No se pudo guardar la plantilla.'),
                )
              }
            >
              Descargar plantilla…
            </button>
          </div>
        </Field>
        <Field
          label="2. Elige el archivo"
          problem={problem}
          note={
            file
              ? `${file.name}: ${good.length} ${good.length === 1 ? 'perfil listo' : 'perfiles listos'}${bad > 0 ? `, ${bad} con problemas que no se crearán` : ''}.`
              : 'Excel (.xlsx) o CSV. También valen las columnas en inglés: Name, Tag, Proxy, Cookie y Annotation.'
          }
        >
          <div className={styles.inline}>
            <input
              ref={picker}
              type="file"
              hidden
              accept=".xlsx,.csv"
              aria-label="Hoja de cálculo"
              onChange={(e) => {
                void open(e.target.files?.[0]);
                // The same file, corrected, can be chosen again.
                e.target.value = '';
              }}
            />
            <button type="button" className={styles.button} disabled={done !== null} onClick={() => picker.current?.click()}>
              {file ? 'Elegir otro…' : 'Elegir archivo…'}
            </button>
          </div>
        </Field>
        <div className={styles.footer}>
          <span className={styles.fieldNote} role="status">
            {done === null ? said : `Creando… ${done} de ${good.length}`}
          </span>
          <button type="button" className={styles.button} onClick={onClose}>
            {said && !file ? 'Ver perfiles' : 'Cancelar'}
          </button>
          <button type="button" className={styles.primary} disabled={good.length === 0 || done !== null} onClick={() => void create()}>
            {good.length === 1 ? 'Crear 1 perfil' : `Crear ${good.length || ''} perfiles`}
          </button>
        </div>
      </div>
      {file && (
        <>
          <h2 className={settings.groupTitle}>Vista previa</h2>
          <div className={settings.group}>
            {file.rows.slice(0, SHOWN).map((r) => (
              <div key={r.row} className={styles.row}>
                <span className={styles.fieldNote}>{r.row}</span>
                <span className={styles.rowText}>
                  <span className={styles.fieldLabel}>{r.name || 'Sin nombre'}</span>
                  <span className={styles.fieldNote}>
                    {[r.group, r.tag && tagName(r.tag), r.proxy ? proxyLabel(r.proxy.proxy) : 'Sin proxy propio', r.cookies && 'Con cookies'].filter(Boolean).join(' · ')}
                  </span>
                </span>
                {r.problem && <span className={styles.problem}>{r.problem}</span>}
              </div>
            ))}
          </div>
          {file.rows.length > SHOWN && <p className={settings.groupNote}>Y {file.rows.length - SHOWN} más.</p>}
        </>
      )}
    </>
  );
}
