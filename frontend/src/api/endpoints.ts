import { apiDownload, apiRequest } from './client';
import type {
  AuthResponse,
  Booking,
  CancelBookingResponse,
  CityCount,
  EventFilters,
  EventInput,
  EventItem,
  EventUpdate,
  Revenue,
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

export const bookingsApi = {
  mine: () => apiRequest<{ bookings: Booking[] }>('/bookings/me').then((r) => r.bookings),
  cancel: (id: number) => apiRequest<CancelBookingResponse>(`/bookings/${id}/cancel`, { method: 'POST' }),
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
