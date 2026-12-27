/**
 * Settings → Asistente → Sobre mí: a few lines about you that every chat is given as yours, so answers fit who you are
 * and what you do. Saved as you type; empty gives nothing.
 */
import { ASSISTANT_ABOUT_MAX } from '@chord/core';
import { useEffect, useRef, useState } from 'react';
import { api } from './api';
import styles from './AboutMe.module.css';
import settings from './Settings.module.css';

const TEMPLATES: { label: string; text: string }[] = [
  {
    label: 'Sobre mí',
    text: '- Nombre: \n- A qué me dedico: \n- Dónde vivo: \n- Mis intereses: ',
  },
  {
    label: 'Cómo quiero las respuestas',
    text: '- Tono: cercano y directo\n- Extensión: breve, con listas cuando ayuden\n- Evita: ',
  },
  {
    label: 'Lo que hago a menudo',
    text: '- Tareas diarias: \n- Sitios que más uso: \n- Flujos habituales: ',
  },
];

const SAVE_MS = 600;

export function AboutMe({ about }: { about: string }) {
  const [text, setText] = useState(about);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [editing, setEditing] = useState(false);
  // Changed elsewhere (sync, another Settings window) while you aren't typing here: shown as it is now.
  const [seen, setSeen] = useState(about);
  if (about !== seen) {
    setSeen(about);
    if (!editing) setText(about);
  }
  useEffect(() => () => clearTimeout(timer.current), []);
  const save = (value: string) => {
    clearTimeout(timer.current);
    void api.settings.set({ assistant: { about: value.slice(0, ASSISTANT_ABOUT_MAX) } });
  };
  const change = (value: string) => {
    setText(value);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => save(value), SAVE_MS);
  };
  const add = (template: string) => change(text.trim() ? `${text.trimEnd()}\n\n${template}` : template);

  return (
    <>
      <h2 className={settings.groupTitle}>Sobre mí</h2>
      <div className={settings.group}>
        <div className={styles.about}>
          <p className={settings.rowDescription}>
            Lo que escribas aquí se le da a cada chat como tuyo, para que las respuestas se ajusten a ti. Solo lo usa cuando ayuda, y nunca lo envía a ningún sitio web.
          </p>
          <textarea
            className={styles.text}
            value={text}
            maxLength={ASSISTANT_ABOUT_MAX}
            rows={6}
            placeholder="Por ejemplo: Soy diseñadora en Bogotá. Prefiero respuestas cortas, en español, con ejemplos."
            aria-label="Sobre mí"
            onFocus={() => setEditing(true)}
            onBlur={() => {
              setEditing(false);
              save(text);
            }}
            onChange={(e) => change(e.target.value)}
          />
          <div className={styles.footer}>
            <div className={styles.templates} role="group" aria-label="Plantillas">
              {TEMPLATES.map((t) => (
                <button key={t.label} type="button" className={styles.template} onClick={() => add(t.text)}>
                  + {t.label}
                </button>
              ))}
            </div>
            <span className={styles.count} aria-live="polite">
              {text.length} / {ASSISTANT_ABOUT_MAX}
            </span>
          </div>
        </div>
      </div>
    </>
  );
}
