import { useState } from 'react';
import type { EventItem } from '../api/types';
import { CATEGORY_STYLES } from '../lib/categories';

interface EventPosterProps {
  event: Pick<EventItem, 'name' | 'category' | 'imageUrl'>;
  className?: string;
  /** Size of the emoji on the fallback banner. */
  emojiClassName?: string;
}

/**
 * The event's poster, or its category banner when it has none (or the image fails to load).
 * Posters of imported events are served by the listing site, so no referrer is sent with them.
 */
export function EventPoster({ event, className = '', emojiClassName = 'text-8xl' }: EventPosterProps) {
  const [failed, setFailed] = useState(false);
  const style = CATEGORY_STYLES[event.category];

  if (event.imageUrl && !failed) {
    return (
      <img
        src={event.imageUrl}
        alt={`Poster for ${event.name}`}
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`object-cover ${className}`}
      />
    );
  }
  return (
    <div className={`relative overflow-hidden bg-linear-to-br ${style.banner} ${className}`} data-testid="poster-fallback">
      <span className={`absolute -right-2 -bottom-6 opacity-25 ${emojiClassName}`} aria-hidden="true">
        {style.emoji}
      </span>
    </div>
  );
}
