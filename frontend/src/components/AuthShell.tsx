import type { ReactNode } from 'react';
import { TicketIcon } from './icons';

/** Split-screen frame for the login and register pages. */
export function AuthShell({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <aside className="dot-grid relative hidden overflow-hidden bg-ink-950 p-12 text-paper-50 lg:flex lg:flex-col">
        <div className="flex items-center gap-2 font-display text-xl font-bold">
          <span className="grid size-10 place-items-center rounded-xl bg-lime-400 text-ink-950">
            <TicketIcon className="size-6" />
          </span>
          TicketNest
        </div>
        <div className="my-auto max-w-md">
          <h2 className="text-5xl leading-tight font-bold">
            Live moments, booked in <span className="highlight">seconds.</span>
          </h2>
          <p className="mt-5 text-lg text-ink-300">
            Concerts, conferences, matches and shows - find what's on, pick your seats and keep every
            ticket in one place.
          </p>
          <div className="mt-10 flex gap-3">
            {['Concerts', 'Sports', 'Theatre', 'Comedy'].map((tag) => (
              <span key={tag} className="rounded-full border border-ink-700 px-3 py-1 text-sm text-ink-200">
                {tag}
              </span>
            ))}
          </div>
        </div>
        <div className="pointer-events-none absolute -right-24 -bottom-24 size-96 rounded-full bg-lime-400/15 blur-3xl" />
      </aside>

      <section className="flex items-center justify-center px-4 py-12 sm:px-8">
        <div className="w-full max-w-md">
          <div className="mb-8 flex items-center gap-2 font-display text-lg font-bold text-ink-950 lg:hidden">
            <span className="grid size-9 place-items-center rounded-xl bg-lime-400 text-ink-950">
              <TicketIcon className="size-5" />
            </span>
            TicketNest
          </div>
          <h1 className="text-4xl font-bold text-ink-950">{title}</h1>
          <p className="mt-2 text-ink-500">{subtitle}</p>
          <div className="mt-8">{children}</div>
        </div>
      </section>
    </div>
  );
}
