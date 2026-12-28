/**
 * Settings' antidetect side (ARCHITECTURE.md §9, *Identidad*), apart from the normal one: its profiles are the
 * antidetect spaces. A normal space always shows this computer: there's nothing to set for it.
 *
 * Pages by address: `identity`, the profiles; `identity/new`, the wizard; `identity/bulk`, `import`, `states`, `proxies`, `activity`,
 * `deleted`, `general` and `about`; `identity/<space's id>/<page>`.
 */
import type { SettingsSnapshot } from '@chord/ipc';
import type { ReactNode } from 'react';
import { BulkSpaces } from './BulkSpaces';
import { GeneralPage } from './General';
import { ImportPage } from './Import';
import { profileView } from './Nav';
import { NewSpace } from './NewSpace';
import { hostSystem } from './parts';
import { ConnectionPage } from './profile/Connection';
import { CookiesPage } from './profile/Cookies';
import { DevicePage } from './profile/Device';
import { HistoryPage } from './profile/History';
import { InfoPage } from './profile/Info';
import { NotesPage } from './profile/Notes';
import { ProfileList } from './ProfileList';
import { ProxiesPage } from './Proxies';
import { ActivityPage, DeletedPage } from './Records';
import { StatesPage } from './States';

const PAGES = { info: InfoPage, proxy: ConnectionPage, device: DevicePage, cookies: CookiesPage, history: HistoryPage, notes: NotesPage };

export function AntidetectSettings({ snapshot, platform, view, about, onView }: { snapshot: SettingsSnapshot; platform: string; view: string; about: ReactNode; onView(view: string): void }) {
  const host = hostSystem(platform);
  const close = () => onView('');
  if (view === 'new') return <NewSpace snapshot={snapshot} host={host} onClose={close} />;
  if (view === 'bulk') return <BulkSpaces snapshot={snapshot} host={host} onClose={close} />;
  if (view === 'import') return <ImportPage snapshot={snapshot} onClose={close} />;
  if (view === 'states') return <StatesPage snapshot={snapshot} />;
  if (view === 'proxies') return <ProxiesPage snapshot={snapshot} />;
  if (view === 'activity') return <ActivityPage snapshot={snapshot} />;
  if (view === 'deleted') return <DeletedPage snapshot={snapshot} />;
  if (view === 'general') return <GeneralPage snapshot={snapshot} />;
  if (view === 'about') return about;
  const open = profileView(view, snapshot);
  if (!open) return <ProfileList snapshot={snapshot} onView={onView} />;
  const Page = PAGES[open.page];
  return <Page key={open.chord.id} snapshot={snapshot} chord={open.chord} />;
}
