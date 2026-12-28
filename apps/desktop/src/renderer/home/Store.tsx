/**
 * Mandy's extension store (chord://home#extensiones): the Chrome Web Store's extensions, found and installed from here.
 * Main reads the store (extension-store.ts); installing downloads from the store, checks the package and asks you first,
 * in this window. Addresses: #extensiones, #extensiones/categoria/<cat>, #extensiones/buscar/<text>,
 * #extensiones/instaladas, #extensiones/<id>. An extension you already have on your computer installs from here too.
 */
import type { StoreDetail, StoreFront, StoreInstalled, StoreItem } from '@chord/ipc';
import { ArrowUpDown, ChevronLeft, ChevronRight, Eye, FileArchive, FolderOpen, HardDrive, Puzzle, RotateCw, Search, Settings2, ShieldCheck, Sparkles, Trash2, X, Zap } from 'lucide-react';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { api } from './api';
import styles from './Store.module.css';
import { DetailView } from './StoreDetail';
import { BRAND, CATEGORIES, Card, CardSkeletons, categoryOf, Icon, InstallButton, ratingText, Shelf, Stars, tile, usersText, type Installing } from './store-ui';

type View = { kind: 'discover'; category: string | null } | { kind: 'search'; query: string } | { kind: 'installed' } | { kind: 'detail'; id: string };
type Sort = 'relevance' | 'users' | 'rating';

const ID = /^[a-p]{32}$/;
const SUGGESTIONS = ['Bloqueador de anuncios', 'Traductor', 'Gestor de contraseñas', 'Modo oscuro', 'Captura de pantalla', 'Asistente de IA'];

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

function useInstall(onDone: () => void): Installing {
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

function sorted(items: StoreItem[], sort: Sort): StoreItem[] {
  if (sort === 'users') return [...items].sort((a, b) => b.users - a.users);
  if (sort === 'rating') return [...items].sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || b.ratings - a.ratings);
  return items;
}

export function StoreView() {
  const [view, setView] = useState<View>(() => viewOf(location.hash));
  const [text, setText] = useState(() => (view.kind === 'search' ? view.query : ''));
  const [sort, setSort] = useState<Sort>('relevance');
  /** Each list by what it's of (`q:…`, `c:…`), and each extension's page by its ID: kept, so going back shows them at once. */
  const [lists, setLists] = useState<Record<string, StoreItem[] | 'failed'>>({});
  const [details, setDetails] = useState<Record<string, StoreDetail | null>>({});
  const [front, setFront] = useState<StoreFront | 'failed' | null>(null);
  const [frontTry, setFrontTry] = useState(0);
  const [installed, setInstalled] = useState<StoreInstalled[]>([]);
  const [version, setVersion] = useState(0);
  const refresh = () => setVersion((v) => v + 1);
  const installing = useInstall(refresh);

  useEffect(() => {
    const follow = () => {
      const next = viewOf(location.hash);
      setView(next);
      if (next.kind === 'search') setText(next.query);
    };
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
    if (next.kind === 'search') setText(next.query);
    document.querySelector('[data-store-top]')?.scrollIntoView({ block: 'start' });
  };
  const search = (query: string) => go(query.trim() ? { kind: 'search', query: query.trim() } : { kind: 'discover', category: null });

  const home = view.kind === 'discover' && view.category === null;
  useEffect(() => {
    if (!home) return;
    let gone = false;
    api.store
      .front()
      .then((f) => !gone && setFront(f.spotlight.length || f.shelves.length ? f : 'failed'))
      .catch(() => !gone && setFront('failed'));
    return () => {
      gone = true;
    };
  }, [home, frontTry]);

  const listKey = view.kind === 'search' ? `q:${view.query}` : view.kind === 'discover' && view.category ? `c:${view.category}` : null;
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

  const installedIds = useMemo(() => new Set(installed.map((e) => e.id)), [installed]);
  const mark = <T extends StoreItem>(item: T): T => ({ ...item, installed: item.installed || installedIds.has(item.id) });
  const open = (id: string) => go({ kind: 'detail', id });

  const searchBox = (big: boolean) => (
    <form
      className={styles.searchBox}
      data-big={big || undefined}
      role="search"
      onSubmit={(e) => {
        e.preventDefault();
        search(text);
      }}
    >
      <Search size={big ? 20 : 16} strokeWidth={2} aria-hidden />
      <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Busca extensiones: bloqueador, traductor, contraseñas…" aria-label="Buscar extensiones" spellCheck={false} />
      {text && (
        <button type="button" className={styles.clear} aria-label="Borrar" onClick={() => setText('')}>
          <X size={14} strokeWidth={2} aria-hidden />
        </button>
      )}
      <button type="submit" className={styles.searchGo} disabled={!text.trim()}>
        Buscar
      </button>
    </form>
  );

  return (
    <main className={styles.store} style={BRAND}>
      <span data-store-top />
      <nav className={styles.topbar} aria-label="Tienda">
        <button type="button" className={styles.brandMark} onClick={() => go({ kind: 'discover', category: null })}>
          <span className={styles.brandIcon} aria-hidden>
            <Puzzle size={16} strokeWidth={2} />
          </span>
          <span>
            Tienda <b>Mandy</b>
          </span>
        </button>
        {!home && searchBox(false)}
        <div className={styles.tabs}>
          <button type="button" className={styles.tab} aria-current={view.kind === 'discover' || view.kind === 'search' ? 'page' : undefined} onClick={() => go({ kind: 'discover', category: null })}>
            Descubrir
          </button>
          <button type="button" className={styles.tab} aria-current={view.kind === 'installed' ? 'page' : undefined} onClick={() => go({ kind: 'installed' })}>
            Instaladas
            {installed.length > 0 && <span className={styles.count}>{installed.length}</span>}
          </button>
        </div>
      </nav>

      {home && (
        <>
          <Hero front={front} searchBox={searchBox(true)} onSuggest={search} />
          {front === 'failed' ? (
            <>
              <Offline onRetry={() => setFrontTry((t) => t + 1)} />
              <FromComputer />
            </>
          ) : (
            <>
              <Spotlight items={front ? front.spotlight.map(mark) : null} installing={installing} onOpen={open} />
              <Categories onPick={(category) => go({ kind: 'discover', category })} />
              {front === null ? (
                <Shelf title="Cargando colecciones…">
                  <CardSkeletons count={6} />
                </Shelf>
              ) : (
                front.shelves.map((shelf) => (
                  <Shelf key={shelf.id} title={shelf.title}>
                    {shelf.items.map((item) => (
                      <Card key={item.id} item={mark(item)} installing={installing} onOpen={open} />
                    ))}
                  </Shelf>
                ))
              )}
              <TrustNote />
              <FromComputer />
            </>
          )}
        </>
      )}

      {view.kind === 'discover' && view.category !== null && (
        <Listing
          key={view.category}
          heading={<CategoryHeader id={view.category} onPick={(category) => go({ kind: 'discover', category })} />}
          listed={listed}
          sort={sort}
          onSort={setSort}
          mark={mark}
          installing={installing}
          onOpen={open}
          onRetry={refresh}
          empty={<p className={styles.empty}>Esta categoría está vacía por ahora.</p>}
        />
      )}

      {view.kind === 'search' && (
        <Listing
          key={view.query}
          heading={
            <header className={styles.listHead}>
              <p className={styles.eyebrow}>Resultados de búsqueda</p>
              <h1 className={styles.pageTitle}>«{view.query}»</h1>
            </header>
          }
          listed={listed}
          sort={sort}
          onSort={setSort}
          mark={mark}
          installing={installing}
          onOpen={open}
          onRetry={refresh}
          empty={
            <div className={styles.emptyBox}>
              <span className={styles.emptyIcon} aria-hidden>
                <Search size={26} strokeWidth={1.75} />
              </span>
              <h2>No encontramos «{view.query}»</h2>
              <p>Prueba con otras palabras, o con alguna de estas:</p>
              <div className={styles.suggestions}>
                {SUGGESTIONS.map((s) => (
                  <button key={s} type="button" className={styles.suggestion} onClick={() => search(s)}>
                    {s}
                  </button>
                ))}
              </div>
            </div>
          }
        />
      )}

      {view.kind === 'installed' && <Installed list={installed} onOpen={open} onDiscover={() => go({ kind: 'discover', category: null })} />}

      {view.kind === 'detail' && (
        <DetailView
          key={view.id}
          id={view.id}
          detail={details[view.id] === undefined ? undefined : details[view.id] && mark(details[view.id]!)}
          installedInfo={installed.find((e) => e.id === view.id) ?? null}
          installing={installing}
          onBack={() => history.back()}
          onOpen={open}
          onCategory={(category) => go({ kind: 'discover', category })}
        />
      )}
    </main>
  );
}

function Hero({ front, searchBox, onSuggest }: { front: StoreFront | 'failed' | null; searchBox: ReactNode; onSuggest(query: string): void }) {
  const icons =
    front && front !== 'failed'
      ? [...front.spotlight, ...front.shelves.flatMap((s) => s.items)]
          .filter((i) => i.icon)
          .filter((item, at, all) => all.findIndex((i) => i.id === item.id) === at)
          .slice(0, 7)
      : [];
  return (
    <header className={styles.hero}>
      <div className={styles.heroText}>
        <span className={styles.heroEyebrow}>
          <Sparkles size={13} strokeWidth={2} aria-hidden />
          Tienda de extensiones de Mandy
        </span>
        <h1 className={styles.heroTitle}>Haz que Mandy haga más por ti</h1>
        <p className={styles.heroSubtitle}>Miles de extensiones de Chrome Web Store, instaladas aquí mismo con un clic: sin salir de Mandy y sin sorpresas.</p>
        {searchBox}
        <div className={styles.heroChips}>
          {SUGGESTIONS.slice(0, 4).map((s) => (
            <button key={s} type="button" className={styles.heroChip} onClick={() => onSuggest(s)}>
              {s}
            </button>
          ))}
        </div>
        <ul className={styles.trust}>
          <li>
            <ShieldCheck size={15} strokeWidth={2} aria-hidden />
            Verificadas al instalar
          </li>
          <li>
            <Eye size={15} strokeWidth={2} aria-hidden />
            Permisos claros
          </li>
          <li>
            <Zap size={15} strokeWidth={2} aria-hidden />
            Un clic, sin salir de Mandy
          </li>
        </ul>
      </div>
      <div className={styles.heroArt} aria-hidden>
        {icons.length > 0
          ? icons.map((item, i) => (
              <span key={item.id} className={styles.float} data-at={i}>
                <Icon src={item.icon} size={i === 0 ? 64 : 44} />
              </span>
            ))
          : Array.from({ length: 7 }, (_, i) => <span key={i} className={styles.float} data-at={i} data-empty />)}
      </div>
    </header>
  );
}

function Spotlight({ items, installing, onOpen }: { items: StoreItem[] | null; installing: Installing; onOpen(id: string): void }) {
  const [at, setAt] = useState(0);
  const [paused, setPaused] = useState(false);
  const count = items?.length ?? 0;
  if (items === null) return <div className={styles.spotlightSkeleton} aria-hidden />;
  if (count === 0) return null;
  const current = at % count;
  return (
    <section
      className={styles.spotlight}
      aria-roledescription="carrusel"
      aria-label="Destacadas"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      {items.map((item, i) => {
        const category = categoryOf(item.category);
        return (
          <article key={item.id} className={styles.slide} data-current={i === current || undefined} aria-hidden={i !== current} style={category ? tile(category.swatch) : undefined}>
            {item.banner && <img className={styles.slideImage} src={item.banner} alt="" draggable={false} loading={i === 0 ? 'eager' : 'lazy'} />}
            <div className={styles.slideShade} />
            <div className={styles.slideBody}>
              <span className={styles.slideTag}>
                <Sparkles size={12} strokeWidth={2} aria-hidden />
                Destacada
              </span>
              <div className={styles.slideTitle}>
                <Icon src={item.icon} size={56} className={styles.slideIcon} />
                <div>
                  <h2>{item.name}</h2>
                  <span className={styles.slideMeta}>
                    {item.rating !== null && (
                      <>
                        <Stars value={item.rating} size={12} /> {ratingText(item.rating)}
                        <span aria-hidden>·</span>
                      </>
                    )}
                    {usersText(item.users)}
                    {category?.id && (
                      <>
                        <span aria-hidden>·</span>
                        {category.label}
                      </>
                    )}
                  </span>
                </div>
              </div>
              {item.summary && <p className={styles.slideSummary}>{item.summary}</p>}
              <div className={styles.slideActions}>
                <InstallButton item={item} installing={installing} size="large" />
                <button type="button" className={styles.ghost} tabIndex={i === current ? 0 : -1} onClick={() => onOpen(item.id)}>
                  Ver detalles
                </button>
              </div>
            </div>
          </article>
        );
      })}
      {count > 1 && (
        <>
          <button type="button" className={styles.slideArrow} data-side="start" aria-label="Anterior" onClick={() => setAt((current - 1 + count) % count)}>
            <ChevronLeft size={20} strokeWidth={2} aria-hidden />
          </button>
          <button type="button" className={styles.slideArrow} data-side="end" aria-label="Siguiente" onClick={() => setAt((current + 1) % count)}>
            <ChevronRight size={20} strokeWidth={2} aria-hidden />
          </button>
          <div className={styles.dots} role="tablist" aria-label="Destacadas">
            {items.map((item, i) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={i === current}
                aria-label={item.name}
                className={styles.dot}
                data-paused={paused || undefined}
                onClick={() => setAt(i)}
                onAnimationEnd={() => setAt((current + 1) % count)}
              />
            ))}
          </div>
        </>
      )}
    </section>
  );
}

function Categories({ onPick }: { onPick(category: string): void }) {
  return (
    <section className={styles.categories}>
      <header className={styles.shelfHead}>
        <h2 className={styles.shelfTitle}>Explora por categoría</h2>
      </header>
      <ul className={styles.categoryGrid}>
        {CATEGORIES.filter((c) => c.id).map((c) => (
          <li key={c.id}>
            <button type="button" className={styles.categoryTile} style={tile(c.swatch)} onClick={() => onPick(c.id!)}>
              <span className={styles.categoryIcon} aria-hidden>
                <c.icon size={18} strokeWidth={2} />
              </span>
              {c.label}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function CategoryHeader({ id, onPick }: { id: string; onPick(category: string): void }) {
  const category = categoryOf(id);
  return (
    <>
      <header className={styles.categoryHero} style={tile(category?.swatch ?? 'mandy')}>
        <span className={styles.categoryHeroIcon} aria-hidden>
          {category ? <category.icon size={28} strokeWidth={1.75} /> : <Puzzle size={28} strokeWidth={1.75} />}
        </span>
        <div>
          <p className={styles.eyebrow}>Categoría</p>
          <h1 className={styles.pageTitle}>{category?.label ?? 'Extensiones'}</h1>
        </div>
      </header>
      <div className={styles.chipRow} role="radiogroup" aria-label="Categorías">
        {CATEGORIES.filter((c) => c.id).map((c) => (
          <button key={c.id} type="button" role="radio" aria-checked={c.id === id} className={styles.chip} style={tile(c.swatch)} onClick={() => onPick(c.id!)}>
            <c.icon size={13} strokeWidth={2} aria-hidden />
            {c.label}
          </button>
        ))}
      </div>
    </>
  );
}

function Listing({
  heading,
  listed,
  sort,
  onSort,
  mark,
  installing,
  onOpen,
  onRetry,
  empty,
}: {
  heading: ReactNode;
  listed: StoreItem[] | 'failed' | undefined;
  sort: Sort;
  onSort(sort: Sort): void;
  mark(item: StoreItem): StoreItem;
  installing: Installing;
  onOpen(id: string): void;
  onRetry(): void;
  empty: ReactNode;
}) {
  const items = Array.isArray(listed) ? sorted(listed, sort) : null;
  return (
    <section className={styles.listing} aria-live="polite">
      {heading}
      {listed === 'failed' ? (
        <Offline onRetry={onRetry} />
      ) : items !== null && items.length === 0 ? (
        empty
      ) : (
        <>
          <div className={styles.listTools}>
            <span className={styles.resultCount}>{items ? `${items.length} extensiones` : 'Buscando…'}</span>
            <label className={styles.sort}>
              <ArrowUpDown size={14} strokeWidth={2} aria-hidden />
              <select value={sort} onChange={(e) => onSort(e.target.value as Sort)} aria-label="Ordenar">
                <option value="relevance">Más relevantes</option>
                <option value="users">Más usadas</option>
                <option value="rating">Mejor valoradas</option>
              </select>
            </label>
          </div>
          <ul className={styles.grid}>
            {items ? items.map((item) => <Card key={item.id} item={mark(item)} installing={installing} onOpen={onOpen} wide />) : <CardSkeletons count={9} wide />}
          </ul>
        </>
      )}
    </section>
  );
}

function Offline({ onRetry }: { onRetry(): void }) {
  return (
    <div className={styles.emptyBox}>
      <span className={styles.emptyIcon} aria-hidden>
        <RotateCw size={24} strokeWidth={1.75} />
      </span>
      <h2>No pudimos abrir Chrome Web Store</h2>
      <p>Revisa tu conexión e inténtalo de nuevo.</p>
      <button type="button" className={styles.install} data-size="large" onClick={onRetry}>
        Reintentar
      </button>
    </div>
  );
}

/** Desde tu computadora: the extension's folder (the one with manifest.json), or its .zip or .crx, without the store. */
function FromComputer() {
  const [status, setStatus] = useState<{ kind: 'idle' | 'busy' | 'done' | 'error'; text: string }>({ kind: 'idle', text: '' });
  const choose = async (kind: 'folder' | 'file') => {
    if (status.kind === 'busy') return;
    setStatus({ kind: 'busy', text: 'Instalando…' });
    const result = await api.store.installLocal(kind).catch(() => ({ ok: false as const, error: 'No se pudo instalar esa extensión.', canceled: undefined }));
    if (result.ok) setStatus({ kind: 'done', text: `Se instaló ${result.name}. Ya está en Instaladas.` });
    else if (result.canceled) setStatus({ kind: 'idle', text: '' });
    else setStatus({ kind: 'error', text: result.error });
  };
  return (
    <aside className={styles.fromComputer}>
      <span className={styles.fromComputerIcon} aria-hidden>
        <HardDrive size={22} strokeWidth={1.75} />
      </span>
      <p className={styles.fromComputerText}>
        <strong>¿La tienes en tu computadora?</strong>
        Instala una extensión descargada: elige su carpeta (la que tiene manifest.json) o su archivo .zip o .crx.
      </p>
      <div className={styles.fromComputerActions}>
        <button type="button" className={styles.quiet} disabled={status.kind === 'busy'} onClick={() => void choose('folder')}>
          <FolderOpen size={14} strokeWidth={1.75} aria-hidden />
          Carpeta
        </button>
        <button type="button" className={styles.quiet} disabled={status.kind === 'busy'} onClick={() => void choose('file')}>
          <FileArchive size={14} strokeWidth={1.75} aria-hidden />
          Archivo .zip o .crx
        </button>
      </div>
      <p className={styles.fromComputerStatus} data-kind={status.kind} role="status">
        {status.text}
      </p>
    </aside>
  );
}

function TrustNote() {
  return (
    <aside className={styles.trustNote}>
      <ShieldCheck size={22} strokeWidth={1.75} aria-hidden />
      <p>
        <strong>Cada extensión se descarga de Chrome Web Store y Mandy la verifica antes de instalarla.</strong>
        Antes de añadirla te muestra exactamente lo que podrá hacer, y puedes quitarla cuando quieras desde Instaladas.
      </p>
    </aside>
  );
}

function Installed({ list, onOpen, onDiscover }: { list: StoreInstalled[]; onOpen(id: string): void; onDiscover(): void }) {
  const [removing, setRemoving] = useState<string | null>(null);
  if (list.length === 0)
    return (
      <div className={styles.emptyBox}>
        <span className={styles.emptyIcon} aria-hidden>
          <Puzzle size={26} strokeWidth={1.75} />
        </span>
        <h2>Aún no tienes extensiones aquí</h2>
        <p>Las que instales en este espacio aparecerán en esta lista, con sus opciones a mano.</p>
        <button type="button" className={styles.install} data-size="large" onClick={onDiscover}>
          <Sparkles size={16} strokeWidth={2} aria-hidden />
          Descubrir extensiones
        </button>
        <FromComputer />
      </div>
    );
  return (
    <section className={styles.listing}>
      <header className={styles.listHead}>
        <p className={styles.eyebrow}>En este espacio</p>
        <h1 className={styles.pageTitle}>Tus extensiones</h1>
      </header>
      <ul className={styles.installedGrid}>
        {list.map((e) => (
          <li key={e.id} className={styles.installedCard}>
            <button type="button" className={styles.installedMain} onClick={() => e.source === 'store' && onOpen(e.id)} disabled={e.source !== 'store'}>
              <Icon src={e.icon} size={48} />
              <span className={styles.cardText}>
                <span className={styles.cardName}>{e.name}</span>
                <span className={styles.version}>{e.source === 'store' ? `Versión ${e.version}` : `Instalada manualmente · ${e.version}`}</span>
              </span>
            </button>
            {e.description && <p className={styles.summary}>{e.description}</p>}
            <div className={styles.installedActions}>
              {removing === e.id ? (
                <>
                  <span className={styles.confirmText}>¿Quitarla?</span>
                  <button type="button" className={styles.danger} data-solid onClick={() => void api.store.remove(e.id).then(() => setRemoving(null))}>
                    Sí, quitar
                  </button>
                  <button type="button" className={styles.quiet} onClick={() => setRemoving(null)}>
                    Cancelar
                  </button>
                </>
              ) : (
                <>
                  {e.hasOptions && (
                    <button type="button" className={styles.quiet} onClick={() => void api.store.options(e.id)}>
                      <Settings2 size={14} strokeWidth={1.75} aria-hidden />
                      Opciones
                    </button>
                  )}
                  <button type="button" className={styles.danger} onClick={() => setRemoving(e.id)}>
                    <Trash2 size={14} strokeWidth={1.75} aria-hidden />
                    Quitar
                  </button>
                </>
              )}
            </div>
          </li>
        ))}
      </ul>
      <FromComputer />
    </section>
  );
}
