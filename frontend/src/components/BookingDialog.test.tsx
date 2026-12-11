import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '../api/client';
import { makeEvent } from '../test/fixtures';
import { BookingDialog } from './BookingDialog';

function setup(seatsAvailable = 10, onConfirm = vi.fn().mockResolvedValue(undefined)) {
  const event = makeEvent({ name: 'Rock Night', price: 1499, seatsAvailable });
  render(<BookingDialog event={event} onConfirm={onConfirm} onClose={vi.fn()} />);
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
    const { onConfirm } = setup();

    await userEvent.click(screen.getByRole('button', { name: /add a ticket/i }));
    await userEvent.click(screen.getByRole('button', { name: /confirm booking/i }));

    expect(onConfirm).toHaveBeenCalledWith(2);
  });

  it('shows the server error if the booking fails', async () => {
    const onConfirm = vi
      .fn()
      .mockRejectedValue(new ApiError(409, 'INSUFFICIENT_SEATS', 'Not enough seats: only 1 seat is available'));
    setup(10, onConfirm);

    await userEvent.click(screen.getByRole('button', { name: /confirm booking/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent('only 1 seat is available');
  });
});
