/**
 * Settings → Asistente → Prompts guardados: what you ask often, saved with a name, to send in one click from the chat
 * panel, the command bar (type its name) and Inicio.
 */
import { SAVED_PROMPT_NAME_MAX, SAVED_PROMPT_TEXT_MAX, SAVED_PROMPTS_MAX, type SavedPrompt } from '@chord/core';
import { Pencil, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { api } from './api';
import about from './AboutMe.module.css';
import keys from './ApiKeys.module.css';
import styles from './SavedPrompts.module.css';
import settings from './Settings.module.css';

const EXAMPLES: { name: string; text: string }[] = [
  { name: 'Resumir esta página', text: 'Resume esta página en 5 puntos clave, en español.' },
  { name: 'Explicar fácil', text: 'Explícame lo que dice esta página como si tuviera 12 años.' },
  { name: 'Tareas pendientes', text: 'Saca de esta página una lista de tareas o pasos a seguir.' },
  { name: 'Traducir al inglés', text: 'Traduce al inglés el texto que te pase a continuación, con un tono natural.' },
  { name: 'Responder correo', text: 'Ayúdame a redactar una respuesta breve y cordial a este mensaje.' },
];

export function SavedPrompts({ prompts }: { prompts: SavedPrompt[] }) {
  const [editing, setEditing] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [text, setText] = useState('');
  const full = prompts.length >= SAVED_PROMPTS_MAX && editing === null;

  const save = (next: SavedPrompt[]) => void api.settings.set({ prompts: next });
  const reset = () => {
    setEditing(null);
    setName('');
    setText('');
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const n = name.trim();
    const t = text.trim();
    if (!n || !t || full) return;
    save(editing ? prompts.map((p) => (p.id === editing ? { ...p, name: n, text: t } : p)) : [...prompts, { id: crypto.randomUUID(), name: n, text: t }]);
    reset();
  };
  const edit = (p: SavedPrompt) => {
    setEditing(p.id);
    setName(p.name);
    setText(p.text);
  };
  const offered = EXAMPLES.filter((e) => !prompts.some((p) => p.name === e.name));

  return (
    <>
      <h2 className={settings.groupTitle}>Prompts guardados</h2>
      <div className={settings.group}>
        <div className={about.about}>
          <p className={settings.rowDescription}>Lo que pides a menudo, a un clic: aparece como botón en el chat y en Inicio, y en la barra de comandos al escribir su nombre.</p>
          {prompts.length > 0 && (
            <ul className={styles.list}>
              {prompts.map((p) => (
                <li key={p.id} className={styles.item} data-editing={editing === p.id || undefined}>
                  <div className={styles.words}>
                    <span className={styles.name}>{p.name}</span>
                    <span className={styles.text}>{p.text}</span>
                  </div>
                  <button type="button" className={settings.linkButton} aria-label={`Editar ${p.name}`} title="Editar" onClick={() => edit(p)}>
                    <Pencil size={14} strokeWidth={1.75} />
                  </button>
                  <button
                    type="button"
                    className={settings.linkButton}
                    aria-label={`Borrar ${p.name}`}
                    title="Borrar"
                    onClick={() => {
                      if (editing === p.id) reset();
                      save(prompts.filter((x) => x.id !== p.id));
                    }}
                  >
                    <Trash2 size={14} strokeWidth={1.75} />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <form className={styles.form} onSubmit={submit}>
            <input
              className={keys.input}
              value={name}
              maxLength={SAVED_PROMPT_NAME_MAX}
              placeholder="Nombre (por ejemplo: Resumir esta página)"
              aria-label="Nombre del prompt"
              onChange={(e) => setName(e.target.value)}
            />
            <textarea
              className={about.text}
              value={text}
              maxLength={SAVED_PROMPT_TEXT_MAX}
              rows={3}
              placeholder="Lo que se envía al asistente"
              aria-label="Texto del prompt"
              onChange={(e) => setText(e.target.value)}
            />
            <div className={about.footer}>
              <div className={about.templates} role="group" aria-label="Ejemplos">
                {editing === null &&
                  offered.map((e) => (
                    <button
                      key={e.name}
                      type="button"
                      className={about.template}
                      onClick={() => {
                        setName(e.name);
                        setText(e.text);
                      }}
                    >
                      + {e.name}
                    </button>
                  ))}
              </div>
              <div className={styles.actions}>
                {editing !== null && (
                  <button type="button" className={about.template} onClick={reset}>
                    Cancelar
                  </button>
                )}
                <button type="submit" className={keys.button} disabled={!name.trim() || !text.trim() || full}>
                  {editing ? 'Guardar cambios' : 'Guardar prompt'}
                </button>
              </div>
            </div>
            {full && <p className={settings.rowDescription}>Puedes guardar hasta {SAVED_PROMPTS_MAX} prompts. Borra alguno para añadir otro.</p>}
          </form>
        </div>
      </div>
    </>
  );
}
