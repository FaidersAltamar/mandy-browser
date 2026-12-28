/**
 * Mandy's extension store (chord://home#extensiones): the Chrome Web Store's extensions, found and installed from here.
 * Main reads the store (extension-store.ts); installing downloads from the store, checks the package and asks you first,
 * in this window. Addresses: #extensiones, #extensiones/categoria/<cat>, #extensiones/buscar/<text>,
 * #extensiones/instaladas, #extensiones/<id>.
 */
import type { StoreDetail, StoreInstalled, StoreItem } from '@chord/ipc';
import { ArrowLeft, Check, ExternalLink, Loader2, Puzzle, Search, Settings2, ShieldCheck, Star, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { api } from './api';
import styles from './Store.module.css';

const CATEGORIES: { id: string | null; label: string }[] = [
  { id: null, label: 'Destacadas' },
  { id: 'productivity/tools', label: 'Herramientas' },
  { id: 'productivity/workflow', label: 'Trabajo y planificación' },
  { id: 'make_chrome_yours/privacy', label: 'Privacidad y seguridad' },
  { id: 'productivity/communication', label: 'Comunicación' },
  { id: 'productivity/developer', label: 'Desarrolladores' },
  { id: 'productivity/education', label: 'Educación' },
  { id: 'make_chrome_yours/functionality', label: 'Funciones' },
  { id: 'make_chrome_yours/accessibility', label: 'Accesibilidad' },
  { id: 'lifestyle/shopping', label: 'Compras' },
  { id: 'lifestyle/entertainment', label: 'Entretenimiento' },
  { id: 'lifestyle/social', label: 'Redes sociales' },
  { id: 'lifestyle/news', label: 'Noticias' },
  { id: 'lifestyle/art', label: 'Arte y diseño' },
  { id: 'lifestyle/travel', label: 'Viajes' },
  { id: 'lifestyle/well_being', label: 'Bienestar' },
  { id: 'lifestyle/games', label: 'Juegos' },
  { id: 'lifestyle/fun', label: 'Diversión' },
  { id: 'lifestyle/household', label: 'Hogar' },
];
const categoryLabel = (id: string | null) => CATEGORIES.find((c) => c.id === id)?.label ?? null;

type View = { kind: 'discover'; category: string | null } | { kind: 'search'; query: string } | { kind: 'installed' } | { kind: 'detail'; id: string };

const ID = /^[a-p]{32}$/;

export function viewOf(hash: string): View {
  const path = decodeURIComponent(hash.replace(/^#/, '')).split('/').slice(1);
  if (path[0] === 'instaladas') return { kind: 'installed' };
  if (path[0] === 'buscar' && path[1]) return { kind: 'search', query: path.slice(1).join('/') };
  if (path[0] === 'categoria' && path[1] && path[2]) return { kind: 'discover', category: `${path[1]}/${path[2]}` };
  if (path[0] && ID.test(path[0])) return { kind: 'detail', id: path[0] };
  return { kind: 'discover', category: null };
}

function hashOf(view: View): string {
  switch (view.kind) {
    case 'installed':
      return 'extensiones/instaladas';
    case 'search':
      return `extensiones/buscar/${encodeURIComponent(view.query)}`;
    case 'detail':
      return `extensiones/${view.id}`;
    default:
      return view.category ? `extensiones/categoria/${view.category}` : 'extensiones';
  }
}

const compact = new Intl.NumberFormat('es', { notation: 'compact', maximumFractionDigits: 1 });
const usersText = (n: number) => (n > 0 ? `${compact.format(n)} usuarios` : 'Nueva');
const ratingText = (r: number) => r.toLocaleString('es', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** Install, and what it's doing: installed, installing, or an error from the last try. */
function useInstall(onDone: () => void) {
  const [busy, setBusy] = useState<Set<string>>(new Set());
  const [errors, setErrors] = useState<Record<string, string>>({});
  const install = (id: string) => {
    setBusy((b) => new Set(b).add(id));
    setErrors(({ [id]: _gone, ...rest }) => rest);
    void api.store
      .install(id)
      .then((result) => {
        if (!result.ok && !result.canceled) setErrors((e) => ({ ...e, [id]: result.error || 'No se pudo instalar.' }));
      })
      .catch(() => setErrors((e) => ({ ...e, [id]: 'No se pudo instalar.' })))
      .finally(() => {
        setBusy((b) => {
          const next = new Set(b);
          next.delete(id);
          return next;
        });
        onDone();
      });
  };
  return { busy, errors, install };
}

function InstallButton({ item, busy, onInstall, large }: { item: { id: string; installed: boolean }; busy: boolean; onInstall(id: string): void; large?: boolean }) {
  if (item.installed)
    return (
      <span className={styles.installed} data-large={large || undefined}>
        <Check size={14} strokeWidth={2.25} aria-hidden />
        Instalada
      </span>
    );
  return (
    <button
      type="button"
      className={styles.install}
      data-large={large || undefined}
      disabled={busy}
      onClick={(e) => {
        e.stopPropagation();
        onInstall(item.id);
      }}
    >
      {busy ? <Loader2 className={styles.spin} size={14} strokeWidth={2.25} aria-hidden /> : null}
      {busy ? 'Instalando…' : large ? 'Instalar en Mandy' : 'Instalar'}
    </button>
  );
}

function Icon({ src, size }: { src: string | null; size: number }) {
  const [failed, setFailed] = useState(false);
  return src && !failed ? (
    <img className={styles.icon} src={src} alt="" width={size} height={size} draggable={false} onError={() => setFailed(true)} />
  ) : (
    <span className={styles.iconFallback} style={{ inlineSize: size, blockSize: size }} aria-hidden>
      <Puzzle size={size / 2} strokeWidth={1.75} />
    </span>
  );
}

function Card({ item, busy, error, onOpen, onInstall }: { item: StoreItem; busy: boolean; error?: string; onOpen(): void; onInstall(id: string): void }) {
  return (
    <li className={styles.card}>
      <button type="button" className={styles.cardMain} onClick={onOpen}>
        <Icon src={item.icon} size={48} />
        <span className={styles.cardText}>
          <span className={styles.cardName}>{item.name}</span>
          <span className={styles.meta}>
            {item.rating !== null && (
              <span className={styles.stars}>
                <Star size={12} strokeWidth={0} fill="currentColor" aria-hidden />
                {ratingText(item.rating)}
              </span>
            )}
            <span>{usersText(item.users)}</span>
          </span>
          <span className={styles.summary}>{item.summary}</span>
        </span>
      </button>
      <div className={styles.cardFoot}>
        <span className={styles.category}>{categoryLabel(item.category) ?? ''}</span>
        <InstallButton item={item} busy={busy} onInstall={onInstall} />
      </div>
      {error && <p className={styles.error}>{error}</p>}
    </li>
  );
}

export function StoreView() {
  const [view, setView] = useState<View>(() => viewOf(location.hash));
  const [text, setText] = useState(() => (view.kind === 'search' ? view.query : ''));
  /** Each list by what it's of (`q:…`, `c:…`), and each extension's page by its ID: kept, so going back shows them at once. */
  const [lists, setLists] = useState<Record<string, StoreItem[] | 'failed'>>({});
  const [details, setDetails] = useState<Record<string, StoreDetail | null>>({});
  const [installed, setInstalled] = useState<StoreInstalled[]>([]);
  const [version, setVersion] = useState(0);
  const refresh = () => setVersion((v) => v + 1);
  const { busy, errors, install } = useInstall(refresh);

  useEffect(() => {
    const follow = () => setView(viewOf(location.hash));
    window.addEventListener('hashchange', follow);
    return () => window.removeEventListener('hashchange', follow);
  }, []);
  useEffect(() => api.store.onChange(refresh), []);
  useEffect(() => {
    void api.store.installed().then(setInstalled);
  }, [version]);

  const go = (next: View) => {
    location.hash = hashOf(next);
    setView(next);
    document.querySelector('[data-store-top]')?.scrollIntoView({ block: 'start' });
  };

  const listKey = view.kind === 'search' ? `q:${view.query}` : view.kind === 'discover' ? `c:${view.category ?? ''}` : null;
  useEffect(() => {
    if (listKey === null) return;
    let gone = false;
    const query = view.kind === 'search' ? view.query : '';
    const category = view.kind === 'discover' ? view.category : null;
    api.store
      .list(query, category)
      .then((list) => !gone && setLists((l) => ({ ...l, [listKey]: list })))
      .catch(() => !gone && setLists((l) => ({ ...l, [listKey]: 'failed' })));
    return () => {
      gone = true;
    };
  }, [listKey, version]); // eslint-disable-line react-hooks/exhaustive-deps
  const listed = listKey === null ? undefined : lists[listKey];
  const items = listed === undefined || listed === 'failed' ? null : listed;
  const failed = listed === 'failed';

  const detailId = view.kind === 'detail' ? view.id : null;
  useEffect(() => {
    if (!detailId) return;
    let gone = false;
    api.store
      .detail(detailId)
      .then((d) => !gone && setDetails((all) => ({ ...all, [detailId]: d })))
      .catch(() => !gone && setDetails((all) => ({ ...all, [detailId]: null })));
    return () => {
      gone = true;
    };
  }, [detailId, version]);
  const detail = detailId ? details[detailId] : undefined;

  const installedIds = useMemo(() => new Set(installed.map((e) => e.id)), [installed]);
  const mark = <T extends { id: string; installed: boolean }>(item: T): T => ({ ...item, installed: item.installed || installedIds.has(item.id) });

  return (
    <main className={styles.store}>
      <span data-store-top />
      <header className={styles.head}>
        <div className={styles.titleRow}>
          <span className={styles.badge} aria-hidden>
            <Puzzle size={20} strokeWidth={1.75} />
          </span>
          <div>
            <h1 className={styles.title}>Tienda de extensiones</h1>
            <p className={styles.subtitle}>Las extensiones de Chrome Web Store, instaladas directamente en Mandy. Cada una se verifica y te muestra lo que pide antes de entrar.</p>
          </div>
        </div>
        <form
          className={styles.searchBox}
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            const query = text.trim();
            go(query ? { kind: 'search', query } : { kind: 'discover', category: null });
          }}
        >
          <Search size={18} strokeWidth={1.75} aria-hidden />
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Busca extensiones: bloqueador, traductor, contraseñas…" aria-label="Buscar extensiones" spellCheck={false} />
          <button type="submit" className={styles.searchGo} disabled={!text.trim()}>
            Buscar
          </button>
        </form>
        <nav className={styles.tabs} aria-label="Tienda">
          <button type="button" className={styles.tab} aria-current={view.kind === 'discover' || view.kind === 'search' ? 'page' : undefined} onClick={() => go({ kind: 'discover', category: null })}>
            Descubrir
          </button>
          <button type="button" className={styles.tab} aria-current={view.kind === 'installed' ? 'page' : undefined} onClick={() => go({ kind: 'installed' })}>
            Instaladas{installed.length ? ` · ${installed.length}` : ''}
          </button>
        </nav>
      </header>

      {view.kind === 'discover' && (
        <div className={styles.chips} role="radiogroup" aria-label="Categorías">
          {CATEGORIES.map((c) => (
            <button key={c.id ?? 'featured'} type="button" role="radio" aria-checked={view.category === c.id} className={styles.chip} onClick={() => go({ kind: 'discover', category: c.id })}>
              {c.label}
            </button>
          ))}
        </div>
      )}

      {(view.kind === 'discover' || view.kind === 'search') && (
        <section aria-live="polite">
          <h2 className={styles.sectionTitle}>{view.kind === 'search' ? `Resultados para «${view.query}»` : (categoryLabel(view.category) ?? 'Extensiones')}</h2>
          {failed ? (
            <p className={styles.empty}>No se pudo leer Chrome Web Store. Revisa tu conexión e inténtalo de nuevo.</p>
          ) : items === null ? (
            <ul className={styles.grid} aria-busy>
              {Array.from({ length: 9 }, (_, i) => (
                <li key={i} className={styles.skeleton} />
              ))}
            </ul>
          ) : items.length === 0 ? (
            <p className={styles.empty}>No se encontró ninguna extensión.</p>
          ) : (
            <ul className={styles.grid}>
              {items.map((item) => (
                <Card key={item.id} item={mark(item)} busy={busy.has(item.id)} error={errors[item.id]} onOpen={() => go({ kind: 'detail', id: item.id })} onInstall={install} />
              ))}
            </ul>
          )}
        </section>
      )}

      {view.kind === 'installed' && <Installed list={installed} onOpen={(id) => go({ kind: 'detail', id })} onDiscover={() => go({ kind: 'discover', category: null })} />}

      {view.kind === 'detail' && (
        <Detail
          detail={detail === undefined ? undefined : detail && mark(detail)}
          installedInfo={installed.find((e) => e.id === view.id) ?? null}
          busy={busy.has(view.id)}
          error={errors[view.id]}
          onInstall={install}
          onBack={() => history.back()}
          onOpen={(id) => go({ kind: 'detail', id })}
          id={view.id}
        />
      )}
    </main>
  );
}

function Installed({ list, onOpen, onDiscover }: { list: StoreInstalled[]; onOpen(id: string): void; onDiscover(): void }) {
  if (list.length === 0)
    return (
      <div className={styles.emptyBox}>
        <Puzzle size={28} strokeWidth={1.5} aria-hidden />
        <p>Aún no tienes extensiones en este espacio.</p>
        <button type="button" className={styles.install} onClick={onDiscover}>
          Descubrir extensiones
        </button>
      </div>
    );
  return (
    <ul className={styles.rows}>
      {list.map((e) => (
        <li key={e.id} className={styles.row}>
          <button type="button" className={styles.rowMain} onClick={() => e.source === 'store' && onOpen(e.id)} disabled={e.source !== 'store'}>
            <Icon src={e.icon} size={40} />
            <span className={styles.cardText}>
              <span className={styles.cardName}>{e.name}</span>
              <span className={styles.summary}>{e.description || `Versión ${e.version}`}</span>
            </span>
          </button>
          <span className={styles.rowVersion}>{e.source === 'store' ? `v${e.version}` : 'Sin empaquetar'}</span>
          {e.hasOptions && (
            <button type="button" className={styles.quiet} onClick={() => void api.store.options(e.id)}>
              <Settings2 size={14} strokeWidth={1.75} aria-hidden />
              Opciones
            </button>
          )}
          <button type="button" className={styles.danger} onClick={() => void api.store.remove(e.id)}>
            <Trash2 size={14} strokeWidth={1.75} aria-hidden />
            Quitar
          </button>
        </li>
      ))}
    </ul>
  );
}

function Detail({
  detail,
  installedInfo,
  busy,
  error,
  onInstall,
  onBack,
  onOpen,
  id,
}: {
  detail: StoreDetail | null | undefined;
  installedInfo: StoreInstalled | null;
  busy: boolean;
  error?: string;
  onInstall(id: string): void;
  onBack(): void;
  onOpen(id: string): void;
  id: string;
}) {
  const back = (
    <button type="button" className={styles.back} onClick={onBack}>
      <ArrowLeft size={15} strokeWidth={2} aria-hidden />
      Volver
    </button>
  );
  if (detail === undefined)
    return (
      <section className={styles.detail}>
        {back}
        <div className={styles.detailSkeleton} aria-busy />
      </section>
    );
  if (detail === null)
    return (
      <section className={styles.detail}>
        {back}
        <p className={styles.empty}>No se pudo cargar esta extensión.</p>
        <button type="button" className={styles.quiet} onClick={() => void api.store.openOriginal(id)}>
          <ExternalLink size={14} strokeWidth={1.75} aria-hidden />
          Ver en Chrome Web Store
        </button>
      </section>
    );
  const facts: [string, string][] = [
    ['Versión', detail.version ?? '—'],
    ['Actualizada', detail.updated ? new Date(detail.updated).toLocaleDateString('es', { day: 'numeric', month: 'long', year: 'numeric' }) : '—'],
    ['Tamaño', detail.size ?? '—'],
    ['Idiomas', detail.languages.length ? (detail.languages.length > 3 ? `${detail.languages.slice(0, 3).join(', ')} y ${detail.languages.length - 3} más` : detail.languages.join(', ')) : '—'],
  ];
  return (
    <section className={styles.detail}>
      {back}
      <div className={styles.detailHead}>
        <Icon src={detail.icon} size={80} />
        <div className={styles.detailTitle}>
          <h2 className={styles.detailName}>{detail.name}</h2>
          {detail.developer && <span className={styles.developer}>{detail.developer}</span>}
          <span className={styles.meta}>
            {detail.rating !== null && (
              <span className={styles.stars}>
                <Star size={13} strokeWidth={0} fill="currentColor" aria-hidden />
                {ratingText(detail.rating)} · {compact.format(detail.ratings)} valoraciones
              </span>
            )}
            <span>{usersText(detail.users)}</span>
            {categoryLabel(detail.category) && <span>{categoryLabel(detail.category)}</span>}
          </span>
        </div>
        <div className={styles.detailActions}>
          <InstallButton item={detail} busy={busy} onInstall={onInstall} large />
          {installedInfo?.hasOptions && (
            <button type="button" className={styles.quiet} onClick={() => void api.store.options(id)}>
              <Settings2 size={14} strokeWidth={1.75} aria-hidden />
              Opciones
            </button>
          )}
          {installedInfo && (
            <button type="button" className={styles.danger} onClick={() => void api.store.remove(id)}>
              <Trash2 size={14} strokeWidth={1.75} aria-hidden />
              Quitar
            </button>
          )}
        </div>
      </div>
      {error && <p className={styles.error}>{error}</p>}

      {detail.screenshots.length > 0 && (
        <div className={styles.shots} tabIndex={0} aria-label="Capturas">
          {detail.screenshots.map((src) => (
            <img key={src} className={styles.shot} src={src} alt="" loading="lazy" draggable={false} />
          ))}
        </div>
      )}

      <div className={styles.columns}>
        <div className={styles.description}>
          <h3 className={styles.subhead}>Descripción</h3>
          <p>{detail.description || detail.summary}</p>
        </div>
        <aside className={styles.side}>
          <div className={styles.panel}>
            <h3 className={styles.subhead}>
              <ShieldCheck size={15} strokeWidth={1.75} aria-hidden />
              Lo que podrá hacer
            </h3>
            {detail.permissions.length ? (
              <ul className={styles.permissions}>
                {detail.permissions.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            ) : (
              <p className={styles.note}>No pide permisos especiales.</p>
            )}
            <p className={styles.note}>Al instalarla, Mandy te muestra exactamente lo que pide y tú decides.</p>
          </div>
          <dl className={styles.panel}>
            {facts.map(([label, value]) => (
              <div key={label} className={styles.fact}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          <div className={styles.links}>
            {detail.website && (
              <button type="button" className={styles.quiet} onClick={() => void api.home.go(detail.website!)}>
                <ExternalLink size={14} strokeWidth={1.75} aria-hidden />
                Sitio web
              </button>
            )}
            <button type="button" className={styles.quiet} onClick={() => void api.store.openOriginal(id)}>
              <ExternalLink size={14} strokeWidth={1.75} aria-hidden />
              Ver en Chrome Web Store
            </button>
          </div>
        </aside>
      </div>

      {detail.related.length > 0 && (
        <>
          <h3 className={styles.sectionTitle}>También te puede gustar</h3>
          <ul className={styles.grid}>
            {detail.related.map((item) => (
              <li key={item.id} className={styles.mini}>
                <button type="button" className={styles.cardMain} onClick={() => onOpen(item.id)}>
                  <Icon src={item.icon} size={36} />
                  <span className={styles.cardText}>
                    <span className={styles.cardName}>{item.name}</span>
                    <span className={styles.meta}>
                      {item.rating !== null && (
                        <span className={styles.stars}>
                          <Star size={11} strokeWidth={0} fill="currentColor" aria-hidden />
                          {ratingText(item.rating)}
                        </span>
                      )}
                      <span>{usersText(item.users)}</span>
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
