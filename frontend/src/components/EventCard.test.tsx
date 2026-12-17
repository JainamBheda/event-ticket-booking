import { render as renderInDom, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { MemoryRouter } from 'react-router';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { makeEvent } from '../test/fixtures';
import { EventCard } from './EventCard';

const now = new Date('2030-01-01T12:00:00.000Z');

/** The card links to the event page, so it renders inside a router. */
const render = (card: ReactElement) => renderInDom(<MemoryRouter>{card}</MemoryRouter>);

describe('EventCard', () => {
  it('shows the event name, venue, price and seats left', () => {
    const event = makeEvent({ name: 'Rock Night', venue: 'Blue Frog', price: 1499, seatsAvailable: 42 });

    render(<EventCard event={event} now={now} onBook={vi.fn()} />);

    expect(screen.getByRole('heading', { name: 'Rock Night' })).toBeInTheDocument();
    expect(screen.getByText('Blue Frog')).toBeInTheDocument();
    expect(screen.getByText('₹1,499')).toBeInTheDocument();
    expect(screen.getByText('42 seats left')).toBeInTheDocument();
  });

  it('has an enabled Book button that hands the event to onBook', async () => {
    const event = makeEvent();
    const onBook = vi.fn();
    render(<EventCard event={event} now={now} onBook={onBook} />);

    const button = screen.getByRole('button', { name: /book now/i });
    await userEvent.click(button);

    expect(button).toBeEnabled();
    expect(onBook).toHaveBeenCalledWith(event);
  });

  it('disables the Book button when the event is sold out', () => {
    render(<EventCard event={makeEvent({ seatsAvailable: 0 })} now={now} onBook={vi.fn()} />);

    expect(screen.getByRole('button', { name: /book/i })).toBeDisabled();
    expect(screen.getByText('Sold out')).toBeInTheDocument();
  });

  it('disables the Book button once the event has started', () => {
    const started = makeEvent({ startsAt: '2030-01-01T11:00:00.000Z', seatsAvailable: 50 });

    render(<EventCard event={started} now={now} onBook={vi.fn()} />);

    expect(screen.getByRole('button', { name: /book/i })).toBeDisabled();
    expect(screen.getByText('Event started')).toBeInTheDocument();
  });

  it('shows the poster, the city, and links to the event page', () => {
    const event = makeEvent({
      id: 7,
      name: 'Rock Night',
      venue: 'MMRDA Grounds',
      city: 'Mumbai',
      imageUrl: 'https://cdn.example/poster.jpg',
    });

    render(<EventCard event={event} now={now} onBook={vi.fn()} />);

    expect(screen.getByRole('img', { name: 'Poster for Rock Night' })).toHaveAttribute('src', 'https://cdn.example/poster.jpg');
    expect(screen.getByText('MMRDA Grounds, Mumbai')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Rock Night' })).toHaveAttribute('href', '/events/7');
    expect(screen.getByRole('link', { name: 'Details for Rock Night' })).toHaveAttribute('href', '/events/7');
  });

  it('falls back to the category banner when there is no poster', () => {
    render(<EventCard event={makeEvent({ imageUrl: null })} now={now} onBook={vi.fn()} />);

    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    expect(screen.getByTestId('poster-fallback')).toBeInTheDocument();
  });
});
