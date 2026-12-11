import type { ReactNode } from 'react';
import { TicketIcon } from './icons';

/** Split-screen frame for the login and register pages. */
export function AuthShell({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <aside className="relative hidden overflow-hidden bg-linear-to-br from-indigo-700 via-violet-700 to-fuchsia-600 p-12 text-white lg:flex lg:flex-col">
        <div className="flex items-center gap-2 text-xl font-extrabold">
          <span className="grid size-10 place-items-center rounded-xl bg-white/15 backdrop-blur">
            <TicketIcon className="size-6" />
          </span>
          TicketNest
        </div>
        <div className="my-auto max-w-md">
          <h2 className="text-4xl leading-tight font-extrabold">Live moments, booked in seconds.</h2>
          <p className="mt-4 text-lg text-indigo-100">
            Concerts, conferences, matches and shows - find what's on, pick your seats and keep every
            ticket in one place.
          </p>
          <div className="mt-10 flex gap-3">
            {['Concerts', 'Sports', 'Theatre', 'Comedy'].map((tag) => (
              <span key={tag} className="rounded-full bg-white/15 px-3 py-1 text-sm backdrop-blur">
                {tag}
              </span>
            ))}
          </div>
        </div>
        <div className="pointer-events-none absolute -right-24 -bottom-24 size-96 rounded-full bg-white/10 blur-2xl" />
        <div className="pointer-events-none absolute top-24 -right-10 size-40 rounded-full bg-fuchsia-300/20 blur-xl" />
      </aside>

      <section className="flex items-center justify-center px-4 py-12 sm:px-8">
        <div className="w-full max-w-md">
          <div className="mb-8 flex items-center gap-2 text-lg font-extrabold text-slate-900 lg:hidden">
            <span className="grid size-9 place-items-center rounded-xl bg-linear-to-br from-indigo-600 to-fuchsia-500 text-white">
              <TicketIcon className="size-5" />
            </span>
            TicketNest
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight text-slate-900">{title}</h1>
          <p className="mt-2 text-slate-500">{subtitle}</p>
          <div className="mt-8">{children}</div>
        </div>
      </section>
    </div>
  );
}
