/**
 * First run (DESIGN.md §8.1): your first chord in under a minute. The cards
 * sit in the content frame, and every choice lands in the real sidebar as you
 * make it. That is the tour. The welcome asks which version you start with; the
 * antidetect one has its own steps (antidetect/FirstRun.tsx).
 */
import { CHORD_TEXTURES, SAFE_BROWSING_NOTICE, type Chord, type ChordThemeSpec } from '@chord/core';
import type { DefaultBrowserStatus, SystemInfo } from '@chord/ipc';
import { PRESETS, SWATCHES, cssOklch, presetStops, type PresetId, type SwatchId } from '@chord/tokens';
import { Check, Dices, ShieldCheck } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { ApartStep, AntidetectPreview, firstProfile, PlacesStep, ProfileStep, VersionChoice } from '../antidetect/FirstRun';
import { ModeLogo } from '../antidetect/ModeLogo';
import { useRoving } from '../shared/a11y';
import { ChordIcon } from '../shared/ChordIcon';
import { ChordMark } from '../shared/ChordMark';
import { TEXTURE_NAMES } from '../shared/Texture';
import { ImportDetails, ImportSources, NEVER_COPIED, useImport, type ImportFlow } from '../shared/ImportPanel';
import type { SpringFor } from '../shared/motion';
import { announce } from './announce';
import { Intro } from './Intro';
import { OnboardingPreview } from './OnboardingPreview';
import { api } from './api';
import { useKeys } from './keys';
import { Primary } from './Primary';
import styles from './Onboarding.module.css';
import { asUrl, suggestSites } from './popular-sites';

type Step = 'welcome' | 'name' | 'theme' | 'import' | 'pins' | 'profile' | 'apart' | 'default' | 'safety' | 'tips' | 'places';
/** `antidetect`: only when you start with that version, or only when you don't. */
const STEPS: { step: Step; optional: boolean; antidetect?: boolean }[] = [
  { step: 'welcome', optional: false },
  { step: 'name', optional: false, antidetect: false },
  { step: 'theme', optional: false, antidetect: false },
  // Bookmarks, history and open tabs from another browser on this computer, when there is one (DESIGN.md §8.7).
  { step: 'import', optional: true, antidetect: false },
  { step: 'pins', optional: true, antidetect: false },
  { step: 'profile', optional: false, antidetect: true },
  { step: 'apart', optional: false, antidetect: true },
  { step: 'default', optional: true },
  // Safe Browsing's notice, which Google's terms want seen before it's on. Not skippable with Esc: it's a choice.
  { step: 'safety', optional: false },
  { step: 'tips', optional: false, antidetect: false },
  { step: 'places', optional: false, antidetect: true },
];

/** Picking one fills the name and suggests an icon. */
const NAME_CHIPS = [
  { name: 'Personal', icon: 'i:sparkles' },
  { name: 'Trabajo', icon: 'i:briefcase' },
  { name: 'Escuela', icon: 'i:graduation' },
  { name: 'Proyecto aparte', icon: 'i:rocket' },
  { name: 'Casa', icon: 'i:home' },
] as const;

const PRESET_NAMES: Record<PresetId, string> = {
  mandy: 'Mandy',
  dusk: 'Anochecer',
  seaGlass: 'Vidrio marino',
  citrus: 'Cítrico',
  aurora: 'Aurora',
  ember: 'Brasa',
  fog: 'Niebla',
  lagoon: 'Laguna',
  meadow: 'Pradera',
  bloom: 'Floración',
  harbor: 'Puerto',
};

const SWATCH_NAMES: Record<SwatchId, string> = {
  mandy: 'Mandy',
  coral: 'Coral',
  tangerine: 'Mandarina',
  honey: 'Miel',
  moss: 'Musgo',
  mint: 'Menta',
  lagoon: 'Laguna',
  sky: 'Cielo',
  periwinkle: 'Pervinca',
  lilac: 'Lila',
  orchid: 'Orquídea',
  rose: 'Rosa',
  graphite: 'Grafito',
};

const RADIOS = {
  items: '[role="radio"]',
  current: '[aria-checked="true"]',
  activate: true,
} as const;
const PRESET_GRAIN = 0.2;

function NameStep({ chord, onNext }: { chord: Chord; onNext(): void }) {
  const [name, setName] = useState('');
  const rename = (value: string, icon?: string) => {
    setName(value);
    // The sidebar header types along; an empty field leaves the placeholder name in place.
    if (value.trim() || icon)
      void api.state.dispatch({
        t: 'chord.update',
        chordId: chord.id,
        name: value.trim() || chord.name,
        ...(icon ? { icon } : {}),
      });
  };
  const finish = () => {
    if (!name.trim()) rename('Personal', NAME_CHIPS[0].icon);
    onNext();
  };
  return (
    <>
      <h1 className={styles.title}>¿Para qué es este espacio?</h1>
      <p className={styles.body}>Cada espacio es un conjunto de pestañas con su propio color. Puedes crear más cuando quieras.</p>
      <input
        className={styles.field}
        value={name}
        placeholder="Personal"
        aria-label="Nombre del espacio"
        maxLength={64}
        autoFocus
        spellCheck={false}
        onChange={(e) => rename(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== 'Enter') return;
          // Handled: with motion reduced the next card is there at once, and the key's own default
          // would press its main button ("Looks good"), skipping the colors.
          e.preventDefault();
          finish();
        }}
      />
      <div className={styles.chips}>
        {NAME_CHIPS.map((chip) => (
          <button key={chip.name} type="button" className={styles.chip} aria-pressed={chord.name === chip.name} onClick={() => rename(chip.name, chip.icon)}>
            <ChordIcon icon={chip.icon} size={14} /> {chip.name}
          </button>
        ))}
      </div>
      <div className={styles.actions}>
        <Primary onClick={finish}>Siguiente</Primary>
      </div>
    </>
  );
}

function ThemeStep({ chord, onNext }: { chord: Chord; onNext(): void }) {
  const apply = (theme: Partial<ChordThemeSpec>) => void api.state.dispatch({ t: 'chord.theme', chordId: chord.id, theme });
  const choosePreset = (id: PresetId) =>
    apply({
      stops: presetStops(id),
      grain: PRESET_GRAIN,
      themeId: `preset:${id}`,
    });
  // Each group is one Tab stop; arrow keys pick within it (WAI-ARIA radio group).
  const presetsGroup = useRoving<HTMLDivElement>(RADIOS);
  const swatchesGroup = useRoving<HTMLDivElement>(RADIOS);
  const texturesGroup = useRoving<HTMLDivElement>(RADIOS);
  const surprise = () => {
    const presets = Object.keys(PRESETS) as PresetId[];
    const others = presets.filter((id) => chord.theme.themeId !== `preset:${id}`);
    choosePreset(others[Math.floor(Math.random() * others.length)]!);
  };
  return (
    <>
      <h1 className={styles.title}>Hazlo tuyo.</h1>
      <p className={styles.body}>Elige los colores de {chord.name}. Mira la barra lateral.</p>
      <div ref={presetsGroup.ref} className={styles.presets} role="radiogroup" aria-label="Tema" onKeyDown={presetsGroup.onKeyDown}>
        {(Object.keys(PRESETS) as PresetId[]).map((id) => (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={chord.theme.themeId === `preset:${id}`}
            aria-label={PRESET_NAMES[id]}
            title={PRESET_NAMES[id]}
            className={styles.preset}
            style={{
              backgroundImage: `linear-gradient(150deg, ${PRESETS[id].map((s) => cssOklch(SWATCHES[s])).join(', ')})`,
            }}
            onClick={() => choosePreset(id)}
          />
        ))}
      </div>
      <div ref={swatchesGroup.ref} className={styles.swatches} role="radiogroup" aria-label="Un solo color" onKeyDown={swatchesGroup.onKeyDown}>
        {(Object.keys(SWATCHES) as SwatchId[]).map((id) => (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={!chord.theme.themeId && chord.theme.stops.length === 1 && chord.theme.stops[0]!.h === SWATCHES[id].h && chord.theme.stops[0]!.c === SWATCHES[id].c}
            aria-label={SWATCH_NAMES[id]}
            title={SWATCH_NAMES[id]}
            className={styles.swatch}
            style={{ backgroundColor: cssOklch(SWATCHES[id]) }}
            onClick={() =>
              apply({
                stops: [{ ...SWATCHES[id] }],
                grain: PRESET_GRAIN,
                themeId: null,
              })
            }
          />
        ))}
      </div>
      <div ref={texturesGroup.ref} className={styles.chips} role="radiogroup" aria-label="Textura" onKeyDown={texturesGroup.onKeyDown}>
        {CHORD_TEXTURES.map((texture) => (
          <button key={texture} type="button" role="radio" aria-checked={(chord.theme.texture ?? 'smooth') === texture} className={styles.chip} onClick={() => apply({ texture })}>
            {TEXTURE_NAMES[texture]}
          </button>
        ))}
      </div>
      <div className={styles.actions}>
        <button type="button" className={styles.quiet} onClick={surprise}>
          <Dices size={16} strokeWidth={1.75} aria-hidden /> Sorpréndeme
        </button>
        <span className={styles.spacer} />
        <Primary onClick={onNext}>Me gusta</Primary>
      </div>
    </>
  );
}

/** "Bring your bookmarks?": pick a browser, map its folders to chords, import. Its history keeps coming in after Next. */
function ImportStep({ flow, chords, onNext }: { flow: ImportFlow; chords: Pick<Chord, 'id' | 'name' | 'icon'>[]; onNext(): void }) {
  return (
    <>
      <p className={styles.eyebrow}>
        <Check size={14} strokeWidth={2.5} aria-hidden /> Espacio creado
      </p>
      <h1 className={styles.title}>¿Traes tus marcadores?</h1>
      <p className={styles.body}>Desde otro navegador de esta computadora: marcadores, historial y pestañas abiertas. Cada carpeta puede convertirse en su propio espacio.</p>
      <div className={styles.scroll}>
        <ImportSources flow={flow} />
        <ImportDetails flow={flow} chords={chords} onOpenAccess={() => void api.imports.openAccess()} />
        <p className={styles.fine}>{NEVER_COPIED}</p>
      </div>
      <div className={styles.actions}>
        {!flow.progress && (
          <button type="button" className={styles.quiet} onClick={onNext}>
            Omitir por ahora <kbd className={styles.inlineKey}>Esc</kbd>
          </button>
        )}
        <span className={styles.spacer} />
        {flow.progress ? (
          <Primary onClick={onNext}>Siguiente</Primary>
        ) : (
          <Primary waiting={!flow.ready} onClick={() => void flow.start()}>
            Importar
          </Primary>
        )}
      </div>
    </>
  );
}

function PinsStep({ windowId, onNext, created }: { windowId: string; onNext(): void; created: boolean }) {
  const [text, setText] = useState('');
  const [pinned, setPinned] = useState<string[]>([]);
  const suggestions = suggestSites(text).filter((site) => !pinned.includes(site));
  const pin = (value: string) => {
    const url = asUrl(value);
    if (!url) return;
    void api.state.dispatch({
      t: 'tab.open',
      windowId,
      url,
      background: true,
      pinned: true,
    });
    const { host, pathname } = new URL(url);
    setPinned([...pinned, host + pathname.replace(/\/$/, '')]);
    setText('');
  };
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    if (text.trim()) pin(suggestions[0] ?? text);
    else onNext();
  };
  return (
    <>
      {created && (
        <p className={styles.eyebrow}>
          <Check size={14} strokeWidth={2.5} aria-hidden /> Espacio creado
        </p>
      )}
      <h1 className={styles.title}>¿Qué abres todos los días?</h1>
      <p className={styles.body}>Quedarán fijados arriba en este espacio.</p>
      <input
        className={styles.field}
        value={text}
        placeholder="mail.google.com, github.com…"
        aria-label="Un sitio que abres todos los días"
        autoFocus
        spellCheck={false}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={onKeyDown}
      />
      {suggestions.length > 0 && (
        <div className={styles.chips}>
          {suggestions.map((site) => (
            <button key={site} type="button" className={styles.chip} onClick={() => pin(site)}>
              {site}
            </button>
          ))}
        </div>
      )}
      {pinned.length > 0 && (
        <ul className={styles.pinned} aria-label="Fijados hasta ahora">
          {pinned.map((site) => (
            <li key={site}>
              <Check size={12} strokeWidth={2.5} aria-hidden /> {site}
            </li>
          ))}
        </ul>
      )}
      <div className={styles.actions}>
        <button type="button" className={styles.quiet} onClick={onNext}>
          Omitir por ahora <kbd className={styles.inlineKey}>Esc</kbd>
        </button>
        <span className={styles.spacer} />
        <Primary onClick={onNext}>Siguiente</Primary>
      </div>
    </>
  );
}

const DEFAULT_OUTCOME: Record<SystemInfo['platform'], string> = {
  darwin: 'Tu Mac te pedirá que lo confirmes.',
  win32: 'Windows abrirá Configuración. Elige Mandy en Explorador web.',
  linux: 'Mandy se convierte en tu navegador web al instante.',
};

function DefaultStep({ info, onNext }: { info: SystemInfo; onNext(): void }) {
  const make = async () => {
    await api.defaultBrowser.make();
    onNext();
  };
  return (
    <>
      <h1 className={styles.title}>¿Abrir los enlaces en Mandy?</h1>
      <p className={styles.body}>Los enlaces de Mail, Slack y tus otras apps se abrirán aquí. {DEFAULT_OUTCOME[info.platform]}</p>
      <div className={styles.actions}>
        <button type="button" className={styles.quiet} onClick={onNext}>
          Ahora no <kbd className={styles.inlineKey}>Esc</kbd>
        </button>
        <span className={styles.spacer} />
        <Primary onClick={() => void make()}>Hacer de Mandy mi navegador predeterminado</Primary>
      </div>
    </>
  );
}

/** Safe Browsing (ARCHITECTURE.md §14.5): on unless you say not now, with the notice in full first. */
function SafetyStep({ onNext }: { onNext(): void }) {
  const choose = (on: boolean) => {
    void api.safeBrowsing.choose(on);
    onNext();
  };
  return (
    <>
      <p className={styles.eyebrow}>
        <ShieldCheck size={14} strokeWidth={2.5} aria-hidden /> Navegación segura
      </p>
      <h1 className={styles.title}>¿Te avisamos antes de sitios riesgosos?</h1>
      <p className={styles.body}>{SAFE_BROWSING_NOTICE}</p>
      <div className={styles.actions}>
        <button type="button" className={styles.quiet} onClick={() => choose(false)}>
          Ahora no
        </button>
        <span className={styles.spacer} />
        <Primary onClick={() => choose(true)}>Activar avisos</Primary>
      </div>
    </>
  );
}

function TipsStep({ info, onDone }: { info: SystemInfo; onDone(): void }) {
  const { keycap } = useKeys(info);
  // "⌘1–9" while chords 1 and 9 still follow that pattern; otherwise chord 1's own key.
  const first = keycap('chord.goto1');
  const last = keycap('chord.goto9');
  const jump = first && last && first.slice(0, -1) === last.slice(0, -1) && first.endsWith('1') ? `${first}–9` : first;
  const tips = [
    {
      keys: keycap('tab.new'),
      glyph: '⌘',
      title: 'Busca o abre lo que sea',
      body: 'Pestañas, historial y acciones, desde un solo cuadro.',
    },
    {
      keys: jump,
      glyph: '⇄',
      title: 'Salta entre espacios',
      body: 'O desliza la barra lateral hacia los lados.',
    },
    {
      keys: '',
      glyph: '↑',
      title: 'Arrastra una pestaña hacia arriba para fijarla',
      body: 'Las pestañas fijadas se quedan donde están para siempre.',
    },
    {
      keys: '',
      glyph: <ModeLogo antidetect className={styles.glyphLogo} />,
      title: 'Pulsa el logo para ir a la versión antidetect',
      body: 'Está abajo a la izquierda. Allí manejas varias cuentas en perfiles separados.',
    },
  ];
  return (
    <>
      <h1 className={styles.title}>Cuatro cosas que debes saber</h1>
      <ul className={styles.tips}>
        {tips.map((tip) => (
          <li key={tip.title} className={styles.tip}>
            {tip.keys ? (
              <kbd className={styles.keycap}>{tip.keys}</kbd>
            ) : (
              <span className={styles.dragGlyph} aria-hidden>
                {tip.glyph}
              </span>
            )}
            <span className={styles.tipText}>
              <span className={styles.tipTitle}>{tip.title}</span>
              <span className={styles.tipBody}>{tip.body}</span>
            </span>
          </li>
        ))}
      </ul>
      <div className={styles.actions}>
        <span className={styles.spacer} />
        <Primary onClick={onDone}>Empezar a navegar</Primary>
      </div>
    </>
  );
}

export function Onboarding({
  chord,
  chords,
  windowId,
  info,
  spring,
}: {
  chord: Chord;
  chords: Pick<Chord, 'id' | 'name' | 'icon'>[];
  windowId: string;
  info: SystemInfo;
  spring: SpringFor;
}) {
  const [index, setIndex] = useState(0);
  const [antidetect, setAntidetect] = useState(false);
  const [profile, setProfile] = useState(firstProfile);
  const [intro, setIntro] = useState(true);
  const [defaultStatus, setDefaultStatus] = useState<DefaultBrowserStatus | null>(null);
  const [safeBrowsing, setSafeBrowsing] = useState(false);
  const card = useRef<HTMLDivElement>(null);
  useEffect(() => void api.defaultBrowser.status().then(setDefaultStatus), []);
  useEffect(() => void api.safeBrowsing.status().then((s) => setSafeBrowsing(s.available)), []);
  // Chord looks for other browsers from the start, and reads the first one once its step comes up.
  const [reachedImport, setReachedImport] = useState(false);
  const imports = useImport(api.imports, { autoPick: reachedImport });
  // Offered when browsers were found before the colors were picked, so the steps after it never shift.
  const [offerImport, setOfferImport] = useState<boolean | null>(null);
  useEffect(() => {
    if (offerImport === null && imports.sources) setOfferImport(imports.sources.length > 0);
  }, [offerImport, imports.sources]);

  // Development builds can't be the default browser, and a default one needn't ask: skip that step.
  // A build without Safe Browsing (no API key) doesn't offer it.
  const steps = STEPS.filter(
    (s) => (s.antidetect ?? antidetect) === antidetect && (s.step !== 'default' || defaultStatus === 'not-default') && (s.step !== 'safety' || safeBrowsing) && (s.step !== 'import' || offerImport === true),
  );
  const current = steps[Math.min(index, steps.length - 1)]!;
  const next = () => {
    if (current.step === 'theme') {
      if (offerImport === null) setOfferImport(false);
      else if (offerImport) setReachedImport(true);
    }
    setIndex((i) => Math.min(i + 1, steps.length - 1));
  };
  const finish = () => {
    void api.state.dispatch({
      t: 'settings.set',
      settings: { onboarded: true },
    });
    void api.overlay.open('new');
  };
  // The profile first: the window is on it by the time the tour goes.
  const making = useRef(false);
  const finishAntidetect = async () => {
    if (making.current) return;
    making.current = true;
    await api.antidetect.quick(false, undefined, { name: profile.name.trim(), color: profile.color, pet: profile.pet }).catch(() => undefined);
    void api.state.dispatch({ t: 'settings.set', settings: { onboarded: true } });
  };

  // Each step starts on its field, or its main button, and screen readers hear which step it is. The
  // card is keyed by step, so this runs as each new card arrives (after the old one has gone).
  const arrived = (el: HTMLDivElement | null) => {
    // Called again as anything in it changes: the keyboard stays where it is.
    if (!el || el === card.current) return;
    card.current = el;
    el.querySelector<HTMLElement>('input, button[data-primary]')?.focus();
    const heading = el.querySelector('h1')?.textContent;
    if (index > 0 && heading) announce(`${heading} Paso ${index + 1} de ${steps.length}.`);
  };
  // ↵ is always the main action (fields handle their own), and Esc skips an optional step.
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape' && current.optional) {
      event.preventDefault();
      next();
    } else if (event.key === 'Enter' && (event.target as HTMLElement).tagName !== 'INPUT') {
      event.preventDefault();
      card.current?.querySelector<HTMLButtonElement>('button[data-primary]')?.click();
    }
  };

  return (
    <div className={styles.stage} role="dialog" aria-modal="false" aria-label="Bienvenida a Mandy" aria-describedby="onboarding-step" onKeyDown={onKeyDown} data-page-state>
      {intro && <Intro onDone={() => setIntro(false)} />}
      <div className={styles.layout}>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={current.step}
            ref={arrived}
            className={styles.card}
            data-tall={current.step === 'import' || undefined}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={spring('overlay', 'commandBar')}
          >
            {current.step === 'welcome' && (
              <>
                <ChordMark key={String(antidetect)} antidetect={antidetect} className={styles.mark} cutClassName={styles.cut!} strike={spring('bouncy', 'commandBar')} />
                <h1 className={styles.hello}>Hola, soy Mandy.</h1>
                <p className={`${styles.body} ${styles.lead}`}>Dos navegadores en uno. ¿Con cuál empiezas?</p>
                <VersionChoice antidetect={antidetect} onChange={setAntidetect} />
                <div className={styles.actions} data-center>
                  <Primary onClick={next}>{antidetect ? 'Crea tu primer perfil' : 'Crea tu primer espacio'}</Primary>
                </div>
              </>
            )}
            {current.step === 'name' && <NameStep chord={chord} onNext={next} />}
            {current.step === 'theme' && <ThemeStep chord={chord} onNext={next} />}
            {current.step === 'import' && <ImportStep flow={imports} chords={chords} onNext={next} />}
            {current.step === 'pins' && <PinsStep windowId={windowId} onNext={next} created={offerImport !== true} />}
            {current.step === 'profile' && <ProfileStep profile={profile} onChange={setProfile} onNext={next} />}
            {current.step === 'apart' && <ApartStep onNext={next} />}
            {current.step === 'default' && <DefaultStep info={info} onNext={next} />}
            {current.step === 'safety' && <SafetyStep onNext={next} />}
            {current.step === 'tips' && <TipsStep info={info} onDone={finish} />}
            {current.step === 'places' && <PlacesStep onNext={() => void finishAntidetect()} />}
          </motion.div>
        </AnimatePresence>
        {antidetect ? <AntidetectPreview chord={chord} info={info} profile={profile} /> : <OnboardingPreview chord={chord} chords={chords} info={info} />}
      </div>
      <ol id="onboarding-step" className={styles.dots} aria-label={`Paso ${index + 1} de ${steps.length}`}>
        {steps.map((s, i) => (
          <li key={s.step} className={styles.dot} data-optional={s.optional || undefined} data-current={i === index || undefined} data-done={i < index || undefined} />
        ))}
      </ol>
    </div>
  );
}
