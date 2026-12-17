/** How the importer introduces itself to sites: an honest crawler name, matched against robots.txt. */
export const IMPORTER_AGENT_TOKEN = 'TicketNestDemoBot';
export const IMPORTER_USER_AGENT = `${IMPORTER_AGENT_TOKEN}/1.0 (educational demo; low-volume)`;

const TIMEOUT_MS = 15_000;

/** A page that answered with an error status. */
export class FetchError extends Error {
  constructor(
    public readonly status: number,
    url: string,
  ) {
    super(`GET ${url} answered ${status}`);
    this.name = 'FetchError';
  }
}

/** Fetches a page as text, or throws (FetchError for an error status). */
export type FetchText = (url: string) => Promise<string>;

export const fetchText: FetchText = async (url) => {
  const response = await fetch(url, {
    headers: { 'User-Agent': IMPORTER_USER_AGENT, Accept: 'text/html,text/plain;q=0.9,*/*;q=0.5' },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) throw new FetchError(response.status, url);
  return response.text();
};
