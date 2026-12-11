import type { EventCategory } from '../api/types';

interface CategoryStyle {
  label: string;
  emoji: string;
  /** Background for the card banner. */
  banner: string;
  /** Small pill used in lists. */
  badge: string;
}

/** Visual identity per category (full class names so Tailwind can see them). */
export const CATEGORY_STYLES: Record<EventCategory, CategoryStyle> = {
  concert: {
    label: 'Concert',
    emoji: '🎸',
    banner: 'from-fuchsia-500 via-purple-500 to-indigo-600',
    badge: 'bg-fuchsia-50 text-fuchsia-700 ring-fuchsia-200',
  },
  conference: {
    label: 'Conference',
    emoji: '🎤',
    banner: 'from-sky-500 via-blue-500 to-indigo-600',
    badge: 'bg-sky-50 text-sky-700 ring-sky-200',
  },
  sports: {
    label: 'Sports',
    emoji: '🏟️',
    banner: 'from-emerald-400 via-teal-500 to-cyan-600',
    badge: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  },
  theatre: {
    label: 'Theatre',
    emoji: '🎭',
    banner: 'from-amber-400 via-orange-500 to-rose-600',
    badge: 'bg-amber-50 text-amber-800 ring-amber-200',
  },
  comedy: {
    label: 'Comedy',
    emoji: '😂',
    banner: 'from-yellow-300 via-amber-400 to-orange-500',
    badge: 'bg-yellow-50 text-yellow-800 ring-yellow-200',
  },
  workshop: {
    label: 'Workshop',
    emoji: '🛠️',
    banner: 'from-violet-500 via-purple-600 to-fuchsia-700',
    badge: 'bg-violet-50 text-violet-700 ring-violet-200',
  },
};
