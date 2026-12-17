import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { adminApi, authApi, bookingsApi, eventsApi, holdsApi, ticketsApi, walletApi } from './endpoints';

/** Records each request and answers with `body`. */
function stubFetch(body: unknown, status = 200) {
  const fetchMock = vi.fn().mockImplementation(
    async () =>
      new Response(status === 204 ? null : JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json' },
      }),
  );
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function lastCall(fetchMock: ReturnType<typeof vi.fn>) {
  const [url, init] = fetchMock.mock.calls.at(-1)!;
  return { url, method: init.method, body: init.body ? JSON.parse(init.body) : undefined };
}

describe('API endpoints', () => {
  beforeEach(() => vi.unstubAllGlobals());
  afterEach(() => vi.unstubAllGlobals());

  it('auth endpoints post credentials and unwrap the profile', async () => {
    const fetchMock = stubFetch({ token: 't', user: { id: 1 } });
    await authApi.register({ name: 'A', email: 'a@x.com', password: 'p' });
    expect(lastCall(fetchMock)).toEqual({
      url: '/api/auth/register',
      method: 'POST',
      body: { name: 'A', email: 'a@x.com', password: 'p' },
    });

    await authApi.login({ email: 'a@x.com', password: 'p' });
    expect(lastCall(fetchMock)).toMatchObject({ url: '/api/auth/login', method: 'POST' });

    stubFetch({ user: { id: 1, name: 'A' } });
    await expect(authApi.me()).resolves.toEqual({ id: 1, name: 'A' });
  });

  it('event endpoints use the documented paths and unwrap their payloads', async () => {
    let fetchMock = stubFetch({ events: [{ id: 1 }] });
    await expect(eventsApi.list()).resolves.toEqual([{ id: 1 }]);
    await eventsApi.search({ category: 'sports', name: '' });
    expect(lastCall(fetchMock).url).toBe('/api/events/search?category=sports');

    fetchMock = stubFetch({ event: { id: 9 } });
    const input = {
      code: 'C',
      name: 'N',
      venue: 'V',
      category: 'concert' as const,
      startsAt: '2030-01-01T00:00:00.000Z',
      ticketTypes: [{ name: 'General', price: 1, seatsAvailable: 2 }],
    };
    await expect(eventsApi.create(input)).resolves.toEqual({ id: 9 });
    expect(lastCall(fetchMock)).toMatchObject({ url: '/api/events', method: 'POST', body: input });

    await eventsApi.update(9, { name: 'New' });
    expect(lastCall(fetchMock)).toMatchObject({ url: '/api/events/9', method: 'PUT', body: { name: 'New' } });

    await eventsApi.addSeats(9, 50, 4);
    expect(lastCall(fetchMock)).toMatchObject({ url: '/api/events/9/add-seats', body: { seats: 50, ticketTypeId: 4 } });

    fetchMock = stubFetch(undefined, 204);
    await eventsApi.remove(9);
    expect(lastCall(fetchMock)).toMatchObject({ url: '/api/events/9', method: 'DELETE' });

    fetchMock = stubFetch({ hold: { id: 5 } });
    await expect(eventsApi.hold(9, 2, 7)).resolves.toEqual({ id: 5 });
    expect(lastCall(fetchMock)).toMatchObject({ url: '/api/events/9/hold', method: 'POST', body: { tickets: 2, ticketTypeId: 7 } });

    fetchMock = stubFetch({ booking: { id: 3 }, ticketEmailedTo: null });
    await expect(holdsApi.confirm(5)).resolves.toEqual({ booking: { id: 3 }, ticketEmailedTo: null });
    expect(lastCall(fetchMock)).toMatchObject({ url: '/api/holds/5/confirm', method: 'POST' });

    fetchMock = stubFetch(undefined, 204);
    await holdsApi.release(5);
    expect(lastCall(fetchMock)).toMatchObject({ url: '/api/holds/5', method: 'DELETE' });

    fetchMock = stubFetch({ booking: { id: 3 } });
    await expect(eventsApi.book(9, 2, 7)).resolves.toEqual({ id: 3 });
    expect(lastCall(fetchMock)).toMatchObject({ url: '/api/events/9/book', body: { tickets: 2, ticketTypeId: 7 } });
  });

  it('booking endpoints list and cancel the current user bookings', async () => {
    let fetchMock = stubFetch({ bookings: [{ id: 3 }] });
    await expect(bookingsApi.mine()).resolves.toEqual([{ id: 3 }]);
    expect(lastCall(fetchMock).url).toBe('/api/bookings/me');

    fetchMock = stubFetch({ booking: { id: 3, status: 'cancelled' }, refund: 2998 });
    await expect(bookingsApi.cancel(3)).resolves.toEqual({ booking: { id: 3, status: 'cancelled' }, refund: 2998 });
    expect(lastCall(fetchMock)).toMatchObject({ url: '/api/bookings/3/cancel', method: 'POST' });

    fetchMock = stubFetch({ sentTo: 'a@example.com', delivered: true });
    await expect(bookingsApi.emailTicket(3)).resolves.toEqual({ sentTo: 'a@example.com', delivered: true });
    expect(lastCall(fetchMock)).toMatchObject({ url: '/api/bookings/3/send-ticket', method: 'POST' });
  });

  it('downloads an e-ticket PDF and checks ticket codes', async () => {
    const pdfFetch = vi.fn().mockResolvedValue(new Response('%PDF-1.3', { status: 200 }));
    vi.stubGlobal('fetch', pdfFetch);
    const file = await bookingsApi.ticketPdf(3);
    expect(await file.text()).toBe('%PDF-1.3');
    expect(pdfFetch.mock.calls[0][0]).toBe('/api/bookings/3/ticket.pdf');
    expect(pdfFetch.mock.calls[0][1].headers).toMatchObject({ Accept: 'application/pdf' });

    const fetchMock = stubFetch({ ticket: { code: '3-AB' } });
    await expect(ticketsApi.check('3-AB')).resolves.toEqual({ code: '3-AB' });
    expect(lastCall(fetchMock).url).toBe('/api/tickets/3-AB');
  });

  it('wallet endpoints read the balance and add demo money', async () => {
    let fetchMock = stubFetch({ balance: 2000, transactions: [] });
    await expect(walletApi.get()).resolves.toEqual({ balance: 2000, transactions: [] });
    expect(lastCall(fetchMock).url).toBe('/api/wallet');

    fetchMock = stubFetch({ balance: 7000, transaction: { id: 1 } });
    await expect(walletApi.topUp(5000)).resolves.toEqual({ balance: 7000, transaction: { id: 1 } });
    expect(lastCall(fetchMock)).toMatchObject({ url: '/api/wallet/top-up', method: 'POST', body: { amount: 5000 } });
  });

  it('fetches one event and the cities with events', async () => {
    let fetchMock = stubFetch({ event: { id: 4 } });
    await expect(eventsApi.get(4)).resolves.toEqual({ id: 4 });
    expect(lastCall(fetchMock).url).toBe('/api/events/4');

    fetchMock = stubFetch({ cities: [{ city: 'Pune', events: 2 }] });
    await expect(eventsApi.cities()).resolves.toEqual([{ city: 'Pune', events: 2 }]);
    expect(lastCall(fetchMock).url).toBe('/api/events/cities');
  });

  it('the admin revenue endpoint returns the platform totals', async () => {
    const fetchMock = stubFetch({ collected: 1500, refunded: 500, balance: 1000, transactions: [] });
    await expect(adminApi.revenue()).resolves.toMatchObject({ collected: 1500, balance: 1000 });
    expect(lastCall(fetchMock).url).toBe('/api/admin/revenue');
  });

  it('the admin CSV export is downloaded as a file', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('Transaction ID\r\n', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    const file = await adminApi.revenueCsv();

    expect(await file.text()).toBe('Transaction ID\r\n');
    expect(fetchMock.mock.calls[0][0]).toBe('/api/admin/revenue.csv');
    expect(fetchMock.mock.calls[0][1].headers).toMatchObject({ Accept: 'text/csv' });
  });
});
