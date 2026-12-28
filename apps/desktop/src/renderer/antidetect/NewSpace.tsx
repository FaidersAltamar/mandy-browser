/** A new antidetect space, step by step: its name, its system, its proxy and its cookies. Nothing is made before the last. */
import { generateSeed, isAntidetect, startPage, SYSTEM_NAMES, type SystemId } from '@chord/core';
import type { CreateSpacesResult, SavedProxy, SettingsSnapshot } from '@chord/ipc';
import type { PresetId } from '@chord/tokens';
import { useState } from 'react';
import { api } from '../settings/api';
import { Segmented, SectionHeader } from '../settings/controls';
import settings from '../settings/Settings.module.css';
import styles from './antidetect.module.css';
import { ColorChoice, colorAt, CookieFields, cookieBytes, cookiesText, Field, NO_COOKIES, NO_PROXY, ProxyFields, ProxyTester, readDraft, SystemChoice } from './parts';
import { SavedProxyChoice, useProxies } from './Proxies';

const STEPS = ['Nombre', 'Sistema', 'Proxy', 'Cookies', 'Resumen'] as const;

export function NewSpace({ snapshot, host, onClose }: { snapshot: SettingsSnapshot; host: SystemId; onClose(): void }) {
  const { every } = snapshot.settings.identity;
  const [step, setStep] = useState(0);
  const [name, setName] = useState('');
  const [color, setColor] = useState<PresetId>(() => colorAt(snapshot.chords.filter(isAntidetect).length));
  const [typedStart, setStart] = useState('');
  const start = startPage(typedStart);
  const [system, setSystem] = useState<SystemId>(every.preset === 'random' ? host : (every.preset as SystemId));
  const [proxy, setProxy] = useState(NO_PROXY);
  const [cookies, setCookies] = useState(NO_COOKIES);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<CreateSpacesResult | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const { proxies } = useProxies();
  const [saved, setSaved] = useState<SavedProxy | null>(null);
  const typed = proxy.on && saved ? { proxy: saved.proxy, login: null, problem: null } : readDraft(proxy);
  const last = step === STEPS.length - 1;
  // A proxy that's wanted and can't be used stops here: the space would go out with this computer's address.
  const stuck = (step === 2 && typed.problem !== null) || (step === 0 && typedStart.trim() !== '' && !start);

  const create = async () => {
    setBusy(true);
    setFailed(null);
    const result = await api.antidetect
      .create([{ name, color, identity: { ...every, on: true, preset: system, seed: generateSeed(), ...(start ? { about: { start } } : {}) }, proxy: typed.proxy, login: typed.login, saved: proxy.on && saved ? saved.id : null, cookies: cookieBytes(cookies) }])
      .catch((): CreateSpacesResult => ({ ids: [], cookies: null, unread: 0, problem: 'No se pudo crear el perfil.' }));
    setBusy(false);
    if (result.problem) setFailed(result.problem);
    else if (cookieBytes(cookies)) setDone(result);
    else onClose();
  };

  if (done)
    return (
      <>
        <SectionHeader title="Perfil creado" description={cookiesText(done.cookies)} />
        <div className={styles.footer}>
          <button type="button" className={styles.primary} onClick={onClose}>
            Listo
          </button>
        </div>
      </>
    );

  return (
    <>
      <SectionHeader title="Añadir nuevo perfil" description="Tendrá sus propios inicios de sesión, su propio dispositivo y, si quieres, su propia conexión." />
      <ol className={styles.steps} aria-label="Pasos">
        {STEPS.map((label, i) => (
          <li key={label} aria-current={i === step ? 'step' : undefined} data-done={i < step || undefined}>
            {i + 1}. {label}
          </li>
        ))}
      </ol>
      <form
        className={settings.group}
        onSubmit={(e) => {
          e.preventDefault();
          if (stuck || busy) return;
          if (last) void create();
          else setStep(step + 1);
        }}
      >
        {step === 0 && (
          <>
            <Field label="Nombre">
              <input className={styles.input} value={name} maxLength={64} placeholder="Perfil antidetect" aria-label="Nombre del perfil" autoFocus onChange={(e) => setName(e.target.value)} />
            </Field>
            <Field label="Página de inicio" note="La que abre al iniciarse, y su icono en la lista. Puedes dejarla vacía." problem={typedStart.trim() && !start ? 'Escribe una dirección, como facebook.com.' : null}>
              <input className={styles.input} value={typedStart} maxLength={2000} placeholder="facebook.com" aria-label="Página de inicio" onChange={(e) => setStart(e.target.value)} />
            </Field>
            <Field label="Color">
              <ColorChoice value={color} onChange={setColor} />
            </Field>
          </>
        )}
        {step === 1 && (
          <Field label="Sistema que se muestra a los sitios">
            <SystemChoice value={system} host={host} onChange={setSystem} />
          </Field>
        )}
        {step === 2 && (
          <>
            <Field label="Conexión" note={proxy.on ? 'La zona horaria, el idioma y la ubicación se ajustan solos a la IP del proxy. Para saberlos, Mandy pregunta a ipinfo.io (o ipwho.is) a través del propio proxy.' : 'Los sitios verán tu IP real, y la zona horaria y el idioma de esta computadora.'}>
              <Segmented
                label="Conexión"
                value={proxy.on ? 'own' : 'none'}
                options={[
                  { value: 'none', label: 'Sin proxy propio' },
                  { value: 'own', label: 'Proxy propio' },
                ]}
                onChange={(v) => setProxy({ ...proxy, on: v === 'own' })}
              />
            </Field>
            {proxy.on && (
              <>
                <SavedProxyChoice snapshot={snapshot} proxies={proxies} value={saved?.id ?? ''} onChange={setSaved} />
                {!saved && (
                  <>
                    <ProxyFields draft={proxy} onChange={setProxy} />
                    <Field label="Prueba">
                      <ProxyTester draft={proxy} />
                    </Field>
                  </>
                )}
              </>
            )}
          </>
        )}
        {step === 3 && <CookieFields draft={cookies} onChange={setCookies} />}
        {last && (
          <dl className={styles.summary}>
            <dt>Nombre</dt>
            <dd>{name.trim() || 'Perfil antidetect'}</dd>
            <dt>Sistema</dt>
            <dd>{SYSTEM_NAMES[system]} · Chrome</dd>
            <dt>Proxy</dt>
            <dd>{typed.proxy?.mode === 'server' ? `${typed.proxy.server.host}:${typed.proxy.server.port}${typed.login || saved?.username ? ' · con usuario' : ''}` : 'Sin proxy propio'}</dd>
            <dt>Cookies</dt>
            <dd>{cookies.file ?? (cookieBytes(cookies) ? 'Pegadas' : 'Ninguna')}</dd>
          </dl>
        )}
        <div className={styles.footer}>
          {failed && (
            <span className={styles.problem} role="alert">
              {failed}
            </span>
          )}
          <button type="button" className={styles.button} onClick={() => (step === 0 ? onClose() : setStep(step - 1))}>
            {step === 0 ? 'Cancelar' : 'Atrás'}
          </button>
          <button type="submit" className={styles.primary} disabled={stuck || busy}>
            {last ? (busy ? 'Creando…' : 'Crear perfil') : step === 3 && !cookieBytes(cookies) ? 'Omitir' : 'Siguiente'}
          </button>
        </div>
      </form>
    </>
  );
}
