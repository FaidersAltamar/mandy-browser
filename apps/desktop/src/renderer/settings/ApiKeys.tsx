/**
 * Settings → Asistente → Con tu propia clave de API: OpenAI, Google Gemini, OpenRouter, and LM Studio on this computer.
 * A key is sealed in main as soon as it's saved and never comes back here: only whether there is one, and its end.
 */
import { API_SERVICES, apiModelLabel, type ApiService } from '@chord/core';
import type { ApiServiceInfo, SettingsSnapshot } from '@chord/ipc';
import { Check } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api } from './api';
import styles from './ApiKeys.module.css';
import settings from './Settings.module.css';
import { RadioGroup, Row, Switch } from './controls';

type Test = { service: ApiService; ok: boolean; message: string } | null;

/** The models the assistant's menu offers, as main lists them (api-keys.ts). */
function modelsOf(services: readonly ApiServiceInfo[]): string[] {
  return services.flatMap((s) => {
    if (!s.on || (s.service !== 'lmstudio' && !s.hasKey)) return [];
    const list = s.service === 'lmstudio' ? [...new Set([...(s.found ?? []), ...s.models])] : s.models;
    return list.map((m) => `${s.service}:${m}`);
  });
}

export function ApiKeys({ assistant }: { assistant: SettingsSnapshot['settings']['assistant'] }) {
  const [services, setServices] = useState<ApiServiceInfo[]>([]);
  const [keys, setKeys] = useState<Partial<Record<ApiService, string>>>({});
  const [customBase, setCustomBase] = useState('');
  const [test, setTest] = useState<Test>(null);
  const [busy, setBusy] = useState<ApiService | null>(null);

  useEffect(() => {
    void api.settings.apiServices({ do: 'list' }).then((r) => setServices(r.services));
  }, []);

  const apply = (r: { services: ApiServiceInfo[] }) => setServices(r.services);
  const save = async (service: ApiService) => {
    const key = keys[service]?.trim();
    if (!key) return;
    setBusy(service);
    apply(await api.settings.apiServices({ do: 'set', service, key }));
    setKeys({ ...keys, [service]: '' });
    const r = await api.settings.apiServices({ do: 'test', service });
    apply(r);
    setTest(r.test ? { service, ...r.test } : null);
    setBusy(null);
  };
  const check = async (service: ApiService) => {
    setBusy(service);
    const r = await api.settings.apiServices({ do: 'test', service });
    apply(r);
    setTest(r.test ? { service, ...r.test } : null);
    setBusy(null);
  };
  const models = modelsOf(services);
  const set = (patch: Partial<typeof assistant>) => void api.settings.set({ assistant: patch });

  return (
    <>
      <h2 className={settings.groupTitle}>Con tu propia clave de API</h2>
      <div className={settings.group}>
        <Row
          label="Usar tu clave de API en el asistente"
          description={
            models.length
              ? 'El asistente responde con el modelo que elijas, con cargo a tu cuenta del servicio. Puedes cambiar de modelo en el menú del panel.'
              : 'Guarda primero una clave (o activa LM Studio) para elegir un modelo.'
          }
          control={
            <Switch
              label="Usar tu clave de API en el asistente"
              checked={assistant.provider === 'api'}
              disabled={!models.length && assistant.provider !== 'api'}
              onChange={(on) =>
                set(on ? { provider: 'api', model: models.includes(assistant.model ?? '') ? assistant.model : (models[0] ?? null) } : { provider: null, model: null })
              }
            />
          }
        />
        {assistant.provider === 'api' && models.length > 0 && (
          <RadioGroup className={settings.choices} label="Modelo">
            {models.map((m) => (
              <button key={m} type="button" role="radio" aria-checked={assistant.model === m} className={settings.choice} onClick={() => set({ provider: 'api', model: m })}>
                <span className={settings.choiceName}>{apiModelLabel(m)}</span>
                <Check className={settings.check} data-off={assistant.model !== m || undefined} size={16} strokeWidth={2.25} aria-hidden />
              </button>
            ))}
          </RadioGroup>
        )}
        {API_SERVICES.map((spec) => {
          const info = services.find((s) => s.service === spec.id);
          const local = spec.id === 'lmstudio';
          const custom = Boolean(spec.custom);
          const ready = local ? Boolean(info?.on) : custom ? Boolean(info?.base) : Boolean(info?.hasKey);
          const shownTest = test?.service === spec.id ? test : null;
          return (
            <div key={spec.id} className={styles.service}>
              <div className={styles.head}>
                <span className={styles.name}>{spec.name}</span>
                <span className={styles.status} data-on={ready || undefined}>
                  {local
                    ? info?.on
                      ? info.found
                        ? `En ejecución · ${info.found.length} ${info.found.length === 1 ? 'modelo' : 'modelos'}`
                        : 'Activado · no responde'
                      : 'En esta computadora, sin clave'
                    : custom
                      ? info?.base
                        ? `Dirección guardada${info.hasKey ? ` · clave ····${info.keyEnd ?? ''}` : ''}`
                        : 'Sin dirección'
                      : info?.hasKey
                        ? `Clave guardada ····${info.keyEnd ?? ''}`
                        : 'Sin clave'}
                </span>
                {local && (
                  <Switch label="Usar LM Studio" checked={Boolean(info?.on)} onChange={(on) => void api.settings.apiServices({ do: 'set', service: 'lmstudio', on }).then(apply)} />
                )}
              </div>
              {spec.note && <p className={styles.note}>{spec.note}</p>}
              {custom && (
                <form
                  className={styles.keyRow}
                  onSubmit={(e) => {
                    e.preventDefault();
                    void api.settings.apiServices({ do: 'set', service: 'custom', base: customBase.trim() }).then(apply);
                  }}
                >
                  <input
                    className={styles.input}
                    type="url"
                    autoComplete="off"
                    spellCheck={false}
                    value={customBase}
                    placeholder={info?.base ?? 'https://… (dirección compatible con OpenAI)'}
                    aria-label="Dirección del servicio"
                    onChange={(e) => setCustomBase(e.target.value)}
                  />
                  <button type="submit" className={styles.button} disabled={!customBase.trim() || busy === spec.id}>
                    Guardar dirección
                  </button>
                </form>
              )}
              {!local && (
                <form
                  className={styles.keyRow}
                  onSubmit={(e) => {
                    e.preventDefault();
                    void save(spec.id);
                  }}
                >
                  <input
                    className={styles.input}
                    type="password"
                    autoComplete="off"
                    spellCheck={false}
                    value={keys[spec.id] ?? ''}
                    placeholder={custom ? (info?.hasKey ? 'Clave guardada (opcional)' : 'Clave, si la pide (opcional)') : info?.hasKey ? 'Pega otra clave para cambiarla' : 'Pega tu clave aquí'}
                    aria-label={`Clave de ${spec.name}`}
                    onChange={(e) => setKeys({ ...keys, [spec.id]: e.target.value })}
                  />
                  <button type="submit" className={styles.button} disabled={!keys[spec.id]?.trim() || busy === spec.id}>
                    Guardar
                  </button>
                  {(custom ? ready : info?.hasKey) && (
                    <>
                      <button type="button" className={settings.linkButton} disabled={busy === spec.id} onClick={() => void check(spec.id)}>
                        Probar
                      </button>
                      <button
                        type="button"
                        className={settings.linkButton}
                        onClick={() => {
                          void api.settings.apiServices({ do: 'set', service: spec.id, key: null, ...(custom ? { base: null } : {}) }).then(apply);
                          if (custom) setCustomBase('');
                          if (assistant.provider === 'api' && assistant.model?.startsWith(`${spec.id}:`)) set({ model: null });
                        }}
                      >
                        Quitar
                      </button>
                    </>
                  )}
                  {spec.keyUrl && !info?.hasKey && (
                    <button type="button" className={settings.linkButton} onClick={() => void api.settings.openUrl(spec.keyUrl!)}>
                      Obtener una clave
                    </button>
                  )}
                </form>
              )}
              {local && info?.on && (
                <div className={styles.keyRow}>
                  <button type="button" className={settings.linkButton} disabled={busy === spec.id} onClick={() => void check(spec.id)}>
                    Comprobar de nuevo
                  </button>
                </div>
              )}
              {shownTest && (
                <p className={styles.test} data-ok={shownTest.ok || undefined} role="status">
                  {shownTest.message}
                </p>
              )}
              {ready && <ModelList service={spec.id} models={info?.models ?? []} local={local} onSaved={apply} />}
            </div>
          );
        })}
      </div>
      <p className={settings.groupNote}>
        Las claves se guardan cifradas en esta computadora, con el llavero del sistema, y solo se envían al servicio al que pertenecen. Lo que el asistente lee se envía a ese
        servicio.
      </p>
    </>
  );
}

/** A service's models, one per line: what the panel's menu offers. Saved when you leave the box. */
function ModelList({ service, models, local, onSaved }: { service: ApiService; models: string[]; local: boolean; onSaved(r: { services: ApiServiceInfo[] }): void }) {
  const [text, setText] = useState(models.join('\n'));
  const [seen, setSeen] = useState(models.join('\n'));
  const joined = models.join('\n');
  if (joined !== seen) {
    setSeen(joined);
    setText(joined);
  }
  return (
    <label className={styles.models}>
      <span className={styles.modelsLabel}>{local ? 'Modelos además de los que LM Studio tiene cargados (uno por línea)' : 'Modelos que ofrece el menú (uno por línea)'}</span>
      <textarea
        className={styles.input}
        rows={3}
        spellCheck={false}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={() => {
          if (text !== joined) void api.settings.apiServices({ do: 'set', service, models: text.split(/[\n,]/) }).then(onSaved);
        }}
      />
    </label>
  );
}
