export interface FetchResult {
  url: string;
  finalUrl: string;
  status: number;
  ok: boolean;
  headers: Record<string, string>;
  body: string;
  ms: number;
  bytes: number;
  redirects: string[];
  error?: string;
}

export interface FetchOptions {
  userAgent?: string;
  timeoutMs?: number;
  maxBytes?: number;
  maxRedirects?: number;
}

export const DEFAULT_UA = "Mozilla/5.0 (compatible; CrawlsightBot/0.1; +https://github.com/Crynge/crawlsight)";

/** GET a URL, following redirects by hand so we can report them, with a timeout and a size cap. */
export async function fetchText(url: string, opts: FetchOptions = {}): Promise<FetchResult> {
  const started = Date.now();
  const redirects: string[] = [];
  let current = url;
  const maxRedirects = opts.maxRedirects ?? 5;
  for (let hop = 0; hop <= maxRedirects; hop++) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), opts.timeoutMs ?? 15000);
    try {
      const res = await fetch(current, {
        redirect: "manual",
        signal: ctrl.signal,
        headers: { "user-agent": opts.userAgent ?? DEFAULT_UA, accept: "text/html,application/xhtml+xml,text/plain,application/xml;q=0.9,*/*;q=0.8" },
      });
      const headers: Record<string, string> = {};
      res.headers.forEach((v, k) => (headers[k.toLowerCase()] = v));
      if (res.status >= 300 && res.status < 400 && headers.location) {
        redirects.push(current);
        current = new URL(headers.location, current).toString();
        await res.body?.cancel();
        continue;
      }
      const body = await readCapped(res, opts.maxBytes ?? 5_000_000);
      return { url, finalUrl: current, status: res.status, ok: res.ok, headers, body, ms: Date.now() - started, bytes: Buffer.byteLength(body), redirects };
    } catch (e) {
      const msg = (e as Error).name === "AbortError" ? "timed out" : (e as Error).message;
      return { url, finalUrl: current, status: 0, ok: false, headers: {}, body: "", ms: Date.now() - started, bytes: 0, redirects, error: msg };
    } finally {
      clearTimeout(timer);
    }
  }
  return { url, finalUrl: current, status: 0, ok: false, headers: {}, body: "", ms: Date.now() - started, bytes: 0, redirects, error: "too many redirects" };
}

async function readCapped(res: Response, maxBytes: number): Promise<string> {
  if (!res.body) return "";
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      break;
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks).toString("utf8");
}
