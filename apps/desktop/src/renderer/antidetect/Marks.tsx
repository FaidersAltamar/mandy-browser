/** The boxes for one profile or several: its tag, its group, its name, its note, and the two ways of deleting it. */
import { identityOf, marksUsed, MAX_GROUP, MAX_LABEL, MAX_NOTE_COUNT, MAX_NOTE_TITLE, MAX_NOTES, namesFrom, tagName, tagOf, TRASH_DAYS, type ProfileNote } from '@chord/core';
import type { SettingsSnapshot } from '@chord/ipc';
import { useState, type ReactNode } from 'react';
import { api } from '../settings/api';
import { RadioGroup } from '../settings/controls';
import styles from './antidetect.module.css';
import { Dialog } from './Dialog';
import { TagMark } from './look';
import { Field } from './parts';
import pages from './pages.module.css';
import { markProfiles, type ProfileChord } from './profile/shared';

interface Props {
  snapshot: SettingsSnapshot;
  chosen: ProfileChord[];
  onClose(): void;
}
const OTHER = '\n';

const counted = (chosen: ProfileChord[]) => (chosen.length === 1 ? `“${chosen[0]!.name}”` : `${chosen.length} perfiles seleccionados`);

function Buttons({ can, danger, label = 'Confirmar', onClose }: { can: boolean; danger?: boolean; label?: string; onClose(): void }) {
  return (
    <>
      <button type="button" className={styles.button} onClick={onClose}>
        Cancelar
      </button>
      <button type="submit" className={danger ? styles.dangerPrimary : styles.primary} disabled={!can}>
        {label}
      </button>
    </>
  );
}

/** What they all have, when it's the same. */
const shared = ({ snapshot, chosen }: Props, of: 'tag' | 'group') => {
  const all = new Set(chosen.map((c) => identityOf(snapshot.settings, c).about?.[of] ?? ''));
  return all.size === 1 ? [...all][0]! : null;
};

function Choices({ label, value, choices, onChange }: { label: string; value: string | null; choices: { value: string; label: string; mark?: ReactNode }[]; onChange(value: string): void }) {
  return (
    <RadioGroup className={pages.choices} label={label}>
      {choices.map((c) => (
        <button key={c.value} type="button" role="radio" aria-checked={c.value === value} className={pages.choice} onClick={() => onChange(c.value)}>
          <span className={pages.radio} aria-hidden />
          {c.mark}
          <span className={pages.name}>{c.label}</span>
        </button>
      ))}
    </RadioGroup>
  );
}

export function TagDialog(props: Props) {
  const { snapshot, chosen, onClose } = props;
  const [value, setValue] = useState<string | null>(() => shared(props, 'tag'));
  const [own, setOwn] = useState('');
  const tag = value === OTHER ? tagOf(own) : value;
  const save = () => {
    if (tag === null) return;
    markProfiles(snapshot, chosen, { tag: tag || undefined });
    onClose();
  };
  return (
    <Dialog title="Cambiar etiqueta" onClose={onClose} onSubmit={save} foot={<Buttons can={tag !== null} onClose={onClose} />}>
      <p className={pages.lead}>Establece una etiqueta para {counted(chosen)}.</p>
      <Choices
        label="Etiqueta"
        value={value}
        choices={[
          ...marksUsed(snapshot.settings).tags.map((t) => ({ value: t, label: tagName(t), mark: chosen[0] && <TagMark tag={t} theme={chosen[0].theme} /> })),
          { value: OTHER, label: 'Otro' },
          { value: '', label: 'Sin etiqueta' },
        ]}
        onChange={setValue}
      />
      {value === OTHER && (
        <input className={styles.input} value={own} maxLength={MAX_LABEL} placeholder="Nombre de la etiqueta" aria-label="Nombre de la etiqueta" autoFocus onChange={(e) => setOwn(e.target.value)} />
      )}
    </Dialog>
  );
}

export function GroupDialog(props: Props) {
  const { snapshot, chosen, onClose } = props;
  const { groups } = marksUsed(snapshot.settings);
  const [value, setValue] = useState<string | null>(() => (groups.length === 0 ? OTHER : shared(props, 'group')));
  const [own, setOwn] = useState('');
  const group = value === OTHER ? own.trim() || null : value;
  const save = () => {
    if (group === null) return;
    markProfiles(snapshot, chosen, { group: group || undefined });
    onClose();
  };
  return (
    <Dialog title="Mover a un grupo" onClose={onClose} onSubmit={save} foot={<Buttons can={group !== null} onClose={onClose} />}>
      <p className={pages.lead}>Elige el grupo de {counted(chosen)}. Los del mismo grupo se muestran juntos en la lista.</p>
      <Choices label="Grupo" value={value} choices={[...groups.map((g) => ({ value: g, label: g })), { value: OTHER, label: 'Grupo nuevo' }, { value: '', label: 'Sin grupo' }]} onChange={setValue} />
      {value === OTHER && (
        <input className={styles.input} value={own} maxLength={MAX_GROUP} placeholder="Nombre del grupo" aria-label="Nombre del grupo" autoFocus onChange={(e) => setOwn(e.target.value)} />
      )}
    </Dialog>
  );
}

export function RenameDialog({ chosen, onClose }: Props) {
  const one = chosen.length === 1 ? chosen[0]! : null;
  const [text, setText] = useState(one?.name ?? '');
  const [first, setFirst] = useState('1');
  const from = /^\d{1,6}$/.test(first) ? Number(first) : null;
  const can = Boolean(text.trim()) && (one !== null || from !== null) && chosen.length > 0;
  const names = () =>
    one
      ? { [one.id]: text.trim() }
      : namesFrom(
          text,
          from!,
          chosen.map((c) => c.id),
        );
  const save = () => {
    if (!can) return;
    void api.antidetect.rename(names());
    onClose();
  };
  return (
    <Dialog title="Renombrar" note={!one && can ? `Ejemplo: ${Object.values(names()).slice(0, 2).join(', ')}` : ''} onClose={onClose} onSubmit={save} foot={<Buttons can={can} onClose={onClose} />}>
      <p className={pages.lead}>{one ? 'Escribe el nombre nuevo.' : `Un nombre para ${counted(chosen)}: se numeran en el orden de la lista.`}</p>
      <Field label="Nombre">
        <input className={styles.input} data-first value={text} maxLength={one ? 64 : 56} aria-label="Nombre" onChange={(e) => setText(e.target.value)} />
      </Field>
      {!one && (
        <Field label="Comienza en" problem={first.trim() && from === null ? 'Escribe un número.' : null}>
          <input className={styles.port} value={first} inputMode="numeric" aria-label="Comienza en" onChange={(e) => setFirst(e.target.value)} />
        </Field>
      )}
    </Dialog>
  );
}

/** *Anotaciones*: the profile's notes, and the one being written. */
export function NoteDialog({ snapshot, chosen, onClose }: Props) {
  const chord = chosen[0];
  const notes = (chord && identityOf(snapshot.settings, chord).about?.notes) ?? [];
  /** Null: the list. */
  const [draft, setDraft] = useState<ProfileNote | null>(() => (notes.length === 0 ? newNote() : null));
  const [sure, setSure] = useState<string | null>(null);
  if (!chord) return null;
  const keep = (next: ProfileNote[]) => markProfiles(snapshot, [chord], { notes: next.length > 0 ? next : undefined });
  const can = draft !== null && Boolean(draft.title.trim() && draft.text.trim());
  const save = () => {
    if (!draft || !can) return;
    const written = { ...draft, title: draft.title.trim(), text: draft.text.trim(), at: Date.now() };
    keep(notes.some((n) => n.id === draft.id) ? notes.map((n) => (n.id === draft.id ? written : n)) : [...notes, written]);
    setDraft(null);
  };
  const full = notes.length >= MAX_NOTE_COUNT;
  return (
    <Dialog
      title={`Anotaciones de ${chord.name}`}
      note="Solo para ti: ningún sitio las ve."
      onClose={onClose}
      onSubmit={() => (draft ? save() : onClose())}
      foot={
        draft ? (
          <>
            <button type="button" className={styles.button} onClick={() => (notes.length > 0 ? setDraft(null) : onClose())}>
              Cancelar
            </button>
            <button type="submit" className={styles.primary} disabled={!can}>
              Guardar
            </button>
          </>
        ) : (
          <button type="button" className={styles.primary} disabled={full} title={full ? `Como máximo ${MAX_NOTE_COUNT}` : undefined} onClick={() => setDraft(newNote())}>
            Añadir nota
          </button>
        )
      }
    >
      {draft ? (
        <>
          <Field label="Título">
            <input className={styles.input} data-first autoFocus value={draft.title} maxLength={MAX_NOTE_TITLE} aria-label="Título" onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
          </Field>
          <Field label="Contenido">
            <textarea
              className={styles.notes}
              rows={8}
              value={draft.text}
              maxLength={MAX_NOTES}
              placeholder="Escribe una nota"
              aria-label="Contenido"
              onChange={(e) => setDraft({ ...draft, text: e.target.value })}
              onKeyDown={(e) => {
                if (e.key !== 'Enter' || !(e.metaKey || e.ctrlKey)) return;
                e.preventDefault();
                save();
              }}
            />
          </Field>
        </>
      ) : notes.length === 0 ? (
        <p className={pages.lead}>Aún no hay notas.</p>
      ) : (
        notes.toReversed().map((n) => (
          <div key={n.id} className={styles.row}>
            <span className={styles.rowText}>
              <span className={styles.fieldLabel}>{n.title || 'Sin título'}</span>
              <span className={pages.note}>{n.text}</span>
              {n.at > 0 && <span className={styles.fieldNote}>{new Date(n.at).toLocaleString('es', { dateStyle: 'medium', timeStyle: 'short' })}</span>}
            </span>
            <button type="button" className={styles.button} onClick={() => setDraft(n)}>
              Editar
            </button>
            <button type="button" className={styles.danger} onBlur={() => setSure(null)} onClick={() => (sure === n.id ? keep(notes.filter((other) => other.id !== n.id)) : setSure(n.id))}>
              {sure === n.id ? 'Confirmar' : 'Eliminar'}
            </button>
          </div>
        ))
      )}
    </Dialog>
  );
}
const newNote = (): ProfileNote => ({ id: crypto.randomUUID(), title: '', text: '', at: 0 });

export function TrashDialog({ chosen, onClose }: Props) {
  const remove = () => {
    onClose();
    void api.antidetect.trash(
      chosen.map((c) => c.id),
      true,
    );
  };
  return (
    <Dialog
      title={chosen.length === 1 ? 'Eliminar perfil' : 'Eliminar perfiles'}
      onClose={onClose}
      onSubmit={remove}
      foot={<Buttons can={chosen.length > 0} danger label="Eliminar" onClose={onClose} />}
    >
      <p className={pages.lead}>
        ¿Eliminar {counted(chosen)}? Se cierran sus pestañas y {chosen.length === 1 ? 'queda' : 'quedan'} {TRASH_DAYS} días en la papelera, por si {chosen.length === 1 ? 'lo' : 'los'} quieres
        recuperar.
      </p>
    </Dialog>
  );
}

export function EraseDialog({ chosen, onClose }: Props) {
  const erase = async () => {
    onClose();
    for (const { id } of chosen) await api.antidetect.remove(id).catch(() => undefined);
  };
  return (
    <Dialog title="Eliminar para siempre" onClose={onClose} onSubmit={() => void erase()} foot={<Buttons can={chosen.length > 0} danger label="Eliminar para siempre" onClose={onClose} />}>
      <p className={pages.lead}>¿Eliminar para siempre {counted(chosen)}? Sus cookies, sesiones, pestañas e historial se borran de esta computadora.</p>
    </Dialog>
  );
}
