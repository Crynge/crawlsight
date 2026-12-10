# Architecture

```
crawlsight audit <url>
        │
        ▼
  crawl.ts ── fetcher.ts (redirects by hand, timeout, size cap)
        │
        ├─ /robots.txt ──── robots.ts   RFC 9309 groups, longest match, AI bot access
        ├─ /llms.txt ────── llmstxt.ts  format check, link check, draft generator
        ├─ /sitemap.xml ─── sitemap.ts  urlset and sitemap index
        └─ pages (BFS, same origin, robots-aware, 4 at a time)
                 └──────── page.ts     headings, content shape, metadata, JSON-LD (schema.ts)
        │
        ▼
  score.ts   six weighted categories → total, grade, fixes sorted by impact
        │
        ▼
  report/    text · markdown · json · html (one self-contained file, no scripts)
```

## Design choices

- **No headless browser.** Crawlsight sees what most AI crawlers see: the raw HTML. If your content needs JavaScript, that is the finding.
- **One runtime dependency.** `node-html-parser` for speed and a small install. Everything else is the Node standard library and built-in `fetch`.
- **Polite by default.** It obeys robots.txt for its own user agent (`CrawlsightBot`), caps pages and runs four requests at a time. `--ignore-robots` exists for auditing your own site.
- **Explainable scores.** Every point maps to a named check with a detail string and example URLs. See [scoring.md](scoring.md).
- **Library first.** The CLI is a thin layer over `audit()`, `scoreAudit()` and `render()`, all exported from the package.
