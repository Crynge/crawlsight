<div align="center">

<img src="docs/assets/logo.svg" width="96" alt="Crawlsight logo" />

# Crawlsight

### See your site the way AI search engines do. Get a score and a fix list.

Crawlsight crawls a website and checks what decides whether ChatGPT search, Perplexity, Claude, Google AI Overviews and Copilot can **reach, read and quote** it: **AI crawler access** in robots.txt, **llms.txt**, **structured data**, **server-rendered content**, **answer-ready writing** and **trust signals**. You get a 0 to 100 score, a grade and fixes sorted by impact, in the terminal, Markdown, JSON or a single-file HTML report.

[![CI](https://github.com/Crynge/crawlsight/actions/workflows/ci.yml/badge.svg)](https://github.com/Crynge/crawlsight/actions/workflows/ci.yml)
[![Node](https://img.shields.io/badge/node-20%2B-339933?logo=node.js&logoColor=white)](package.json)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)](tsconfig.json)
[![GitHub Action](https://img.shields.io/badge/GitHub%20Action-ready-2088FF?logo=githubactions&logoColor=white)](action.yml)
[![llms.txt](https://img.shields.io/badge/llms.txt-check%20%2B%20generate-7c5cff)](docs/scoring.md#llmstxt-10)
[![License: MIT](https://img.shields.io/badge/license-MIT-22c55e)](LICENSE)

[Quick start](#-quick-start) · [What it checks](docs/scoring.md) · [AI crawlers](docs/ai-crawlers.md) · [GitHub Action](#-in-ci) · [Architecture](docs/architecture.md)

<img src="docs/assets/hero.svg" alt="Crawlsight terminal report with a score of 58, category bars, AI crawler access and the top fixes" width="100%" />

</div>

---

## Why

Search is shifting from ten blue links to one generated answer. Whether your brand appears in that answer starts with plumbing that classic SEO tools rarely check:

- **Blocked by accident.** CDN bot rules and copy-pasted robots.txt files block `OAI-SearchBot` or `PerplexityBot` when the owner only meant to opt out of training.
- **Invisible content.** Most AI crawlers do not run JavaScript. A React or Vue app that renders in the browser looks empty to them.
- **No map.** `llms.txt` can give language models a curated guide to your site when it is present, valid, and kept up to date.
- **Hard to quote.** Answer engines lift short, self-contained passages. Walls of text, missing headings and pages that bury the answer get skipped.
- **No provenance.** Missing authors, dates and structured data make a source look less trustworthy.

Crawlsight checks all of this in one command and tells you what to fix first.

### Who it's for

- Site owners and SEO teams running an AEO/GEO or AI search readiness audit before changing content.
- Developers checking whether robots.txt, rendering, structured data, or missing llms.txt files are hiding pages from AI crawlers.
- Teams that want a repeatable llms.txt checker and AI crawler access report in CI.

## ✨ Features

| | |
| --- | --- |
| 🤖 **AI crawler access** | Checks 18 AI user agents (search, user-triggered and training) against your robots.txt with full RFC 9309 matching, and separates "blocked from answers" from "opted out of training". |
| 📄 **llms.txt** | Validates `/llms.txt` against the spec, checks its links, notes `/llms-full.txt`, and **drafts one for you** from your own pages. |
| 🧱 **Rendering check** | Flags pages whose text only appears after JavaScript runs. |
| 🏷️ **Structured data** | Parses JSON-LD (including `@graph`), reports invalid blocks and missing recommended properties for Article, Organization, Product, FAQPage and more. |
| ✍️ **Answer-ready content** | Answer-first openings, paragraph length, question headings, lists and tables, heading order and depth. |
| 🛡️ **Trust signals** | Authors, published and modified dates, language, Open Graph, alt text. |
| 📊 **Explainable score** | 100 points across six categories, every point tied to a named check with example URLs. See [scoring](docs/scoring.md). |
| 🧾 **Four report formats** | Colour terminal, Markdown, JSON and a self-contained HTML report with no scripts. |
| ✅ **CI ready** | `--fail-under` exit codes and a composite GitHub Action that writes a job summary. |
| 🪶 **Light** | One runtime dependency, no headless browser, polite crawling that respects robots.txt. |

## 🚀 Quick start

```bash
git clone https://github.com/Crynge/crawlsight && cd crawlsight
npm install          # also builds dist/
npm link             # puts `crawlsight` on your PATH

crawlsight audit https://example.com
```

Requires Node 20 or newer.

### Audit

```bash
crawlsight audit example.com --max-pages 50 --verbose
crawlsight audit example.com --format html --out report.html
crawlsight audit example.com --format markdown > report.md
crawlsight audit example.com --format json | jq '.score.fixes[:3]'
```

| Option | Meaning |
| --- | --- |
| `--max-pages <n>` | Pages to crawl, starting from the URL and the sitemap (default 25) |
| `--format <f>` | `text`, `json`, `markdown` or `html` |
| `--out <file>` | Write the report to a file and print the text summary |
| `--fail-under <n>` | Exit with code 2 when the score is below `n` |
| `--user-agent <ua>` | Send a different user agent |
| `--ignore-robots` | Crawl pages robots.txt disallows for Crawlsight (for your own site) |
| `--verbose` | Show every check |

### Draft an llms.txt

```bash
crawlsight llms-txt example.com --out llms.txt
```

It crawls up to 50 pages, groups them into sections (Docs, Product, Guides, Blog, Company) and writes a valid draft with titles and descriptions. Edit it before you publish: the value of llms.txt is curation.

### Get a robots.txt block

```bash
crawlsight robots-snippet                    # allow AI search and assistants
crawlsight robots-snippet --block-training   # restrict the listed training-related controls
```

This preset is not a blanket opt-out. [Google-Extended](https://developers.google.com/crawling/docs/google-extended) also controls grounding in some Gemini products. [Amazonbot](https://developer.amazon.com/docs/amazonbot/amazonbot) remains allowed in this snippet and can be used for AI training; Amazon documents a separate search crawler.

See [examples/robots.txt](examples/robots.txt) for a full file.

## 🔁 In CI

```yaml
- uses: Crynge/crawlsight@main
  with:
    url: https://example.com
    max-pages: 50
    fail-under: 70
```

The action writes the Markdown report to the job summary, saves `crawlsight-report.html`, sets `score` and `grade` outputs, and fails the job under the threshold. A full weekly workflow is in [examples/github-action.yml](examples/github-action.yml).

## 📚 As a library

Install the current version from GitHub:

```bash
npm install github:Crynge/crawlsight
```

```ts
import { audit, render } from "crawlsight";

const report = await audit("https://example.com", { maxPages: 10 });
console.log(report.score.total, report.score.grade);
console.log(render(report, "markdown"));
```

Also exported: `scoreAudit`, `analyzeHtml`, `parseRobots`, `isAllowed`, `checkAiBots`, `parseLlmsTxt`, `generateLlmsTxt`, `parseSitemap` and `checkJsonLd`.

## 🧮 Scoring at a glance

| Category | Points | Looks at |
| --- | ---: | --- |
| Access | 30 | AI search and assistant crawlers allowed, indexable pages, content without JavaScript, sitemap |
| Structure | 20 | One H1, heading order, title and description length, lists, tables and question headings |
| Structured data | 15 | JSON-LD present, valid and complete |
| llms.txt | 10 | Published, valid, links resolve |
| Content | 15 | Depth, answer-first opening, paragraph length, question headings |
| Trust | 10 | Author, dates, language, Open Graph, alt text |

Training crawlers are reported but never scored: opting out of training is a fair choice. Full details in [docs/scoring.md](docs/scoring.md).

## 🧭 What Crawlsight is not

- It does not predict rankings or citations. Authority and relevance still matter most.
- It does not render JavaScript on purpose: it reports what crawlers that don't render will see.
- It does not check CDN or firewall bot rules directly. If your CDN blocks AI crawlers, pages may fail for them even when robots.txt allows them; compare with `--user-agent "OAI-SearchBot"`.

## ❓ FAQ

### How do I check if AI crawlers can access my site?

Run `crawlsight audit https://your-site.com`. It checks 18 AI user agents — including OAI-SearchBot, PerplexityBot and Claude-SearchBot — against your robots.txt using RFC 9309 matching, and separates search and assistant crawlers from training crawlers, so opting out of training does not look like being blocked from answers.

### Is this an llms.txt checker or an llms.txt generator?

Both. The audit validates an existing `/llms.txt` and checks its links; `crawlsight llms-txt example.com --out llms.txt` drafts one from your own pages. Edit the draft before publishing — curation is the point.

### How is an AEO/GEO audit different from a traditional SEO audit?

Classic SEO tools focus on rankings, backlinks and page speed. Crawlsight checks the plumbing answer engines depend on: AI crawler access, content that exists without JavaScript, llms.txt, structured data, answer-first passages and trust signals. It does not predict rankings.

### Does a high score guarantee ChatGPT or Perplexity will cite me?

No. A high score means crawlers can reach, read and quote your pages. Authority, relevance and the quality of the content itself still decide who gets cited.

### Can I run it in CI?

Yes. Use `--fail-under <n>` for an exit code, or the composite GitHub Action above, which writes a job summary and exposes `score` and `grade` outputs.

## 🛠️ Development

```bash
npm install
npm test           # vitest: parsers, page analysis, scoring, full crawls of fixture sites, CLI
npm run typecheck
npm run build
```

The tests spin up two local fixture sites, one well prepared and one that is hard for AI search, and crawl them end to end.

## Contributing

Issues and pull requests are welcome, especially updates to the crawler list as AI companies add or rename user agents. See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE)

## Related projects

- [citewise](https://github.com/Crynge/citewise) — track whether AI search engines actually mention and cite your brand, once your site is ready for them.

If Crawlsight helps you find why AI search engines cannot see a site, a star or fork helps other SEO teams find it. Updates to the AI crawler list are especially welcome as operators add or rename user agents.
