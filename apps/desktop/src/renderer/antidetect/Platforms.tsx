/** What a profile is for, to choose from: each with its network's mark. */
import { PLATFORMS } from '@chord/core';
import { Globe } from 'lucide-react';
import { Logo, platformLogo } from './logos';
import type { Choice } from './profile/Boxes';

const markOf = (id: string) => {
  const logo = platformLogo(id);
  return logo ? <Logo id={logo} /> : <Globe size={18} strokeWidth={1.75} aria-hidden />;
};
export const PLATFORM_CHOICES: readonly Choice[] = [...PLATFORMS, { id: '', name: 'General' }].map(({ id, name }) => ({ value: id, label: name, mark: markOf(id) }));
