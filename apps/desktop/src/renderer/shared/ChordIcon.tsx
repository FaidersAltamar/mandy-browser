import { lineIconOf, type LineIcon } from '@chord/core';
import {
  BookOpen,
  Briefcase,
  Camera,
  Code,
  Coffee,
  Dumbbell,
  Flag,
  Gamepad2,
  Globe,
  GraduationCap,
  Heart,
  House,
  Leaf,
  Moon,
  Music,
  Palette,
  Plane,
  Rocket,
  ShoppingCart,
  Sparkles,
  Star,
  Sun,
  Wallet,
  Zap,
  type LucideIcon,
} from 'lucide-react';

export const LINE_ICON_COMPONENTS: Record<LineIcon, LucideIcon> = {
  home: House,
  briefcase: Briefcase,
  code: Code,
  book: BookOpen,
  graduation: GraduationCap,
  heart: Heart,
  star: Star,
  bolt: Zap,
  leaf: Leaf,
  music: Music,
  gamepad: Gamepad2,
  camera: Camera,
  plane: Plane,
  coffee: Coffee,
  flag: Flag,
  moon: Moon,
  sun: Sun,
  palette: Palette,
  rocket: Rocket,
  cart: ShoppingCart,
  wallet: Wallet,
  dumbbell: Dumbbell,
  globe: Globe,
  sparkles: Sparkles,
};

/** A chord's icon: a drawn line icon, or the character it was given. */
export function ChordIcon({ icon, size = 16, className }: { icon: string; size?: number; className?: string }) {
  const line = lineIconOf(icon);
  if (!line) return <span className={className}>{icon}</span>;
  const Icon = LINE_ICON_COMPONENTS[line];
  return <Icon className={className} size={size} strokeWidth={1.75} aria-hidden />;
}
