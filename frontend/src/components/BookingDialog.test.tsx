import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '../api/client';
import type { EventItem } from '../api/types';
import { makeEvent, makeHold } from '../test/fixtures';
import { BookingDialog } from './BookingDialog';

function renderDialog(
  event: EventItem,
  {
    walletBalance = 100_000 as number | null,
    onHold = vi.fn((tickets: number, ticketTypeId: number) =>
      Promise.resolve(
        makeHold(event, {
          tickets,
          ticketType: { id: ticketTypeId, name: event.ticketTypes.find((t) => t.id === ticketTypeId)!.name },
          unitPrice: event.ticketTypes.find((t) => t.id === ticketTypeId)!.price,
        }),
      ),
    ),
    onPay = vi.fn().mockResolvedValue(undefined),
    onRelease = vi.fn(),
    onClose = vi.fn(),
  } = {},
) {
  render(
    <MemoryRouter>
      <BookingDialog
        event={event}
        walletBalance={walletBalance}
        onHold={onHold}
        onPay={onPay}
        onRelease={onRelease}
        onClose={onClose}
      />
    </MemoryRouter>,
  );
  return { onHold, onPay, onRelease, onClose };
}

function setup(seatsAvailable = 10, options: Parameters<typeof renderDialog>[1] = {}) {
  const event = makeEvent({ name: 'Rock Night', price: 1499, seatsAvailable });
  return { event, ...renderDialog(event, options) };
}

const continueButton = () => screen.getByRole('button', { name: /continue to payment/i });

describe('BookingDialog', () => {
  describe('step 1: choosing tickets', () => {
    it('starts with one ticket and shows its price as the total', () => {
      setup();

      expect(screen.getByRole('dialog', { name: /rock night/i })).toBeInTheDocument();
      expect(screen.getByLabelText(/number of tickets/i)).toHaveValue(1);
      expect(screen.getByTestId('booking-total')).toHaveTextContent('₹1,499');
    });

    it('updates the total as tickets are added', async () => {
      setup();

      await userEvent.click(screen.getByRole('button', { name: /add a ticket/i }));

      expect(screen.getByLabelText(/number of tickets/i)).toHaveValue(2);
      expect(screen.getByTestId('booking-total')).toHaveTextContent('₹2,998');
    });

    it('never goes above the seats available or below one ticket', async () => {
      setup(3);
      const add = screen.getByRole('button', { name: /add a ticket/i });
      const remove = screen.getByRole('button', { name: /remove a ticket/i });

      expect(remove).toBeDisabled();
      for (let i = 0; i < 5; i += 1) await userEvent.click(add);

      expect(screen.getByLabelText(/number of tickets/i)).toHaveValue(3);
      expect(add).toBeDisabled();
    });

    it('flags a typed ticket count that is out of range and blocks continuing', async () => {
      setup(3);
      const input = screen.getByLabelText(/number of tickets/i);

      await userEvent.clear(input);
      await userEvent.type(input, '7');

      expect(screen.getByText(/only 3 seats are available/i)).toBeInTheDocument();
      expect(continueButton()).toBeDisabled();
    });

    it('allows at most 10 tickets in one booking', async () => {
      setup(50);
      const input = screen.getByLabelText(/number of tickets/i);

      await userEvent.clear(input);
      await userEvent.type(input, '11');

      expect(screen.getByText(/at most 10 tickets at a time/i)).toBeInTheDocument();
      expect(continueButton()).toBeDisabled();
      await userEvent.clear(input);
      await userEvent.type(input, '10');
      expect(screen.getByRole('button', { name: /add a ticket/i })).toBeDisabled();
    });

    it('shows the wallet balance and what is left after paying', () => {
      setup(10, { walletBalance: 5000 });

      expect(screen.getByTestId('wallet-balance-before')).toHaveTextContent('₹5,000');
      expect(screen.getByTestId('wallet-balance-after')).toHaveTextContent('₹3,501');
      expect(continueButton()).toBeEnabled();
    });

    it('blocks paying more than the wallet holds and links to the wallet', async () => {
      setup(10, { walletBalance: 2000 });

      await userEvent.click(screen.getByRole('button', { name: /add a ticket/i }));

      expect(continueButton()).toBeDisabled();
      expect(screen.getByText(/add ₹998 more to your wallet/i)).toBeInTheDocument();
      expect(screen.getByRole('link', { name: /add money/i })).toHaveAttribute('href', '/wallet');
    });

    it('lets the server decide while the balance is still unknown', () => {
      setup(10, { walletBalance: null });

      expect(screen.queryByTestId('wallet-balance-before')).not.toBeInTheDocument();
      expect(continueButton()).toBeEnabled();
    });

    it('shows the server error if the seats cannot be held', async () => {
      const onHold = vi
        .fn()
        .mockRejectedValue(new ApiError(409, 'INSUFFICIENT_SEATS', 'Not enough seats: only 1 seat is available'));
      setup(10, { onHold });

      await userEvent.click(continueButton());

      expect(await screen.findByRole('alert')).toHaveTextContent('only 1 seat is available');
      expect(continueButton()).toBeInTheDocument();
    });
  });

  describe('step 2: paying for held seats', () => {
    it('holds the chosen seats, counts down and pays', async () => {
      const { event, onHold, onPay } = setup();
      await userEvent.click(screen.getByRole('button', { name: /add a ticket/i }));

      await userEvent.click(continueButton());

      expect(onHold).toHaveBeenCalledWith(2, event.ticketTypes[0].id);
      expect(await screen.findByRole('timer', { name: /time left to pay/i })).toHaveTextContent(/^(10:00|9:5\d)$/);
      expect(screen.getByText(/your seats are held/i)).toBeInTheDocument();
      expect(screen.getByTestId('booking-total')).toHaveTextContent('₹2,998');

      await userEvent.click(screen.getByRole('button', { name: /pay ₹2,998 & confirm booking/i }));
      expect(onPay).toHaveBeenCalledWith(expect.objectContaining({ tickets: 2 }));
    });

    it('gives the seats back when the customer changes their tickets', async () => {
      const { onRelease } = setup();
      await userEvent.click(continueButton());

      await userEvent.click(await screen.findByRole('button', { name: /change tickets/i }));

      expect(onRelease).toHaveBeenCalledTimes(1);
      expect(screen.getByLabelText(/number of tickets/i)).toBeInTheDocument();
    });

    it('gives the seats back when the dialog is closed before paying', async () => {
      const { onRelease, onClose } = setup();
      await userEvent.click(continueButton());
      await screen.findByRole('timer');

      await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: /close/i }));

      expect(onRelease).toHaveBeenCalledTimes(1);
      expect(onClose).toHaveBeenCalled();
    });

    it('goes back to choosing when the hold runs out', async () => {
      const event = makeEvent({ name: 'Rock Night' });
      const expired = makeHold(event, { createdAt: '2030-01-01T10:00:00.000Z', expiresAt: '2030-01-01T10:00:00.000Z' });
      const { onRelease } = renderDialog(event, { onHold: vi.fn().mockResolvedValue(expired) });

      await userEvent.click(continueButton());

      expect(await screen.findByRole('alert')).toHaveTextContent(/held for 10 minutes and have been released/i);
      expect(onRelease).toHaveBeenCalledWith(expired);
      expect(screen.queryByRole('timer')).not.toBeInTheDocument();
    });

    it('keeps the hold and shows the error when payment fails', async () => {
      const onPay = vi.fn().mockRejectedValue(new ApiError(402, 'INSUFFICIENT_FUNDS', 'Not enough money in your wallet'));
      setup(10, { onPay });
      await userEvent.click(continueButton());

      await userEvent.click(await screen.findByRole('button', { name: /pay/i }));

      expect(await screen.findByRole('alert')).toHaveTextContent('Not enough money');
      expect(screen.getByRole('timer')).toBeInTheDocument();
    });

    it('starts again when the server says the hold has expired', async () => {
      const onPay = vi.fn().mockRejectedValue(new ApiError(409, 'HOLD_EXPIRED', 'Your seats were released'));
      setup(10, { onPay });
      await userEvent.click(continueButton());

      await userEvent.click(await screen.findByRole('button', { name: /pay/i }));

      expect(await screen.findByRole('alert')).toHaveTextContent('Your seats were released');
      expect(continueButton()).toBeInTheDocument();
    });
  });

  describe('ticket types', () => {
    const tiers = makeEvent({
      name: 'Arena Show',
      price: 500,
      seatsAvailable: 32,
      ticketTypes: [
        { id: 1, name: 'Silver', price: 500, seatsAvailable: 0 },
        { id: 2, name: 'Gold', price: 1200, seatsAvailable: 30 },
        { id: 3, name: 'Diamond', price: 4000, seatsAvailable: 2 },
      ],
    });

    it('starts on the first type with seats, with sold-out types disabled', () => {
      renderDialog(tiers);

      expect(screen.getByRole('radio', { name: /silver/i })).toBeDisabled();
      expect(screen.getByRole('radio', { name: /gold/i })).toBeChecked();
      expect(screen.getByTestId('booking-total')).toHaveTextContent('₹1,200');
    });

    it('prices the chosen type, keeps the count within its seats and holds it', async () => {
      const { onHold } = renderDialog(tiers);
      const add = screen.getByRole('button', { name: /add a ticket/i });
      for (let i = 0; i < 3; i += 1) await userEvent.click(add);

      await userEvent.click(screen.getByRole('radio', { name: /diamond/i }));

      expect(screen.getByLabelText(/number of tickets/i)).toHaveValue(2);
      expect(screen.getByTestId('booking-total')).toHaveTextContent('₹8,000');
      await userEvent.click(continueButton());
      expect(onHold).toHaveBeenCalledWith(2, 3);
      expect(await screen.findByText(/2 x diamond tickets/i)).toBeInTheDocument();
    });
  });
});
