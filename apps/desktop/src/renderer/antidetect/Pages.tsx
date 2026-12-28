/**
 * The antidetect version's own pages (ARCHITECTURE.md §9, *Identidad*), in a view of theirs over the window's page:
 * main says which (main/antidetect/pages.ts), and shows the view once this has drawn it.
 */
import type { AboutInfo, PageShown, SettingsSnapshot, SystemInfo } from '@chord/ipc';
import { MotionConfig } from 'motion/react';
import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { api } from '../settings/api';
import { useLive, type Live } from '../shared/live';
import { reducedMotionMode } from '../shared/motion';
import { chordStyle, useRootColorScheme } from '../shared/theme';
import { ChangeIpDialog, FavoriteDialog, FolderDialog, GroupNameDialog, SiteLookDialog } from './Boxes';
import { BulkSpaces } from './BulkSpaces';
import { ImportPage } from './Import';
import { Hints } from './Hints';
import { EraseDialog, GroupDialog, NoteDialog, RenameDialog, TagDialog, TrashDialog } from './Marks';
import { NewSpace } from './NewSpace';
import styles from './pages.module.css';
import { hostSystem } from './parts';
import { ProfileCard } from './ProfileCard';
import { ActivityDrawer, DeletedPage, SelectPage } from './Records';
import { SettingsPages } from './SettingsPages';
import { StatesDialog } from './States';

const close = () => void api.antidetect.hide();

type Seen = Pick<PageShown, 'view' | 'ids'>;

function View({ shown, snapshot, platform, about }: { shown: Seen; snapshot: SettingsSnapshot; platform: string; about: AboutInfo }): ReactNode {
  const { view, ids } = shown;
  const chosen = ids.flatMap((id) => snapshot.chords.find((c) => c.id === id) ?? []);
  const several = { snapshot, chosen, onClose: close };
  switch (view) {
    case 'new':
      return <NewSpace snapshot={snapshot} host={hostSystem(platform)} onClose={close} />;
    case 'bulk':
      return <BulkSpaces snapshot={snapshot} host={hostSystem(platform)} onClose={close} />;
    case 'import':
      return <ImportPage snapshot={snapshot} onClose={close} />;
    case 'states':
      return <StatesDialog snapshot={snapshot} onClose={close} />;
    case 'activity':
      return <ActivityDrawer snapshot={snapshot} onClose={close} />;
    case 'deleted':
      return <DeletedPage onClose={close} />;
    case 'select':
      return <SelectPage onClose={close} />;
    case 'tag':
      return <TagDialog {...several} />;
    case 'group':
      return <GroupDialog {...several} />;
    case 'rename':
      return <RenameDialog {...several} />;
    case 'note':
      return <NoteDialog {...several} />;
    case 'groupname':
      return <GroupNameDialog snapshot={snapshot} group={ids[0]} onClose={close} />;
    case 'favorite':
      return <FavoriteDialog snapshot={snapshot} about={ids} onClose={close} />;
    case 'folder':
      return <FolderDialog snapshot={snapshot} about={ids} onClose={close} />;
    case 'site':
      return <SiteLookDialog snapshot={snapshot} host={ids[0] ?? ''} onClose={close} />;
    case 'ip':
      return chosen[0] && <ChangeIpDialog chordId={chosen[0].id} name={chosen[0].name} onClose={close} />;
    case 'trash':
      return <TrashDialog {...several} />;
    case 'erase':
      return <EraseDialog {...several} />;
    case 'card':
      return chosen[0] && <ProfileCard snapshot={snapshot} chord={chosen[0]} />;
    default:
      return <SettingsPages snapshot={snapshot} view={view} about={about} onClose={close} />;
  }
}

export function Pages({
  info: infoSource,
  snapshot: snapshotSource,
  shown: shownSource,
  about,
}: {
  info: Live<SystemInfo>;
  snapshot: Live<SettingsSnapshot>;
  shown: Live<PageShown | null>;
  about: AboutInfo;
}) {
  const info = useLive(infoSource);
  const snapshot = useLive(snapshotSource);
  const shown = useLive(shownSource);
  const ref = useRef<HTMLDivElement>(null);
  const { style, appearance } = chordStyle(snapshot.chord, info, snapshot.settings.interface);
  useRootColorScheme(appearance);
  const n = shown?.n;
  const card = shown?.place === 'card';
  useLayoutEffect(() => {
    const root = ref.current;
    if (n === undefined || !root) return;
    const tell = () => void api.antidetect.ready(n, root.offsetHeight);
    tell();
    if (!card) return;
    // The card is as tall as what it says.
    const observer = new ResizeObserver(tell);
    observer.observe(root);
    return () => observer.disconnect();
  }, [n, card]);
  if (!shown) return null;
  const { place, under } = shown;
  const page = place === 'page' || place === 'beside' ? { n: shown.n, view: shown.view, x: 0, y: 0 } : under;
  const rest = { snapshot, platform: info.platform, about };
  return (
    <MotionConfig reducedMotion={reducedMotionMode(snapshot.settings)}>
      <div ref={ref} className={styles.root} data-place={shown.place} style={style}>
        {/* It keeps what's typed in it while a box is over it; the settings go on from one of their pages to the next. */}
        {page && (
          <div className={styles.under} style={{ insetBlockStart: page.y, insetInlineStart: page.x }}>
            <View key={['new', 'select', 'deleted'].includes(page.view) ? page.n : 'settings'} shown={{ view: page.view, ids: [] }} {...rest} />
          </div>
        )}
        {place !== 'page' && place !== 'beside' && <View key={shown.n} shown={shown} {...rest} />}
        <Hints />
      </div>
    </MotionConfig>
  );
}
