import { apiDownload, apiRequest } from './client';
import type {
  AuthResponse,
  Booking,
  CancelBookingResponse,
  CityCount,
  ConfirmedBooking,
  EventFilters,
  EventInput,
  EventItem,
  EventUpdate,
  Revenue,
  SeatHold,
  TicketCheck,
  TopUpResponse,
  User,
  Wallet,
} from './types';

export const authApi = {
  register: (input: { name: string; email: string; password: string }) =>
    apiRequest<AuthResponse>('/auth/register', { method: 'POST', body: input }),
  login: (input: { email: string; password: string }) =>
    apiRequest<AuthResponse>('/auth/login', { method: 'POST', body: input }),
  me: () => apiRequest<{ user: User }>('/auth/me').then((response) => response.user),
};

export const eventsApi = {
  list: () => apiRequest<{ events: EventItem[] }>('/events').then((r) => r.events),
  get: (id: number) => apiRequest<{ event: EventItem }>(`/events/${id}`).then((r) => r.event),
  cities: () => apiRequest<{ cities: CityCount[] }>('/events/cities').then((r) => r.cities),
  search: (filters: EventFilters) =>
    apiRequest<{ events: EventItem[] }>('/events/search', { query: { ...filters } }).then((r) => r.events),
  create: (input: EventInput) =>
    apiRequest<{ event: EventItem }>('/events', { method: 'POST', body: input }).then((r) => r.event),
  update: (id: number, changes: EventUpdate) =>
    apiRequest<{ event: EventItem }>(`/events/${id}`, { method: 'PUT', body: changes }).then((r) => r.event),
  remove: (id: number) => apiRequest<void>(`/events/${id}`, { method: 'DELETE' }),
  /** Step 1 of checkout: keeps the seats for a few minutes while the user pays (see holdsApi). */
  hold: (id: number, tickets: number, ticketTypeId?: number) =>
    apiRequest<{ hold: SeatHold }>(`/events/${id}/hold`, { method: 'POST', body: { tickets, ticketTypeId } }).then(
      (r) => r.hold,
    ),
  /** Holds and pays in one go. */
  book: (id: number, tickets: number, ticketTypeId?: number) =>
    apiRequest<{ booking: Booking }>(`/events/${id}/book`, { method: 'POST', body: { tickets, ticketTypeId } }).then(
      (r) => r.booking,
    ),
  addSeats: (id: number, seats: number, ticketTypeId?: number) =>
    apiRequest<{ event: EventItem }>(`/events/${id}/add-seats`, {
      method: 'POST',
      body: { seats, ticketTypeId },
    }).then((r) => r.event),
};

/** Step 2 of checkout: pay for held seats, or give them back. */
export const holdsApi = {
  confirm: (id: number) => apiRequest<ConfirmedBooking>(`/holds/${id}/confirm`, { method: 'POST' }),
  release: (id: number) => apiRequest<void>(`/holds/${id}`, { method: 'DELETE' }),
};

export const bookingsApi = {
  mine: () => apiRequest<{ bookings: Booking[] }>('/bookings/me').then((r) => r.bookings),
  cancel: (id: number) => apiRequest<CancelBookingResponse>(`/bookings/${id}/cancel`, { method: 'POST' }),
  /** The booking's e-ticket as a PDF file. */
  ticketPdf: (id: number) => apiDownload(`/bookings/${id}/ticket.pdf`, 'application/pdf'),
  /** Emails the e-ticket to the account's address. */
  emailTicket: (id: number) =>
    apiRequest<{ sentTo: string; delivered: boolean }>(`/bookings/${id}/send-ticket`, { method: 'POST' }),
};

/** Public: checks a ticket code, as the QR code on a ticket does. */
export const ticketsApi = {
  check: (code: string) =>
    apiRequest<{ ticket: TicketCheck }>(`/tickets/${encodeURIComponent(code)}`).then((r) => r.ticket),
};

/** The logged-in user's demo wallet. Amounts are in rupees. */
export const walletApi = {
  get: () => apiRequest<Wallet>('/wallet'),
  topUp: (amount: number) => apiRequest<TopUpResponse>('/wallet/top-up', { method: 'POST', body: { amount } }),
};

export const adminApi = {
  revenue: () => apiRequest<Revenue>('/admin/revenue'),
  /** Every payment and refund (not only the recent ones in `revenue`) as a CSV file. */
  revenueCsv: () => apiDownload('/admin/revenue.csv', 'text/csv'),
};
