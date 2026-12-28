/** One extension's page in Mandy's store: who makes it, what it looks like, what it can do, and installing it. */
import type { StoreDetail, StoreInstalled } from '@chord/ipc';
import {
  ArrowLeft,
  BadgeCheck,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Globe,
  HardDrive,
  Languages,
  Settings2,
  ShieldAlert,
  ShieldCheck,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { api } from './api';
import styles from './Store.module.css';
import { Card, categoryOf, countText, Icon, InstallButton, ratingText, Shelf, Stars, tile, usersText, type Installing } from './store-ui';

type Level = 'high' | 'medium' | 'low';

const HIGH = /todos los sitios|Ejecutar código|depurador|Capturar|proxy|apps de tu computadora|Gestionar tus extensiones|privacidad|Ver y bloquear/;
const MEDIUM = /historial|cookies|pestañas|lo que copias|ubicación|descargas|sitio|identidad|marcadores|visitas/;
const levelOf = (permission: string): Level => (HIGH.test(permission) ? 'high' : MEDIUM.test(permission) ? 'medium' : 'low');
const LEVEL_TEXT: Record<Level, string> = { high: 'Acceso amplio', medium: 'Acceso moderado', low: 'Acceso ligero' };
const LEVEL_WORD: Record<Level, string> = { high: 'Amplio', medium: 'Moderado', low: 'Ligero' };

/** The store's size (`79.56MiB`), as people read it: `79,6 MB`. */
function sizeText(size: string | null): string | null {
  const m = size?.match(/^([\d.,]+)\s*([KMG])i?B$/i);
  if (!m) return size;
  const n = Number(m[1]!.replace(',', '.'));
  return Number.isFinite(n) ? `${n.toLocaleString('es', { maximumFractionDigits: n < 10 ? 1 : 0 })} ${m[2]!.toUpperCase()}B` : size;
}

const LONG_DESCRIPTION = 700;

export function DetailView({
  id,
  detail,
  installedInfo,
  installing,
  onBack,
  onOpen,
  onCategory,
}: {
  id: string;
  detail: StoreDetail | null | undefined;
  installedInfo: StoreInstalled | null;
  installing: Installing;
  onBack(): void;
  onOpen(id: string): void;
  onCategory(category: string): void;
}) {
  const [shot, setShot] = useState<number | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [removing, setRemoving] = useState(false);

  const back = (
    <button type="button" className={styles.back} onClick={onBack}>
      <ArrowLeft size={15} strokeWidth={2} aria-hidden />
      Volver
    </button>
  );
  if (detail === undefined)
    return (
      <section className={styles.detail} aria-busy>
        {back}
        <div className={styles.detailSkeleton}>
          <span className={styles.boneHero} />
          <span className={styles.boneBlock} />
          <span className={styles.boneSmall} />
        </div>
      </section>
    );
  if (detail === null)
    return (
      <section className={styles.detail}>
        {back}
        <div className={styles.emptyBox}>
          <ShieldAlert size={32} strokeWidth={1.5} aria-hidden />
          <h2>No se pudo cargar esta extensión</h2>
          <p>Puede que ya no esté en Chrome Web Store, o que no haya conexión ahora mismo.</p>
          <button type="button" className={styles.quiet} onClick={() => void api.store.openOriginal(id)}>
            <ExternalLink size={14} strokeWidth={1.75} aria-hidden />
            Ver en Chrome Web Store
          </button>
        </div>
      </section>
    );

  const category = categoryOf(detail.category);
  const levels = detail.permissions.map(levelOf);
  const overall: Level = levels.includes('high') ? 'high' : levels.includes('medium') ? 'medium' : 'low';
  const description = detail.description || detail.summary;
  const long = description.length > LONG_DESCRIPTION;
  const error = installing.errors[id];
  const facts = [
    { icon: Tag, label: 'Versión', value: detail.version },
    { icon: CalendarDays, label: 'Actualizada', value: detail.updated ? new Date(detail.updated).toLocaleDateString('es', { day: 'numeric', month: 'long', year: 'numeric' }) : null },
    { icon: HardDrive, label: 'Tamaño', value: sizeText(detail.size) },
    {
      icon: Languages,
      label: 'Idiomas',
      value: detail.languages.length > 2 ? `${detail.languages.length} idiomas` : detail.languages.join(', ') || null,
    },
  ].filter((f) => f.value);

  return (
    <section className={styles.detail}>
      {back}

      <header className={styles.detailHero} style={category ? tile(category.swatch) : undefined}>
        {detail.banner && <img className={styles.detailBackdrop} src={detail.banner} alt="" draggable={false} aria-hidden />}
        <div className={styles.detailHeroInner}>
          <Icon src={detail.icon} size={96} className={styles.detailIcon} />
          <div className={styles.detailTitle}>
            {category?.id && (
              <button type="button" className={styles.detailCategory} onClick={() => onCategory(category.id!)}>
                <category.icon size={13} strokeWidth={2} aria-hidden />
                {category.label}
              </button>
            )}
            <h1 className={styles.detailName}>{detail.name}</h1>
            {detail.developer && (
              <span className={styles.developer}>
                <BadgeCheck size={15} strokeWidth={2} aria-hidden />
                {detail.developer}
              </span>
            )}
            {detail.summary && <p className={styles.detailSummary}>{detail.summary}</p>}
          </div>
          <div className={styles.detailActions}>
            <InstallButton item={detail} installing={installing} size="large" />
            {installedInfo?.hasOptions && (
              <button type="button" className={styles.quiet} onClick={() => void api.store.options(id)}>
                <Settings2 size={14} strokeWidth={1.75} aria-hidden />
                Opciones
              </button>
            )}
            {installedInfo &&
              (removing ? (
                <span className={styles.confirm}>
                  <button type="button" className={styles.danger} data-solid onClick={() => void api.store.remove(id).then(() => setRemoving(false))}>
                    Sí, quitar
                  </button>
                  <button type="button" className={styles.quiet} onClick={() => setRemoving(false)}>
                    Cancelar
                  </button>
                </span>
              ) : (
                <button type="button" className={styles.danger} onClick={() => setRemoving(true)}>
                  <Trash2 size={14} strokeWidth={1.75} aria-hidden />
                  Quitar
                </button>
              ))}
          </div>
        </div>
        <dl className={styles.stats}>
          <div>
            <dt>Valoración</dt>
            <dd>
              {detail.rating !== null ? (
                <>
                  <strong>{ratingText(detail.rating)}</strong>
                  <Stars value={detail.rating} size={13} />
                </>
              ) : (
                <strong>—</strong>
              )}
            </dd>
            <span className={styles.statNote}>{detail.ratings ? `${countText(detail.ratings)} valoraciones` : 'Sin valoraciones'}</span>
          </div>
          <div>
            <dt>Usuarios</dt>
            <dd>
              <strong>{detail.users ? countText(detail.users) : '—'}</strong>
            </dd>
            <span className={styles.statNote}>{detail.users ? 'la usan' : usersText(0)}</span>
          </div>
          <div>
            <dt>Acceso</dt>
            <dd>
              <strong className={styles.level} data-level={overall}>
                {overall === 'high' ? <ShieldAlert size={16} strokeWidth={2} aria-hidden /> : <ShieldCheck size={16} strokeWidth={2} aria-hidden />}
                {LEVEL_WORD[overall]}
              </strong>
            </dd>
            <span className={styles.statNote}>{detail.permissions.length ? `${detail.permissions.length} permisos` : 'Sin permisos especiales'}</span>
          </div>
          {detail.size && (
            <div>
              <dt>Tamaño</dt>
              <dd>
                <strong>{sizeText(detail.size)}</strong>
              </dd>
              <span className={styles.statNote}>{detail.version ? `versión ${detail.version}` : ''}</span>
            </div>
          )}
        </dl>
      </header>
      {error && <p className={styles.error}>{error}</p>}

      {detail.screenshots.length > 0 && (
        <div className={styles.shots} aria-label="Capturas">
          {detail.screenshots.map((src, i) => (
            <button key={src} type="button" className={styles.shot} onClick={() => setShot(i)} aria-label={`Ver captura ${i + 1} de ${detail.screenshots.length}`}>
              <img src={src} alt="" loading="lazy" draggable={false} />
            </button>
          ))}
        </div>
      )}

      <div className={styles.columns}>
        <article className={styles.description}>
          <h2 className={styles.subhead}>Acerca de esta extensión</h2>
          <div className={styles.descriptionText} data-clamped={long && !expanded ? true : undefined}>
            <p>{description}</p>
          </div>
          {long && (
            <button type="button" className={styles.more} onClick={() => setExpanded((e) => !e)}>
              {expanded ? 'Mostrar menos' : 'Leer más'}
            </button>
          )}
        </article>
        <aside className={styles.side}>
          <section className={styles.panel}>
            <h2 className={styles.subhead}>
              Lo que podrá hacer
              <span className={styles.levelBadge} data-level={overall}>
                {LEVEL_TEXT[overall]}
              </span>
            </h2>
            {detail.permissions.length ? (
              <ul className={styles.permissions}>
                {detail.permissions.map((p, i) => (
                  <li key={p} data-level={levels[i]}>
                    <span className={styles.permissionDot} aria-hidden />
                    {p}
                  </li>
                ))}
              </ul>
            ) : (
              <p className={styles.note}>No pide permisos especiales.</p>
            )}
            <p className={styles.note}>
              <ShieldCheck size={13} strokeWidth={2} aria-hidden />
              Mandy verifica el paquete y te muestra exactamente lo que pide antes de instalarla. Tú decides.
            </p>
          </section>
          {facts.length > 0 && (
            <dl className={styles.panel}>
              {facts.map((f) => (
                <div key={f.label} className={styles.fact}>
                  <dt>
                    <f.icon size={14} strokeWidth={1.75} aria-hidden />
                    {f.label}
                  </dt>
                  <dd>{f.value}</dd>
                </div>
              ))}
            </dl>
          )}
          <div className={styles.links}>
            {detail.website && (
              <button type="button" className={styles.quiet} onClick={() => void api.home.go(detail.website!)}>
                <Globe size={14} strokeWidth={1.75} aria-hidden />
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
        <Shelf title="También te puede gustar">
          {detail.related.map((item) => (
            <Card key={item.id} item={item} installing={installing} onOpen={onOpen} />
          ))}
        </Shelf>
      )}

      {shot !== null && <Lightbox shots={detail.screenshots} at={shot} onMove={setShot} onClose={() => setShot(null)} />}
    </section>
  );
}

function Lightbox({ shots, at, onMove, onClose }: { shots: string[]; at: number; onMove(i: number): void; onClose(): void }) {
  const move = (step: number) => onMove((at + step + shots.length) % shots.length);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowRight') onMove((at + 1) % shots.length);
      else if (e.key === 'ArrowLeft') onMove((at - 1 + shots.length) % shots.length);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [at, shots.length, onMove, onClose]);
  return (
    <div className={styles.lightbox} role="dialog" aria-modal aria-label="Capturas" onClick={onClose}>
      <img src={shots[at]} alt={`Captura ${at + 1} de ${shots.length}`} onClick={(e) => e.stopPropagation()} draggable={false} />
      <button type="button" className={styles.lightboxClose} aria-label="Cerrar" onClick={onClose} autoFocus>
        <X size={18} strokeWidth={2} aria-hidden />
      </button>
      {shots.length > 1 && (
        <>
          <button
            type="button"
            className={styles.lightboxArrow}
            data-side="start"
            aria-label="Anterior"
            onClick={(e) => {
              e.stopPropagation();
              move(-1);
            }}
          >
            <ChevronLeft size={22} strokeWidth={2} aria-hidden />
          </button>
          <button
            type="button"
            className={styles.lightboxArrow}
            data-side="end"
            aria-label="Siguiente"
            onClick={(e) => {
              e.stopPropagation();
              move(1);
            }}
          >
            <ChevronRight size={22} strokeWidth={2} aria-hidden />
          </button>
          <span className={styles.lightboxCount}>
            {at + 1} / {shots.length}
          </span>
        </>
      )}
    </div>
  );
}
