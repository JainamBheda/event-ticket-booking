import { useCallback } from 'react';
import { eventsApi } from '../api/endpoints';
import type { EventItem } from '../api/types';
import { useToast } from '../components/Toast';
import { formatPrice } from '../lib/format';
import { useWallet } from '../wallet/WalletContext';

/**
 * Books tickets for an event, confirms with a toast and refreshes the wallet balance.
 * Rejects with the API error (e.g. not enough seats or money) so the booking dialog can show it.
 */
export function useBookTickets(onBooked?: () => void) {
  const toast = useToast();
  const { refresh: refreshWallet } = useWallet();

  return useCallback(
    async (event: EventItem, tickets: number, ticketTypeId?: number) => {
      const booking = await eventsApi.book(event.id, tickets, ticketTypeId);
      const kind = event.ticketTypes.length > 1 && booking.ticketType ? `${booking.ticketType.name} ` : '';
      const booked = `Booked ${tickets} ${kind}ticket${tickets === 1 ? '' : 's'} for ${event.name}.`;
      toast.success(
        booking.totalPrice > 0
          ? `${booked} ${formatPrice(booking.totalPrice)} paid from your wallet.`
          : `${booked} Enjoy the show!`,
      );
      void refreshWallet();
      onBooked?.();
    },
    [toast, refreshWallet, onBooked],
  );
}
