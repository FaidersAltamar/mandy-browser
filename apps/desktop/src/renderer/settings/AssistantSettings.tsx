/**
 * Settings → Assistant (ARCHITECTURE.md §11, DESIGN.md §8.6): on or off, which of
 * your own CLIs it uses, what it may read without asking, sites it never
 * reads, and how long chats are kept.
 */
import {
  DEFAULT_SETTINGS,
  ASSISTANT_PROVIDER_NAMES,
  ASSISTANT_READS_NOTHING,
  ASSISTANT_SCOPE_HINTS,
  ASSISTANT_SCOPE_NAMES,
  ASSISTANT_SCOPES,
  LOCAL_WARNING,
  modelSize,
  OLLAMA_DOWNLOAD,
  OLLAMA_MODELS,
  type AssistantKeep,
  type AssistantScope,
  type Platform,
} from '@chord/core';
import type { AssistantProviderInfo, SettingsSnapshot } from '@chord/ipc';
import { Check, X } from 'lucide-react';
import { Fragment, useEffect, useState } from 'react';
import { SavedPrompts } from './SavedPrompts';
import { AboutMe } from './AboutMe';
import { ApiKeys } from './ApiKeys';
import { api } from './api';
import { RadioGroup, ResetButton, Row, SectionHeader, Segmented, Switch } from './controls';
import { Dictation } from './Dictation';
import styles from './Settings.module.css';

/** What the assistant can read, least to most: Settings' "Nothing", then the scopes a chat can also choose. */
const READING: { key: 'nothing' | AssistantScope; name: string; hint: string }[] = [
  { key: 'nothing', ...ASSISTANT_READS_NOTHING },
  ...ASSISTANT_SCOPES.map((s) => ({ key: s, name: ASSISTANT_SCOPE_NAMES[s], hint: ASSISTANT_SCOPE_HINTS[s] })),
];

/** Ollama's row: running or not, and how many models it has on this computer. */
function ollamaDescription(models: AssistantProviderInfo['models']): string {
  if (!models) return 'No se está ejecutando. Inícialo para usar un modelo en esta computadora.';
  if (models.length === 0) return 'Se está ejecutando, pero aún no tiene modelos.';
  return `En ejecución · ${models.length} modelo${models.length === 1 ? '' : 's'} en esta computadora. Nada de lo que preguntes sale de ella.`;
}

/** `dictationFocus`: goes up each time it's opened at Dictation. */
export function AssistantSettings({ snapshot, platform, dictationFocus }: { snapshot: SettingsSnapshot; platform: Platform; dictationFocus: number }) {
  const assistant = snapshot.settings.assistant;
  const [providers, setProviders] = useState<AssistantProviderInfo[]>([]);
  const [site, setSite] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);
  useEffect(() => {
    const refresh = () => void api.settings.assistant({ do: 'detect' }).then(setProviders);
    refresh();
    // After signing in in a terminal, coming back shows the new state.
    window.addEventListener('focus', refresh);
    return () => window.removeEventListener('focus', refresh);
  }, []);
  useEffect(() => {
    if (!confirmClear) return;
    const timer = setTimeout(() => setConfirmClear(false), 4000);
    return () => clearTimeout(timer);
  }, [confirmClear]);
  const set = (patch: Partial<typeof assistant>) => void api.settings.set({ assistant: patch });
  // A model is one provider's own: another's starts at its default, or Ollama's first model.
  const use = (p: AssistantProviderInfo, on: boolean) => set({ provider: on ? p.provider : null, model: on ? (p.models?.[0]?.name ?? null) : null });
  const local = providers.find((p) => p.provider === 'ollama')?.models ?? [];
  const useLocal = (on: boolean) => set(on ? { localModels: true, provider: 'ollama', model: local[0]?.name ?? null } : { localModels: false });
  const addSite = () => {
    const value = site.trim().toLowerCase();
    if (!value) return;
    void api.settings.neverSite(value, true);
    setSite('');
  };

  return (
    <>
      <SectionHeader
        title="Asistente"
        description="Conversa sobre tus páginas y pestañas con tu propio Claude Code o Codex, con tu clave de OpenAI, Gemini u OpenRouter, o con un modelo en esta computadora. Mandy nunca ve tu inicio de sesión."
      />
      <div className={styles.group}>
        <Row
          label="Mostrar el asistente"
          description="Desactivado, quita el panel, su botón y su atajo. No se ejecuta nada."
          control={<Switch label="Mostrar el asistente" checked={assistant.enabled} onChange={(enabled) => set({ enabled })} />}
        />
      </div>

      <AboutMe about={assistant.about} />

      <SavedPrompts prompts={snapshot.settings.prompts} />

      <h2 className={styles.groupTitle}>En esta computadora</h2>
      <div className={styles.group}>
        {providers.map((p) =>
          p.provider === 'api' ? null : p.provider === 'ollama' ? (
            <Fragment key={p.provider}>
              <Row
                label={ASSISTANT_PROVIDER_NAMES.ollama}
                description={ollamaDescription(p.models)}
                control={
                  p.signedIn || assistant.localModels ? (
                    <Switch label="Usar Ollama" checked={assistant.localModels} onChange={useLocal} />
                  ) : (
                    <button type="button" className={styles.linkButton} onClick={() => void api.settings.assistant({ do: 'detect' }).then(setProviders)}>
                      Volver a comprobar
                    </button>
                  )
                }
              />
              {assistant.localModels && local.length > 0 && (
                <RadioGroup className={styles.choices} label="Modelo" describedBy="ollama-note">
                  {local.map((m) => (
                    <button
                      key={m.name}
                      type="button"
                      role="radio"
                      aria-checked={assistant.provider === 'ollama' && assistant.model === m.name}
                      className={styles.choice}
                      onClick={() => set({ provider: 'ollama', model: m.name })}
                    >
                      <span className={styles.choiceName}>{m.name}</span>
                      <span className={styles.rowDescription}>{modelSize(m.bytes)}</span>
                      <Check
                        className={styles.check}
                        data-off={assistant.provider !== 'ollama' || assistant.model !== m.name || undefined}
                        size={16}
                        strokeWidth={2.25}
                        aria-hidden
                      />
                    </button>
                  ))}
                </RadioGroup>
              )}
              {/* The way to what's missing, as in the panel's Setup. */}
              {local.length === 0 && (
                <p className={styles.choicesNote}>
                  <button type="button" className={styles.linkButton} onClick={() => void api.settings.openUrl(p.models ? OLLAMA_MODELS : OLLAMA_DOWNLOAD)}>
                    {p.models ? 'Buscar un modelo' : 'Cómo instalar Ollama'}
                  </button>
                </p>
              )}
              {/* Before it's on too: what can go wrong is for deciding by. */}
              <p id="ollama-note" className={styles.choicesNote}>
                {LOCAL_WARNING} No puede rellenar formularios ni hacer clic en páginas. Uno más grande que tu memoria gráfica funciona, pero lento.
              </p>
            </Fragment>
          ) : (
            <Row
              key={p.provider}
              label={p.wsl ? `${ASSISTANT_PROVIDER_NAMES[p.provider]} en WSL (${p.wsl})` : ASSISTANT_PROVIDER_NAMES[p.provider]}
              description={
                !p.installed
                  ? 'No instalado.'
                  : `Instalado ${p.version ?? ''}${p.signedIn ? ' · Sesión iniciada' : p.signedIn === false ? ' · Sin sesión iniciada' : ''}${p.billing === 'api-key' ? ' · Usa tu clave de API, con cargo a ella' : ''}${p.tooOld ? ' · Necesita una actualización' : ''}${p.path ? ` · ${p.path}` : ''}`
              }
              control={
                // Too old to say whether it's signed in (signedIn null): the description says it needs an update.
                p.installed && p.signedIn === false ? (
                  <button type="button" className={styles.linkButton} onClick={() => void api.settings.assistant({ do: 'signIn', provider: p.provider }).then(setProviders)}>
                    Iniciar sesión
                  </button>
                ) : p.installed && p.signedIn ? (
                  <Switch label={`Usar ${ASSISTANT_PROVIDER_NAMES[p.provider]}`} checked={assistant.provider === p.provider} onChange={(on) => use(p, on)} />
                ) : null
              }
            />
          ),
        )}
        <Row
          label="Codex puede crear imágenes"
          description="Cuando lo pides, Codex las crea con su propia herramienta de imágenes, dentro de los límites de tu plan. Se guardan con el chat y se eliminan con él, incluida la copia de Codex."
          changed={assistant.codexImages !== DEFAULT_SETTINGS.assistant.codexImages}
          onReset={() => set({ codexImages: DEFAULT_SETTINGS.assistant.codexImages })}
          control={<Switch label="Codex puede crear imágenes" checked={assistant.codexImages} onChange={(codexImages) => set({ codexImages })} />}
        />
      </div>

      <ApiKeys assistant={assistant} />

      <h2 className={styles.groupTitle}>
        Qué puede leer
        <ResetButton
          label="Restablecer Qué puede leer al valor predeterminado"
          visible={assistant.readsNothing !== DEFAULT_SETTINGS.assistant.readsNothing || assistant.scope !== DEFAULT_SETTINGS.assistant.scope}
          onReset={() => set({ readsNothing: DEFAULT_SETTINGS.assistant.readsNothing, scope: DEFAULT_SETTINGS.assistant.scope })}
        />
      </h2>
      <RadioGroup className={styles.group} label="Qué puede leer">
        {READING.map((r) => {
          const chosen = r.key === 'nothing' ? assistant.readsNothing : !assistant.readsNothing && assistant.scope === r.key;
          return (
            <button
              key={r.key}
              type="button"
              role="radio"
              aria-checked={chosen}
              className={styles.choice}
              onClick={() => set(r.key === 'nothing' ? { readsNothing: true } : { readsNothing: false, scope: r.key })}
            >
              <span className={styles.rowText}>
                <span className={styles.rowLabel}>{r.name}</span>
                <span className={styles.rowDescription}>{r.hint}</span>
              </span>
              {chosen && <Check className={styles.check} size={16} strokeWidth={2.25} aria-hidden />}
            </button>
          );
        })}
      </RadioGroup>
      <p className={styles.groupNote}>
        {snapshot.assistantActing
          ? 'Cada chat puede elegir por su cuenta desde el panel, excepto Nada, que solo se cambia aquí. Elijas lo que elijas, nunca lee ventanas privadas, campos de formularios ni los sitios de abajo. Hace clic y escribe solo según lo configurado en Actuar en páginas.'
          : 'Cada chat puede elegir por su cuenta desde el panel, excepto Nada, que solo se cambia aquí. Elijas lo que elijas, solo lee, y nunca ve ventanas privadas, campos de formularios ni los sitios de abajo.'}
      </p>
      <div className={`${styles.group} ${styles.groupAfter}`}>
        <Row
          label="Nunca leer"
          description="Sitios que no puede leer ni recibir adjuntos, permita lo que permita un chat. Las ventanas privadas, las páginas de Mandy y los campos de formularios nunca se leen. Una imagen de la página de otro sitio aún puede mostrar sus imágenes y videos."
          control={
            <span className={styles.slider}>
              <input
                className={styles.siteInput}
                value={site}
                placeholder="bank.example"
                aria-label="Agregar un sitio que nunca lea"
                maxLength={300}
                onChange={(e) => setSite(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && addSite()}
              />
            </span>
          }
        />
        {assistant.neverSites.map((s) => (
          <Row
            key={s}
            label={s}
            control={
              <button type="button" className={styles.reset} data-visible aria-label={`Permitir leer ${s} de nuevo`} onClick={() => void api.settings.neverSite(s, false)}>
                <X size={13} strokeWidth={2} />
              </button>
            }
          />
        ))}
      </div>

      {snapshot.assistantActing && (
        <>
          <h2 className={styles.groupTitle}>Actuar en páginas</h2>
          <div className={styles.group}>
            <Row
              label="Hacer clic y escribir en páginas"
              description={`Cuando lo pides, hace clic, escribe y presiona teclas en la pestaña que está en pantalla. Pregunta antes de actuar en un sitio y antes de que algo de lo que haga envíe datos, mande formularios, pague, envíe o elimine. Las páginas aún pueden enviar algunas cosas por su cuenta después de un clic, como jugadas en un juego en vivo.${assistant.readsNothing ? ' Desactivado mientras no lee nada: no puede actuar en una página que no puede leer.' : ''}`}
              changed={assistant.acting !== DEFAULT_SETTINGS.assistant.acting}
              onReset={() => set({ acting: DEFAULT_SETTINGS.assistant.acting })}
              // With Nothing, main doesn't let it act: shown off, and not to be changed until it reads (Neon's N3 on #151).
              control={
                <Switch
                  label="Hacer clic y escribir en páginas"
                  checked={assistant.acting && !assistant.readsNothing}
                  disabled={assistant.readsNothing}
                  onChange={(acting) => set({ acting })}
                />
              }
            />
          </div>
          <div className={`${styles.group} ${styles.groupAfter}`} role="group" aria-label="Sitios en los que puede hacer clic y escribir">
            <Row
              label="Sitios en los que puede hacer clic y escribir"
              description={assistant.actSites.length > 0 ? 'Pregunta antes de actuar en cualquier otro sitio.' : 'Pregunta antes de actuar en cualquier sitio.'}
              control={null}
            />
            {[...assistant.actSites].reverse().map((s) => (
              <Row
                key={s}
                label={s}
                control={
                  <button type="button" className={styles.linkButton} aria-label={`Quitar ${s}`} onClick={() => set({ actSites: assistant.actSites.filter((x) => x !== s) })}>
                    Quitar
                  </button>
                }
              />
            ))}
          </div>
        </>
      )}

      {snapshot.dictation && <Dictation settings={snapshot.settings} platform={platform} focus={dictationFocus} />}

      <h2 className={styles.groupTitle}>Chats</h2>
      <div className={styles.group}>
        <Row
          label="Conservar chats"
          description="Los chats más antiguos se eliminan, junto con la copia local del proveedor."
          changed={assistant.keep !== DEFAULT_SETTINGS.assistant.keep}
          onReset={() => set({ keep: DEFAULT_SETTINGS.assistant.keep })}
          control={
            <Segmented<AssistantKeep>
              label="Conservar chats"
              value={assistant.keep}
              options={[
                { value: 'forever', label: 'Siempre' },
                { value: '90d', label: '90 días' },
                { value: '30d', label: '30 días' },
              ]}
              onChange={(keep) => set({ keep })}
            />
          }
        />
        <Row
          label="Borrar todos los chats"
          description="Claude Code y Codex guardan su propia copia local de cada chat mientras existe; al eliminar un chat también se elimina la suya."
          control={
            <button
              type="button"
              className={styles.linkButton}
              onClick={() => (confirmClear ? (setConfirmClear(false), void api.settings.assistant({ do: 'clearAll' })) : setConfirmClear(true))}
            >
              {confirmClear ? '¿Borrarlos todos?' : 'Borrar todo'}
            </button>
          }
        />
      </div>
    </>
  );
}
