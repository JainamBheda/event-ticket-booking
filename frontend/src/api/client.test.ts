import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, apiRequest, setUnauthorizedHandler, tokenStorage } from './client';

function mockFetch(status: number, body?: unknown) {
  const fetchMock = vi.fn().mockResolvedValue(
    new Response(body === undefined ? null : JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    }),
  );
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

describe('apiRequest', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    setUnauthorizedHandler(undefined);
  });

  it('sends JSON and the stored bearer token, and returns the parsed body', async () => {
    tokenStorage.set('abc.def.ghi');
    const fetchMock = mockFetch(200, { ok: true });

    const result = await apiRequest('/events/1/book', { method: 'POST', body: { tickets: 2 } });

    expect(result).toEqual({ ok: true });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/events/1/book');
    expect(init.method).toBe('POST');
    expect(init.body).toBe(JSON.stringify({ tickets: 2 }));
    expect(init.headers).toMatchObject({
      Authorization: 'Bearer abc.def.ghi',
      'Content-Type': 'application/json',
    });
  });

  it('adds non-empty query parameters to the URL', async () => {
    const fetchMock = mockFetch(200, { events: [] });

    await apiRequest('/events/search', { query: { name: 'rock', venue: '', minPrice: 10 } });

    expect(fetchMock.mock.calls[0][0]).toBe('/api/events/search?name=rock&minPrice=10');
  });

  it('throws an ApiError carrying the server message and code', async () => {
    mockFetch(409, { error: { code: 'SOLD_OUT', message: 'This event is sold out' } });

    const error = await apiRequest('/events/1/book', { method: 'POST' }).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 409, code: 'SOLD_OUT', message: 'This event is sold out' });
  });

  it('returns undefined for 204 No Content', async () => {
    mockFetch(204);

    await expect(apiRequest('/events/1', { method: 'DELETE' })).resolves.toBeUndefined();
  });

  it('reports a friendly error when the server cannot be reached', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));

    await expect(apiRequest('/events')).rejects.toMatchObject({ code: 'NETWORK_ERROR' });
  });

  it('notifies the app when a logged-in request is rejected as unauthorised', async () => {
    tokenStorage.set('expired');
    const onUnauthorized = vi.fn();
    setUnauthorizedHandler(onUnauthorized);
    mockFetch(401, { error: { code: 'INVALID_TOKEN', message: 'Session expired' } });

    await apiRequest('/events').catch(() => undefined);

    expect(onUnauthorized).toHaveBeenCalledOnce();
  });
});
