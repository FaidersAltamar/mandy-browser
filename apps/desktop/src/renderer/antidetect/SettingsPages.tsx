/** The version's settings, as a page of the window: their column at the left, narrow beside a profile's or the proxies. */
import { identityOf, isAntidetect, isTrashed, petOf } from '@chord/core';
import type { AboutInfo, SettingsSnapshot } from '@chord/ipc';
import { ArrowLeft, ChevronDown, CircleHelp, Info, Network, SlidersHorizontal, UserCog, type LucideIcon } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { About } from '../settings/About';
import { api } from '../settings/api';
import { GeneralPage } from './General';
import { Avatar } from './look';
import styles from './pages.module.css';
import { AddonsPage } from './profile/Addons';
import { ConnectionPage } from './profile/Connection';
import { CookiesPage } from './profile/Cookies';
import { DevicePage } from './profile/Device';
import { HistoryPage } from './profile/History';
import { InfoPage } from './profile/Info';
import type { ProfileChord } from './profile/shared';
import { ProxiesPage } from './Proxies';
import { SupportPage } from './Support';
import { PROFILE_PAGES } from './views';

const PAGES = { info: InfoPage, proxy: ConnectionPage, device: DevicePage, cookies: CookiesPage, history: HistoryPage, addons: AddonsPage };
const ICON = { size: 18, strokeWidth: 1.75, 'aria-hidden': true } as const;
const go = (view: string) => void api.antidetect.show(view);

export function SettingsPages({ snapshot, view, about, onClose }: { snapshot: SettingsSnapshot; view: string; about: AboutInfo; onClose(): void }) {
  const profiles = snapshot.chords.filter((c) => isAntidetect(c) && !isTrashed(snapshot.settings, c));
  const [id, asked] = view.split('/');
  const profile = profiles.find((c) => c.id === id);
  const current = profile ?? profiles.find((c) => c.id === snapshot.chord?.id) ?? profiles[0];
  const page = PROFILE_PAGES.find((p) => p.id === asked)?.id ?? 'info';
  const Page = PAGES[page];
  const named = view === 'proxies' || view === 'general' || view === 'about' || view === 'support';
  // The profile was put in the trash with its settings open.
  const gone = !named && !profile;
  useEffect(() => {
    if (gone) onClose();
  }, [gone, onClose]);
  const item = (label: string, Icon: LucideIcon, open: boolean, onClick: () => void) => (
    <button type="button" className={styles.navItem} aria-current={open ? 'page' : undefined} aria-label={label} title={label} onClick={onClick}>
      <Icon {...ICON} />
      <span className={styles.navLabel}>{label}</span>
    </button>
  );
  return (
    <div className={styles.settings} data-narrow={Boolean(profile) || view === 'proxies' || undefined}>
      <nav className={styles.nav} aria-label="Configuraciones">
        <h2 className={styles.navTitle}>Configuraciones</h2>
        {current && item('Configuración de perfil', UserCog, Boolean(profile), () => go(`${current.id}/info`))}
        {item('Gestionar proxies', Network, view === 'proxies', () => go('proxies'))}
        {item('Configuración general', SlidersHorizontal, view === 'general', () => go('general'))}
        {item('Acerca de', Info, view === 'about', () => go('about'))}
        {item('Soporte', CircleHelp, view === 'support', () => go('support'))}
        <span className={styles.push} />
        {item('Volver', ArrowLeft, false, onClose)}
      </nav>
      {profile && (
        <nav className={styles.sub} aria-label="Ajustes de perfil">
          <ProfileSwitch settings={snapshot.settings} profiles={profiles} profile={profile} started={snapshot.started} onPick={(next) => go(`${next}/${page}`)} />
          <h2 className={styles.navTitle}>Ajustes de perfil</h2>
          {PROFILE_PAGES.map((p) => (
            <button key={p.id} type="button" className={styles.navItem} aria-current={p.id === page ? 'page' : undefined} onClick={() => go(`${profile.id}/${p.id}`)}>
              <p.icon {...ICON} />
              <span className={styles.navLabel}>{p.label}</span>
            </button>
          ))}
        </nav>
      )}
      <main className={styles.content} key={view}>
        <div className={styles.column}>
          {profile && <Page snapshot={snapshot} chord={profile} />}
          {view === 'proxies' && <ProxiesPage snapshot={snapshot} />}
          {view === 'general' && <GeneralPage snapshot={snapshot} />}
          {view === 'about' && <About about={about} snapshot={snapshot} />}
          {view === 'support' && <SupportPage profileId={current?.id ?? null} />}
        </div>
      </main>
    </div>
  );
}

function ProfileSwitch({
  settings,
  profiles,
  profile,
  started,
  onPick,
}: {
  settings: SettingsSnapshot['settings'];
  profiles: ProfileChord[];
  profile: ProfileChord;
  started: string[];
  onPick(id: string): void;
}) {
  const about = (p: ProfileChord) => identityOf(settings, p).about;
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [open]);
  const wanted = search.trim().toLowerCase();
  const shown = profiles.filter((p) => p.name.toLowerCase().includes(wanted));
  const pick = (id: string) => {
    setOpen(false);
    setSearch('');
    onPick(id);
  };
  return (
    <div ref={ref} className={styles.switch} onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}>
      <button type="button" className={styles.switchButton} aria-expanded={open} title="Cambiar de perfil" onClick={() => setOpen(!open)}>
        <Avatar pet={petOf(profile.id, about(profile))} theme={profile.theme} platform={about(profile)?.platform} started={started.includes(profile.id)} />
        <span className={styles.name}>{profile.name}</span>
        <ChevronDown size={14} strokeWidth={2} aria-hidden />
      </button>
      {open && (
        <div className={styles.switchList}>
          <input
            className={styles.search}
            type="search"
            value={search}
            placeholder="Buscar perfil..."
            aria-label="Buscar perfil"
            autoFocus
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && shown[0] && pick(shown[0].id)}
          />
          {shown.map((p) => (
            <button key={p.id} type="button" className={styles.switchItem} aria-current={p.id === profile.id || undefined} onClick={() => pick(p.id)}>
              <Avatar pet={petOf(p.id, about(p))} theme={p.theme} platform={about(p)?.platform} started={started.includes(p.id)} />
              <span className={styles.name}>{p.name}</span>
            </button>
          ))}
          {shown.length === 0 && <p className={styles.quiet}>Ningún perfil coincide</p>}
        </div>
      )}
    </div>
  );
}
