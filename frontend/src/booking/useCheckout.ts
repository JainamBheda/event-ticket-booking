import { useMemo } from 'react';
import { eventsApi, holdsApi } from '../api/endpoints';
import type { EventItem, SeatHold } from '../api/types';
import { useToast } from '../components/Toast';
import { formatPrice } from '../lib/format';
import { useWallet } from '../wallet/WalletContext';

export interface Checkout {
  /** Step 1: keeps the chosen seats for a few minutes. Rejects with the API error (e.g. not enough seats). */
  hold: (event: EventItem, tickets: number, ticketTypeId: number) => Promise<SeatHold>;
  /** Step 2: pays for the held seats, confirms with a toast and refreshes the wallet balance. */
  pay: (event: EventItem, hold: SeatHold) => Promise<void>;
  /** Gives the held seats back (the customer changed their mind). Best effort: holds also expire by themselves. */
  release: (hold: SeatHold) => void;
}

/** The two-step checkout used by the booking dialog. `onBooked` runs after a successful payment. */
export function useCheckout(onBooked?: () => void): Checkout {
  const toast = useToast();
  const { refresh: refreshWallet } = useWallet();

  return useMemo(
    () => ({
      hold: (event, tickets, ticketTypeId) => eventsApi.hold(event.id, tickets, ticketTypeId),
      pay: async (event, hold) => {
        const { booking, ticketEmailedTo } = await holdsApi.confirm(hold.id);
        const kind = event.ticketTypes.length > 1 ? `${hold.ticketType.name} ` : '';
        const count = booking.tickets;
        const booked = `Booked ${count} ${kind}ticket${count === 1 ? '' : 's'} for ${event.name}.`;
        const paid = booking.totalPrice > 0 ? ` ${formatPrice(booking.totalPrice)} paid from your wallet.` : '';
        const ticket = ticketEmailedTo
          ? ` Your e-ticket is on its way to ${ticketEmailedTo}.`
          : ' Download your e-ticket from My bookings.';
        toast.success(`${booked}${paid}${ticket}`);
        void refreshWallet();
        onBooked?.();
      },
      release: (hold) => {
        holdsApi.release(hold.id).catch(() => undefined);
      },
    }),
    [toast, refreshWallet, onBooked],
  );
}
