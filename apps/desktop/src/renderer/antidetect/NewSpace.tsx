/** Creación guiada: a new profile, one question at a time. Nothing is made before the last is answered. */
import { generateSeed, isAntidetect, marksUsed, MAX_GROUP, MAX_LABEL, PLATFORMS, tagName, tagOf, type SystemId } from '@chord/core';
import type { CreateSpacesResult, SavedProxy, SettingsSnapshot } from '@chord/ipc';
import type { PresetId } from '@chord/tokens';
import { useState } from 'react';
import { api } from '../settings/api';
import { RadioGroup, Segmented } from '../settings/controls';
import styles from './antidetect.module.css';
import pages from './pages.module.css';
import { ColorChoice, colorAt, CookieFields, cookieBytes, Field, NO_COOKIES, NO_PROXY, ProxyFields, ProxyTester, readDraft, SystemChoice } from './parts';
import { SavedProxyChoice, useProxies } from './Proxies';

const STEPS = [
  { title: '¿Cómo se llamará el perfil?', about: 'Un nombre, una etiqueta y un color para reconocerlo en la lista. Solo los ves tú.' },
  { title: '¿En qué plataforma lo usarás?', about: 'Sus sitios se ofrecen al abrir una pestaña nueva, y el primero es su página de inicio.' },
  { title: '¿A qué grupo pertenece?', about: 'Los perfiles del mismo grupo se muestran juntos. Es opcional.' },
  { title: '¿Qué sistema operativo mostrará?', about: 'Es el equipo que verán los sitios. Al elegir uno pasas a la siguiente etapa.' },
  { title: '¿Quieres importar cookies?', about: 'Con ellas el perfil empieza con las sesiones ya iniciadas. Es opcional.' },
  { title: '¿Por qué conexión saldrá?', about: 'Con un proxy, los sitios ven su IP, y la zona horaria, el idioma y la ubicación se ajustan solos a ella.' },
] as const;

export function NewSpace({ snapshot, host, onClose }: { snapshot: SettingsSnapshot; host: SystemId; onClose(): void }) {
  const { every } = snapshot.settings.identity;
  const used = marksUsed(snapshot.settings);
  const [step, setStep] = useState(0);
  const [name, setName] = useState('');
  const [tag, setTag] = useState('');
  const [color, setColor] = useState<PresetId>(() => colorAt(snapshot.chords.filter(isAntidetect).length));
  const [platform, setPlatform] = useState('');
  const [group, setGroup] = useState('');
  const [system, setSystem] = useState<SystemId>(every.preset === 'random' ? host : (every.preset as SystemId));
  const [cookies, setCookies] = useState(NO_COOKIES);
  const [proxy, setProxy] = useState(NO_PROXY);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const { proxies } = useProxies();
  const [saved, setSaved] = useState<SavedProxy | null>(null);
  const typed = proxy.on && saved ? { proxy: saved.proxy, login: null, problem: null } : readDraft(proxy);
  const last = step === STEPS.length - 1;
  // A proxy that's wanted and can't be used stops here: the profile would go out with this computer's address.
  const stuck = last && typed.problem !== null;

  const create = async () => {
    setBusy(true);
    setFailed(null);
    const mark = tagOf(tag);
    const about = { ...(mark ? { tag: mark } : {}), ...(platform ? { platform } : {}), ...(group.trim() ? { group: group.trim() } : {}) };
    const result = await api.antidetect
      .create([
        {
          name,
          color,
          identity: { ...every, on: true, preset: system, seed: generateSeed(), about },
          proxy: typed.proxy,
          login: typed.login,
          saved: proxy.on && saved ? saved.id : null,
          cookies: cookieBytes(cookies),
        },
      ])
      .catch((): CreateSpacesResult => ({ ids: [], cookies: null, unread: 0, problem: 'No se pudo crear el perfil.' }));
    setBusy(false);
    if (result.problem) setFailed(result.problem);
    else onClose();
  };
  const optional = (step === 2 && !group.trim()) || (step === 4 && !cookieBytes(cookies));

  return (
    <form
      className={pages.wizard}
      onSubmit={(e) => {
        e.preventDefault();
        if (stuck || busy) return;
        if (last) void create();
        else setStep(step + 1);
      }}
    >
      <div className={pages.steps} role="progressbar" aria-label="Etapas" aria-valuemin={1} aria-valuemax={STEPS.length} aria-valuenow={step + 1}>
        {STEPS.map((s, i) => (
          <span key={s.title} className={pages.step} data-done={i <= step || undefined} />
        ))}
      </div>
      <p className={pages.stage} role="status">
        Etapa {step + 1} de {STEPS.length}
      </p>
      <h1 className={pages.question}>{STEPS[step]!.title}</h1>
      <p className={pages.lead}>{STEPS[step]!.about}</p>
      <div className={pages.answer} key={step}>
        {step === 0 && (
          <>
            <Field label="Nombre">
              <input className={styles.input} value={name} maxLength={64} placeholder="Perfil antidetect" aria-label="Nombre del perfil" autoFocus onChange={(e) => setName(e.target.value)} />
            </Field>
            <Field label="Etiqueta">
              <input className={styles.input} value={tag} maxLength={MAX_LABEL} list="new-tags" placeholder="Sin etiqueta" aria-label="Etiqueta" onChange={(e) => setTag(e.target.value)} />
              <datalist id="new-tags">
                {used.tags.map((t) => (
                  <option key={t} value={tagName(t)} />
                ))}
              </datalist>
            </Field>
            <Field label="Color">
              <ColorChoice value={color} onChange={setColor} />
            </Field>
          </>
        )}
        {step === 1 && (
          <RadioGroup className={pages.tiles} label="Plataforma">
            {[{ id: '', name: 'General' }, ...PLATFORMS].map((p) => (
              <button key={p.id} type="button" role="radio" aria-checked={p.id === platform} className={pages.tile} onClick={() => setPlatform(p.id)}>
                {p.name}
              </button>
            ))}
          </RadioGroup>
        )}
        {step === 2 && (
          <Field label="Grupo">
            <input className={styles.input} value={group} maxLength={MAX_GROUP} list="new-groups" placeholder="Sin grupo" aria-label="Grupo" autoFocus onChange={(e) => setGroup(e.target.value)} />
            <datalist id="new-groups">
              {used.groups.map((g) => (
                <option key={g} value={g} />
              ))}
            </datalist>
          </Field>
        )}
        {step === 3 && (
          <div onClick={(e) => (e.target as HTMLElement).closest('[role="radio"]') && e.detail > 0 && setStep(4)}>
            <SystemChoice value={system} host={host} onChange={setSystem} />
          </div>
        )}
        {step === 4 && <CookieFields draft={cookies} onChange={setCookies} />}
        {last && (
          <>
            <Field
              label="Conexión"
              note={
                proxy.on
                  ? 'Para saber dónde está, Mandy pregunta a ipinfo.io (o ipwho.is) a través del propio proxy.'
                  : 'Los sitios verán tu IP real, y la zona horaria y el idioma de esta computadora.'
              }
            >
              <Segmented
                label="Conexión"
                value={proxy.on ? 'own' : 'none'}
                options={[
                  { value: 'none', label: 'Sin proxy' },
                  { value: 'own', label: 'Usar un proxy' },
                ]}
                onChange={(v) => setProxy({ ...proxy, on: v === 'own' })}
              />
            </Field>
            {proxy.on && <SavedProxyChoice snapshot={snapshot} proxies={proxies} value={saved?.id ?? ''} onChange={setSaved} />}
            {proxy.on && !saved && (
              <>
                <ProxyFields draft={proxy} onChange={setProxy} />
                <Field label="Prueba">
                  <ProxyTester draft={proxy} />
                </Field>
              </>
            )}
          </>
        )}
      </div>
      <div className={pages.wizardFoot}>
        <button type="button" className={styles.button} onClick={() => (step === 0 ? onClose() : setStep(step - 1))}>
          {step === 0 ? 'Cancelar' : 'Volver'}
        </button>
        {failed && (
          <span className={styles.problem} role="alert">
            {failed}
          </span>
        )}
        <button type="submit" className={styles.primary} disabled={stuck || busy}>
          {last ? (busy ? 'Creando…' : 'Crear perfil') : optional ? 'Omitir' : 'Próximo paso'}
        </button>
      </div>
    </form>
  );
}
