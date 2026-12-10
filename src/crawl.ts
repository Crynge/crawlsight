import { fetchText, DEFAULT_UA, type FetchResult } from "./fetcher.js";
import { parseRobots, checkAiBots, isAllowed, type Robots } from "./robots.js";
import { parseLlmsTxt, linksIn } from "./llmstxt.js";
import { parseSitemap } from "./sitemap.js";
import { analyzeHtml } from "./page.js";
import { scoreAudit, type Score } from "./score.js";
import type { AuditData, PageResult } from "./types.js";

export interface AuditOptions {
  maxPages?: number;
  concurrency?: number;
  userAgent?: string;
  timeoutMs?: number;
  /** Check links listed in llms.txt (up to this many). 0 turns it off. */
  checkLlmsLinks?: number;
  /** Follow robots.txt rules for our own user agent. On by default. */
  respectRobots?: boolean;
  onPage?: (page: PageResult) => void;
}

export interface AuditReport extends AuditData {
  score: Score;
}

const SKIP_EXT = /\.(png|jpe?g|gif|webp|avif|svg|ico|pdf|zip|gz|mp4|mp3|webm|woff2?|ttf|css|js|json|xml|txt)$/i;

export function normaliseUrl(input: string): URL {
  const u = new URL(/^https?:\/\//i.test(input) ? input : `https://${input}`);
  u.hash = "";
  return u;
}

async function mapLimit<T>(items: T[], limit: number, fn: (t: T) => Promise<void>): Promise<void> {
  let i = 0;
  const workers = Array.from({ length: Math.max(1, Math.min(limit, items.length)) }, async () => {
    while (i < items.length) await fn(items[i++]);
  });
  await Promise.all(workers);
}

function isHtml(r: FetchResult): boolean {
  const ct = r.headers["content-type"] ?? "";
  return ct.includes("html") || (!ct && /^\s*<(!doctype|html)/i.test(r.body));
}

export async function audit(input: string, opts: AuditOptions = {}): Promise<AuditReport> {
  const started = Date.now();
  const start = normaliseUrl(input);
  const origin = start.origin;
  const ua = opts.userAgent ?? DEFAULT_UA;
  const fopts = { userAgent: ua, timeoutMs: opts.timeoutMs ?? 15000 };
  const maxPages = opts.maxPages ?? 25;
  const respect = opts.respectRobots ?? true;

  // robots.txt, llms.txt and the sitemap first: they shape the crawl.
  const [robotsRes, llmsRes, llmsFullRes] = await Promise.all([
    fetchText(`${origin}/robots.txt`, fopts),
    fetchText(`${origin}/llms.txt`, fopts),
    fetchText(`${origin}/llms-full.txt`, { ...fopts, maxBytes: 4096 }),
  ]);
  const robots: Robots | null = robotsRes.ok && !isHtml(robotsRes) ? parseRobots(robotsRes.body) : null;

  const llmsOk = llmsRes.ok && !isHtml(llmsRes) && llmsRes.body.trim().length > 0;
  const parsed = llmsOk ? parseLlmsTxt(llmsRes.body) : { valid: false, sections: [], links: 0, issues: [] };
  const llms: AuditData["llms"] = { ...parsed, present: llmsOk, brokenLinks: [], fullPresent: llmsFullRes.ok && !isHtml(llmsFullRes) };
  const linkBudget = opts.checkLlmsLinks ?? 10;
  if (llmsOk && linkBudget > 0) {
    const targets = linksIn(llmsRes.body)
      .map((l) => { try { return new URL(l, origin).toString(); } catch { return null; } })
      .filter((l): l is string => !!l)
      .slice(0, linkBudget);
    llms.checkedLinks = targets.length;
    await mapLimit(targets, 4, async (t) => {
      const r = await fetchText(t, { ...fopts, maxBytes: 2048 });
      if (!r.ok) llms.brokenLinks.push(t);
    });
  }

  const sitemapUrls: string[] = [];
  const sitemapErrors: string[] = [];
  const candidates = robots?.sitemaps.length ? robots.sitemaps.slice(0, 3) : [`${origin}/sitemap.xml`];
  let sitemapSource: string | undefined;
  for (const sm of candidates) {
    const r = await fetchText(sm, fopts);
    if (!r.ok) {
      if (robots?.sitemaps.length) sitemapErrors.push(`${sm} returned ${r.status || r.error}`);
      continue;
    }
    const s = parseSitemap(r.body);
    sitemapSource ??= sm;
    sitemapUrls.push(...s.urls.map((u) => u.loc));
    for (const child of s.sitemaps.slice(0, 3)) {
      const c = await fetchText(child, fopts);
      if (c.ok) sitemapUrls.push(...parseSitemap(c.body).urls.map((u) => u.loc));
      else sitemapErrors.push(`${child} returned ${c.status || c.error}`);
    }
  }

  // Breadth-first crawl of same-origin HTML pages, seeded with the start URL and the sitemap.
  const seen = new Set<string>();
  const queue: string[] = [];
  const skipped: AuditData["skipped"] = [];
  const enqueue = (u: string) => {
    let url: URL;
    try { url = new URL(u, origin); } catch { return; }
    url.hash = "";
    if (url.origin !== origin || SKIP_EXT.test(url.pathname)) return;
    const key = url.toString();
    if (seen.has(key)) return;
    seen.add(key);
    if (respect && robots && !isAllowed(robots, "CrawlsightBot", url.pathname + url.search).allowed) {
      skipped.push({ url: key, reason: "disallowed by robots.txt" });
      return;
    }
    queue.push(key);
  };
  enqueue(start.toString());
  for (const u of sitemapUrls) enqueue(u);

  const pages: PageResult[] = [];
  while (queue.length && pages.length < maxPages) {
    const batch = queue.splice(0, Math.min(maxPages - pages.length, opts.concurrency ?? 4));
    await mapLimit(batch, batch.length, async (url) => {
      const r = await fetchText(url, fopts);
      const xr = r.headers["x-robots-tag"];
      const page: PageResult = {
        url,
        finalUrl: r.finalUrl,
        status: r.status,
        ms: r.ms,
        bytes: r.bytes,
        contentType: r.headers["content-type"],
        noindex: /noindex|none/i.test(xr ?? ""),
        xRobotsTag: xr,
        error: r.error,
      };
      if (r.ok && isHtml(r)) {
        page.analysis = analyzeHtml(r.finalUrl, r.body);
        page.noindex ||= page.analysis.noindex;
        for (const l of page.analysis.links) enqueue(l);
      }
      pages.push(page);
      opts.onPage?.(page);
    });
  }

  const data: AuditData = {
    url: start.toString(),
    origin,
    startedAt: new Date(started).toISOString(),
    durationMs: Date.now() - started,
    userAgent: ua,
    robots: { present: !!robots, status: robotsRes.status, bots: checkAiBots(robots, start.pathname), sitemaps: robots?.sitemaps ?? [] },
    llms,
    sitemap: { present: !!sitemapSource, urls: sitemapUrls.length, source: sitemapSource, errors: sitemapErrors },
    pages,
    skipped,
  };
  return { ...data, score: scoreAudit(data) };
}
