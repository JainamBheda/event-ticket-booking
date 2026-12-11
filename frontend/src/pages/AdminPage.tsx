import { useCallback, useEffect, useState } from 'react';
import { adminApi, eventsApi } from '../api/endpoints';
import type { EventItem, Revenue } from '../api/types';
import { AddSeatsDialog } from '../components/AddSeatsDialog';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { EventFormDialog } from '../components/EventFormDialog';
import { errorMessage, FormError } from '../components/FormError';
import { PencilIcon, PlusIcon, SeatIcon, TrashIcon } from '../components/icons';
import { PlatformWalletPanel } from '../components/PlatformWalletPanel';
import { useToast } from '../components/Toast';
import { CATEGORY_STYLES } from '../lib/categories';
import { formatDateTime, formatPrice } from '../lib/format';

type DialogState =
  | { kind: 'create' }
  | { kind: 'edit'; event: EventItem }
  | { kind: 'add-seats'; event: EventItem }
  | { kind: 'delete'; event: EventItem }
  | null;

export function AdminPage() {
  const toast = useToast();
  const [events, setEvents] = useState<EventItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dialog, setDialog] = useState<DialogState>(null);
  const [revenue, setRevenue] = useState<Revenue | null>(null);
  const [revenueError, setRevenueError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setEvents(await eventsApi.list());
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setLoading(false);
    }
  }, []);

  const loadRevenue = useCallback(async () => {
    try {
      setRevenue(await adminApi.revenue());
      setRevenueError(null);
    } catch (caught) {
      setRevenueError(errorMessage(caught));
    }
  }, []);

  useEffect(() => {
    void load();
    void loadRevenue();
  }, [load, loadRevenue]);

  /** Runs an admin action, then closes the dialog, confirms with a toast and reloads. */
  async function act(action: () => Promise<unknown>, message: string) {
    await action();
    setDialog(null);
    toast.success(message);
    void load();
    // Deleting an event refunds its bookings, which changes the platform wallet.
    void loadRevenue();
  }

  const totalSeats = events.reduce((sum, event) => sum + event.seatsAvailable, 0);
  const soldOut = events.filter((event) => event.seatsAvailable === 0).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight text-slate-900">Manage events</h1>
          <p className="mt-1 text-slate-500">Create, update and remove upcoming events, and add seats.</p>
        </div>
        <button type="button" className="btn-primary" onClick={() => setDialog({ kind: 'create' })}>
          <PlusIcon /> New event
        </button>
      </div>

      <dl className="grid gap-4 sm:grid-cols-3">
        {[
          ['Upcoming events', events.length],
          ['Seats available', totalSeats.toLocaleString('en-IN')],
          ['Sold out', soldOut],
        ].map(([label, value]) => (
          <div key={label} className="card p-5">
            <dt className="text-sm text-slate-500">{label}</dt>
            <dd className="mt-1 text-3xl font-extrabold text-slate-900">{value}</dd>
          </div>
        ))}
      </dl>

      <PlatformWalletPanel revenue={revenue} error={revenueError} />

      <FormError message={error} />

      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold tracking-wide text-slate-500 uppercase">
              <tr>
                <th scope="col" className="px-5 py-3">Event</th>
                <th scope="col" className="px-5 py-3">Code</th>
                <th scope="col" className="px-5 py-3">Category</th>
                <th scope="col" className="px-5 py-3">Starts</th>
                <th scope="col" className="px-5 py-3 text-right">Price</th>
                <th scope="col" className="px-5 py-3 text-right">Seats</th>
                <th scope="col" className="px-5 py-3 text-right">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-5 py-10 text-center text-slate-400">
                    Loading events...
                  </td>
                </tr>
              ) : events.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-10 text-center text-slate-500">
                    No upcoming events. Create the first one!
                  </td>
                </tr>
              ) : (
                events.map((event) => {
                  const style = CATEGORY_STYLES[event.category];
                  return (
                    <tr key={event.id} className="hover:bg-slate-50/60">
                      <td className="px-5 py-3 font-semibold text-slate-900">{event.name}</td>
                      <td className="px-5 py-3 font-mono text-xs text-slate-500">{event.code}</td>
                      <td className="px-5 py-3">
                        <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ${style.badge}`}>
                          {style.label}
                        </span>
                      </td>
                      <td className="px-5 py-3 whitespace-nowrap text-slate-600">{formatDateTime(event.startsAt)}</td>
                      <td className="px-5 py-3 text-right font-semibold">{formatPrice(event.price)}</td>
                      <td className={`px-5 py-3 text-right font-semibold ${event.seatsAvailable === 0 ? 'text-rose-600' : ''}`}>
                        {event.seatsAvailable}
                      </td>
                      <td className="px-5 py-3">
                        <div className="flex justify-end gap-1">
                          <IconButton label={`Edit ${event.name}`} onClick={() => setDialog({ kind: 'edit', event })}>
                            <PencilIcon />
                          </IconButton>
                          <IconButton
                            label={`Add seats to ${event.name}`}
                            onClick={() => setDialog({ kind: 'add-seats', event })}
                          >
                            <SeatIcon />
                          </IconButton>
                          <IconButton
                            label={`Delete ${event.name}`}
                            onClick={() => setDialog({ kind: 'delete', event })}
                            danger
                          >
                            <TrashIcon />
                          </IconButton>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {dialog?.kind === 'create' && (
        <EventFormDialog
          onCreate={(input) => act(() => eventsApi.create(input), `Event "${input.name}" created.`)}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.kind === 'edit' && (
        <EventFormDialog
          event={dialog.event}
          onUpdate={(id, changes) => act(() => eventsApi.update(id, changes), `Event "${changes.name}" updated.`)}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.kind === 'add-seats' && (
        <AddSeatsDialog
          event={dialog.event}
          onSubmit={(seats) =>
            act(() => eventsApi.addSeats(dialog.event.id, seats), `Added ${seats} seats to ${dialog.event.name}.`)
          }
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.kind === 'delete' && (
        <ConfirmDialog
          title="Delete this event?"
          confirmLabel="Yes, delete"
          cancelLabel="Keep event"
          onConfirm={() => act(() => eventsApi.remove(dialog.event.id), `Event "${dialog.event.name}" deleted.`)}
          onClose={() => setDialog(null)}
        >
          <p>
            <strong className="text-slate-900">{dialog.event.name}</strong> and all of its bookings will be permanently
            removed, and customers with confirmed bookings get their money back in their wallets. This can't be
            undone.
          </p>
        </ConfirmDialog>
      )}
    </div>
  );
}

function IconButton({
  label,
  onClick,
  danger = false,
  children,
}: {
  label: string;
  onClick: () => void;
  danger?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className={`rounded-lg p-2 text-base transition ${
        danger ? 'text-rose-500 hover:bg-rose-50' : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900'
      }`}
    >
      {children}
    </button>
  );
}
