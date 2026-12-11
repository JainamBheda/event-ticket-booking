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
    banner: 'from-ink-950 via-ink-800 to-ink-600',
    badge: 'bg-paper-200 text-ink-800 ring-paper-400',
  },
  conference: {
    label: 'Conference',
    emoji: '🎤',
    banner: 'from-ink-800 via-ink-700 to-ink-500',
    badge: 'bg-paper-200 text-ink-800 ring-paper-400',
  },
  sports: {
    label: 'Sports',
    emoji: '🏟️',
    banner: 'from-ink-900 via-ink-700 to-ink-400',
    badge: 'bg-paper-200 text-ink-800 ring-paper-400',
  },
  theatre: {
    label: 'Theatre',
    emoji: '🎭',
    banner: 'from-ink-950 via-ink-900 to-ink-700',
    badge: 'bg-paper-200 text-ink-800 ring-paper-400',
  },
  comedy: {
    label: 'Comedy',
    emoji: '😂',
    banner: 'from-ink-700 via-ink-600 to-ink-400',
    badge: 'bg-paper-200 text-ink-800 ring-paper-400',
  },
  workshop: {
    label: 'Workshop',
    emoji: '🛠️',
    banner: 'from-ink-900 via-ink-800 to-ink-500',
    badge: 'bg-paper-200 text-ink-800 ring-paper-400',
  },
};
