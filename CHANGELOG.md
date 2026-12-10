# Changelog

## 0.1.0

First release.

- `crawlsight audit`: crawls a site and scores AI search readiness across access, structure, structured data, llms.txt, content and trust, with fixes sorted by impact.
- Robots.txt parsing per RFC 9309 and access checks for 18 AI crawlers, grouped by search, user-triggered and training.
- llms.txt validation, link checking and `crawlsight llms-txt` draft generation.
- JSON-LD extraction with `@graph` support and recommended-property checks.
- Text, Markdown, JSON and self-contained HTML reports.
- `--fail-under` for CI and a composite GitHub Action.
