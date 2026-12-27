/**
 * Settings → Agents (S18 M1d; mocks/agents-s18-m1.html §4): the switch for
 * the whole feature (off by default), the lines that connect Claude Code and
 * Codex, agents you've stopped, and agents you've let in for good.
 */
import type { AgentsView, AntigravityAnswer, SettingsSnapshot } from '@chord/ipc';
import { useEffect, useState } from 'react';
import { api } from './api';
import local from './Agents.module.css';
import { Row, SectionHeader, Switch } from './controls';
import styles from './Settings.module.css';

/** "today", "yesterday", or the day ("Nov 18"). */
function lastUsed(at: number, now = Date.now()): string {
  const day = (t: number) => new Date(t).toDateString();
  if (day(at) === day(now)) return 'hoy';
  if (day(at) === day(now - 86_400_000)) return 'ayer';
  return new Date(at).toLocaleDateString('es', { month: 'short', day: 'numeric' });
}

const tabs = (n: number) => (n === 1 ? '1 pestaña' : `${n} pestañas`);

/** An allowed agent's second line: "Always allowed · Work's sign-ins · connected now · 2 tabs" / "… · last used yesterday". */
function allowedLine(a: AgentsView['allowed'][number]): string {
  const parts = ['Permitido siempre'];
  if (a.signIns) parts.push(a.signIns);
  if (a.connected) parts.push('conectado ahora', tabs(a.tabs));
  else parts.push(`último uso: ${lastUsed(a.lastUsedAt)}`);
  return parts.join(' · ');
}

/** The name's first letter on a neutral tile: the same for every agent, as Chord can't tell who they really are. */
function Tile({ name }: { name: string }) {
  return (
    <span className={local.tile} aria-hidden>
      {(name.trim()[0] ?? '?').toUpperCase()}
    </span>
  );
}

function SetupLine({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className={local.code}>
      <code className={local.codeText}>{text}</code>
      <button
        type="button"
        className={local.copy}
        aria-label={`Copiar ${label}`}
        onClick={() => {
          void api.settings.copyText(text);
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        }}
      >
        {copied ? 'Copiado' : 'Copiar'}
      </button>
    </div>
  );
}

/** What *Add to Antigravity* says when it can't (the owner's mock B, 2026-11-21). */
const ANTIGRAVITY_PROBLEMS: Record<Exclude<AntigravityAnswer, { ok: true }>['why'], string> = {
  invalid: 'La configuración MCP de Antigravity no es JSON válido, así que Mandy la dejó como estaba.',
  link: 'La configuración MCP de Antigravity es un enlace a otro archivo, así que Mandy la dejó como estaba.',
  unwritable: 'Mandy no pudo cambiar la configuración MCP de Antigravity.',
  changed: 'La entrada de Mandy en la configuración MCP de Antigravity cambió desde entonces, así que Mandy la dejó como estaba.',
  gone: 'No hay nada que deshacer.',
};

/**
 * Antigravity: no command of its own to paste, so Chord adds itself to its MCP config, with Undo. The result shows
 * under the row, as the mock draws it.
 */
function AntigravityRow() {
  const [said, setSaid] = useState<{ text: string; undo: string | null } | null>(null);
  // An Undo that couldn't read or write the file keeps its button, to try again.
  const run = (request: Parameters<typeof api.settings.antigravity>[0], done: string) =>
    void api.settings.antigravity(request).then((answer) =>
      setSaid(answer.ok ? { text: done, undo: answer.token } : { text: ANTIGRAVITY_PROBLEMS[answer.why], undo: request.do === 'undo' && answer.why !== 'changed' && answer.why !== 'gone' ? request.token : null }),
    );
  return (
    <>
      <div className={local.addRow}>
        <div className={styles.rowText}>
          <span className={styles.rowLabel}>Antigravity</span>
          <span className={styles.rowDescription}>Agrega Mandy a los servidores MCP de Antigravity</span>
        </div>
        <button type="button" className={local.add} onClick={() => run({ do: 'add' }, 'Se agregó Mandy a Antigravity. Actualiza o reinicia sus servidores MCP para verlo.')}>
          Agregar a Antigravity
        </button>
      </div>
      <div className={local.said} role="status">
        {said && (
          <>
            <span>{said.text}</span>
            {said.undo && (
              <button type="button" className={local.copy} onClick={() => run({ do: 'undo', token: said.undo! }, 'Los servidores MCP de Antigravity quedaron como estaban.')}>
                Deshacer
              </button>
            )}
          </>
        )}
      </div>
    </>
  );
}

export function AgentsSettings({ snapshot }: { snapshot: SettingsSnapshot }) {
  const [view, setView] = useState<AgentsView | null>(null);
  // The sites each agent may act on (M2c): only in a build where agents act on pages.
  const sitesShown = Boolean(view?.acting);
  const enabled = snapshot.settings.agentsEnabled;
  useEffect(() => {
    const refresh = () => void api.settings.agents({ do: 'view' }).then(setView);
    refresh();
    return api.settings.onAgentsChange(refresh);
  }, [snapshot]);

  return (
    <>
      <SectionHeader title="Agentes" description="Deja que los agentes de IA que ejecutas, como Claude Code, Codex y Antigravity, usen Mandy. Trabajan en sus propias pestañas y nunca ven tus contraseñas." />
      <div className={styles.group}>
        <Row
          label="Permitir que los agentes se conecten"
          description="Mandy te pregunta cada vez que uno nuevo lo intenta."
          control={<Switch label="Permitir que los agentes se conecten" checked={enabled} onChange={(agentsEnabled) => void api.settings.set({ agentsEnabled })} />}
        />
      </div>
      {/* A stated limit (the owner, 2026-11-23): extensions' content scripts run in agents' tabs too. */}
      <p className={styles.groupNote}>Tus extensiones siguen funcionando en las pestañas de los agentes, así que la extensión de un administrador de contraseñas podría rellenar una página en la que trabaja un agente.</p>

      {view && (
        <>
          <h2 className={styles.groupTitle}>Configuración</h2>
          <SetupLine text={view.setup.claude} label="la línea para Claude Code" />
          <SetupLine text={view.setup.codex} label="la línea para Codex" />
          <AntigravityRow />

          {view.stopped.length > 0 && (
            <>
              <h2 className={styles.groupTitle}>Detenidos</h2>
              <div className={styles.group}>
                {view.stopped.map((s) => (
                  <div key={s.id} className={local.agent}>
                    <Tile name={s.name} />
                    <div className={styles.rowText}>
                      <span className={styles.rowLabel}>{s.name}</span>
                      <span className={styles.rowDescription}>Detenido · {tabs(s.tabs)}</span>
                    </div>
                    <button type="button" className={styles.linkButton} onClick={() => void api.settings.agents({ do: 'continue', id: s.id }).then(setView)}>
                      Dejar que {s.name} continúe
                    </button>
                  </div>
                ))}
              </div>
            </>
          )}

          <h2 className={styles.groupTitle}>Permitidos</h2>
          <p className={local.honest}>Mandy se guía por el nombre que da el agente. Quita los que no reconozcas.</p>
          {view.allowed.length === 0 ? (
            <p className={styles.groupNote}>Aún no hay agentes. Copia una de las líneas de arriba en tu terminal para conectar uno.</p>
          ) : (
            <div className={styles.group}>
              {view.allowed.map((a) => (
                <div key={`${a.name}\u0000${a.parent}`}>
                  <div className={local.agent}>
                    <Tile name={a.name} />
                    <div className={styles.rowText}>
                      <span className={styles.rowLabel}>{a.name}</span>
                      <span className={styles.rowDescription}>{allowedLine(a)}</span>
                    </div>
                    <button type="button" className={styles.linkButton} aria-label={`Quitar ${a.name}`} onClick={() => void api.settings.agents({ do: 'remove', name: a.name, parent: a.parent }).then(setView)}>
                      Quitar
                    </button>
                  </div>
                  {/* The sites it may act on without asking (M2c, the site card's Always on this site), each with Remove. */}
                  {sitesShown && (
                    <div className={local.sites} role="group" aria-label={`Sitios en los que ${a.name} puede hacer clic y escribir`}>
                      {a.sites.length > 0 && <p className={local.sitesCaption}>Puede hacer clic y escribir en</p>}
                      {a.sites.map((site) => (
                        <div key={site} className={local.site}>
                          <span className={local.siteName}>{site}</span>
                          <button type="button" className={styles.linkButton} aria-label={`Quitar ${site} para ${a.name}`} onClick={() => void api.settings.agents({ do: 'removeSite', name: a.name, parent: a.parent, site }).then(setView)}>
                            Quitar
                          </button>
                        </div>
                      ))}
                      <p className={local.sitesCaption}>{a.sites.length > 0 ? 'Pregunta antes de actuar en cualquier otro sitio.' : 'Pregunta antes de actuar en cualquier sitio.'}</p>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </>
  );
}
