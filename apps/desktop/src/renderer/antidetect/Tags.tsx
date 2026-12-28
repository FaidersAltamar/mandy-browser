/** Choosing a profile's tag, and making one of your own: its name and what it's drawn as. */
import { antidetectOptions, dropTag, marksUsed, MAX_LABEL, putTag, TAG_ICONS, tagName, tagOf, TAGS, type TagIcon } from '@chord/core';
import type { SettingsSnapshot } from '@chord/ipc';
import { useState, type ReactNode } from 'react';
import { api } from '../settings/api';
import styles from './antidetect.module.css';
import { Dialog } from './Dialog';
import { TagGlyph, TagMark } from './look';
import pages from './pages.module.css';
import { Line, PickBox, TextBox, type Choice } from './profile/Boxes';

const ICON_NAMES: Record<TagIcon, string> = { none: 'Ninguno', attention: 'Atención', ok: 'De acuerdo', info: 'Información', user: 'Usuario', tag: 'Etiqueta' };

export const tagChoices = (settings: SettingsSnapshot['settings']): Choice[] =>
  marksUsed(settings).tags.map((t) => ({ value: t, label: tagName(t), mark: <TagMark tag={t} own={antidetectOptions(settings).tags} /> }));

/** `onMade`: with the one it's called by now, to be chosen where it was asked for. */
export function NewTag({ snapshot, onMade, onClose }: { snapshot: SettingsSnapshot; onMade(tag: string): void; onClose(): void }) {
  const { settings } = snapshot;
  const [name, setName] = useState('');
  const [icon, setIcon] = useState<TagIcon>('none');
  const [sure, setSure] = useState<string | null>(null);
  const tag = tagOf(name);
  const taken = tag !== null && (TAGS.some((t) => t.id === tag) || antidetectOptions(settings).tags.some((t) => t.name === tag));
  const own = marksUsed(settings).tags.filter((t) => !TAGS.some((mine) => mine.id === t));
  const save = () => {
    if (!tag || taken) return;
    void api.settings.set({ identity: putTag(settings.identity, { name: tag, icon }) });
    onMade(tag);
    onClose();
  };
  return (
    <Dialog
      title="Nueva etiqueta"
      problem={taken ? 'Ya hay una etiqueta con ese nombre.' : null}
      onClose={onClose}
      onSubmit={save}
      foot={
        <>
          <button type="button" className={styles.button} onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" className={styles.primary} disabled={!tag || taken}>
            Agregar etiqueta
          </button>
        </>
      }
    >
      <p className={pages.lead}>Escribe un nombre para reconocerla y elige su icono.</p>
      <Line>
        <TextBox label="Etiqueta personalizada" value={name} max={MAX_LABEL} focused onChange={setName} />
        <PickBox
          small
          label="Icono"
          value={icon}
          options={TAG_ICONS.map((i) => ({ value: i, label: ICON_NAMES[i], mark: <TagGlyph icon={i} /> }))}
          onChange={(next) => setIcon(TAG_ICONS.find((i) => i === next) ?? 'none')}
        />
      </Line>
      {own.length > 0 && (
        <section className={pages.ownTags} aria-label="Tus etiquetas">
          <h2 className={pages.quiet}>Tus etiquetas</h2>
          {own.map((t) => (
            <div key={t} className={pages.ownTag}>
              <TagMark tag={t} own={antidetectOptions(settings).tags} />
              <span className={pages.name}>{t}</span>
              <button
                type="button"
                className={styles.danger}
                aria-label={sure === t ? `Confirmar: eliminar ${t}` : `Eliminar ${t}`}
                title={sure === t ? undefined : 'Se quita también de los perfiles que la tienen'}
                onBlur={() => setSure(null)}
                onClick={() => (sure === t ? void api.settings.set({ identity: dropTag(settings.identity, t) }) : setSure(t))}
              >
                {sure === t ? 'Confirmar' : 'Eliminar'}
              </button>
            </div>
          ))}
        </section>
      )}
    </Dialog>
  );
}

/** The box a form has for it, and the one it opens: that goes outside the form, being another. */
export function useTagBox(snapshot: SettingsSnapshot, value: string, onChange: (tag: string) => void): { box: ReactNode; dialog: ReactNode } {
  const [making, setMaking] = useState(false);
  return {
    box: <PickBox label="Etiqueta" value={value} options={tagChoices(snapshot.settings)} more={{ label: 'Crear nueva etiqueta', open: () => setMaking(true) }} onChange={onChange} />,
    dialog: making && <NewTag snapshot={snapshot} onMade={onChange} onClose={() => setMaking(false)} />,
  };
}
