import { useEffect, useId, useRef, type ReactNode } from 'react';
import { XIcon } from './icons';

interface ModalProps {
  title: ReactNode;
  eyebrow?: string;
  onClose: () => void;
  children: ReactNode;
  size?: 'md' | 'lg';
}

/** Accessible dialog: labelled by its title, closes on Escape or a backdrop click, focuses itself. */
export function Modal({ title, eyebrow, onClose, children, size = 'md' }: ModalProps) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  // The latest onClose, so callers can pass a new function each render without the effect below re-running
  // (which would pull focus away from whatever the user is typing in).
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    panelRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCloseRef.current();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center p-0 sm:items-center sm:p-4">
      <div className="absolute inset-0 bg-ink-950/60 backdrop-blur-sm" onClick={onClose} aria-hidden="true" />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={`relative max-h-[92vh] w-full overflow-y-auto rounded-t-3xl bg-paper-50 p-6 shadow-2xl outline-none sm:rounded-3xl ${
          size === 'lg' ? 'sm:max-w-2xl' : 'sm:max-w-md'
        }`}
      >
        <div className="mb-5 flex items-start justify-between gap-4">
          <div>
            {eyebrow && (
              <p className="text-xs font-semibold tracking-wide text-ink-500 uppercase">{eyebrow}</p>
            )}
            <h2 id={titleId} className="mt-0.5 text-xl font-bold text-ink-900">
              {title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-ink-400 hover:bg-paper-200 hover:text-ink-600"
            aria-label="Close"
          >
            <XIcon className="size-5" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
