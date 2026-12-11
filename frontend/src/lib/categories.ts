import type { EventCategory } from '../api/types';

interface CategoryStyle {
  label: string;
  emoji: string;
  /** Background for the card banner. */
  banner: string;
  /** Small pill used in lists. */
  badge: string;
}

/**
 * Visual identity per category (full class names so Tailwind can see them). Banners stay within
 * the navy palette in different depths; the emoji and label tell categories apart.
 */
export const CATEGORY_STYLES: Record<EventCategory, CategoryStyle> = {
  concert: {
    label: 'Concert',
    emoji: '🎸',
    banner: 'from-navy-950 via-navy-800 to-navy-600',
    badge: 'bg-cream-200 text-navy-800 ring-cream-400',
  },
  conference: {
    label: 'Conference',
    emoji: '🎤',
    banner: 'from-navy-800 via-navy-700 to-navy-500',
    badge: 'bg-cream-200 text-navy-800 ring-cream-400',
  },
  sports: {
    label: 'Sports',
    emoji: '🏟️',
    banner: 'from-navy-900 via-navy-700 to-navy-400',
    badge: 'bg-cream-200 text-navy-800 ring-cream-400',
  },
  theatre: {
    label: 'Theatre',
    emoji: '🎭',
    banner: 'from-navy-950 via-navy-900 to-navy-700',
    badge: 'bg-cream-200 text-navy-800 ring-cream-400',
  },
  comedy: {
    label: 'Comedy',
    emoji: '😂',
    banner: 'from-navy-700 via-navy-600 to-navy-400',
    badge: 'bg-cream-200 text-navy-800 ring-cream-400',
  },
  workshop: {
    label: 'Workshop',
    emoji: '🛠️',
    banner: 'from-navy-900 via-navy-800 to-navy-500',
    badge: 'bg-cream-200 text-navy-800 ring-cream-400',
  },
};
