import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '../api/client';
import { makeEvent } from '../test/fixtures';
import { BookingDialog } from './BookingDialog';

function setup(
  seatsAvailable = 10,
  onConfirm = vi.fn().mockResolvedValue(undefined),
  walletBalance: number | null = 100_000,
) {
  const event = makeEvent({ name: 'Rock Night', price: 1499, seatsAvailable });
  render(
    <MemoryRouter>
      <BookingDialog event={event} walletBalance={walletBalance} onConfirm={onConfirm} onClose={vi.fn()} />
    </MemoryRouter>,
  );
  return { event, onConfirm };
}

describe('BookingDialog', () => {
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

  it('flags a typed ticket count that is out of range and blocks confirming', async () => {
    setup(3);
    const input = screen.getByLabelText(/number of tickets/i);

    await userEvent.clear(input);
    await userEvent.type(input, '7');

    expect(screen.getByText(/only 3 seats are available/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /confirm booking/i })).toBeDisabled();
  });

  it('confirms the chosen number of tickets', async () => {
    const { event, onConfirm } = setup();

    await userEvent.click(screen.getByRole('button', { name: /add a ticket/i }));
    await userEvent.click(screen.getByRole('button', { name: /confirm booking/i }));

    expect(onConfirm).toHaveBeenCalledWith(2, event.ticketTypes[0].id);
  });

  it('shows the server error if the booking fails', async () => {
    const onConfirm = vi
      .fn()
      .mockRejectedValue(new ApiError(409, 'INSUFFICIENT_SEATS', 'Not enough seats: only 1 seat is available'));
    setup(10, onConfirm);

    await userEvent.click(screen.getByRole('button', { name: /confirm booking/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent('only 1 seat is available');
  });

  it('shows the wallet balance and what is left after paying', () => {
    setup(10, undefined, 5000);

    expect(screen.getByTestId('wallet-balance-before')).toHaveTextContent('₹5,000');
    expect(screen.getByTestId('wallet-balance-after')).toHaveTextContent('₹3,501');
    expect(screen.getByRole('button', { name: /pay ₹1,499 & confirm booking/i })).toBeEnabled();
  });

  it('blocks paying more than the wallet holds and links to the wallet', async () => {
    setup(10, undefined, 2000);

    await userEvent.click(screen.getByRole('button', { name: /add a ticket/i }));

    expect(screen.getByRole('button', { name: /confirm booking/i })).toBeDisabled();
    expect(screen.getByText(/add ₹998 more to your wallet/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /add money/i })).toHaveAttribute('href', '/wallet');
  });

  it('lets the server decide while the balance is still unknown', () => {
    setup(10, undefined, null);

    expect(screen.queryByTestId('wallet-balance-before')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /confirm booking/i })).toBeEnabled();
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

    function renderTiers(onConfirm = vi.fn().mockResolvedValue(undefined)) {
      render(
        <MemoryRouter>
          <BookingDialog event={tiers} walletBalance={100_000} onConfirm={onConfirm} onClose={vi.fn()} />
        </MemoryRouter>,
      );
      return onConfirm;
    }

    it('starts on the first type with seats, with sold-out types disabled', () => {
      renderTiers();

      expect(screen.getByRole('radio', { name: /silver/i })).toBeDisabled();
      expect(screen.getByRole('radio', { name: /gold/i })).toBeChecked();
      expect(screen.getByTestId('booking-total')).toHaveTextContent('₹1,200');
    });

    it("prices the chosen type, keeps the count within its seats and books it", async () => {
      const onConfirm = renderTiers();
      const add = screen.getByRole('button', { name: /add a ticket/i });
      for (let i = 0; i < 3; i += 1) await userEvent.click(add);

      await userEvent.click(screen.getByRole('radio', { name: /diamond/i }));

      expect(screen.getByLabelText(/number of tickets/i)).toHaveValue(2);
      expect(screen.getByTestId('booking-total')).toHaveTextContent('₹8,000');
      await userEvent.click(screen.getByRole('button', { name: /confirm booking/i }));
      expect(onConfirm).toHaveBeenCalledWith(2, 3);
    });
  });

  it('allows at most 10 tickets in one booking', async () => {
    setup(50);
    const input = screen.getByLabelText(/number of tickets/i);

    await userEvent.clear(input);
    await userEvent.type(input, '11');

    expect(screen.getByText(/at most 10 tickets at a time/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /confirm booking/i })).toBeDisabled();
    await userEvent.clear(input);
    await userEvent.type(input, '10');
    expect(screen.getByRole('button', { name: /add a ticket/i })).toBeDisabled();
  });
});
