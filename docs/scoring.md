# How Crawlsight scores a site

The score is out of 100 and split into six categories. Each check scores the share of crawled pages that pass it, so a site where half the pages lack a meta description gets half the points for that check. Grades: **A** 90+, **B** 80+, **C** 70+, **D** 60+, **F** below 60.

The score is a guide to how easily AI search engines can **reach, read and quote** a site. It is not a prediction of rankings or citations: those depend on authority, relevance and the engines themselves.

## Access (30)

| Check | Points | Passes when |
| --- | ---: | --- |
| AI search crawlers allowed | 12 | robots.txt lets the search crawlers in [ai-crawlers.md](ai-crawlers.md) fetch the start page |
| Assistant fetchers allowed | 5 | user-triggered fetchers such as ChatGPT-User and Claude-User are allowed |
| Pages load and are indexable | 5 | 2xx status, no `noindex` in meta robots or `X-Robots-Tag` |
| Content in the HTML | 5 | the page has real text without running JavaScript (most AI crawlers do not render) |
| XML sitemap | 3 | a sitemap is listed in robots.txt or found at `/sitemap.xml` |

Entries in the training category (GPTBot, ClaudeBot, Google-Extended, CCBot and others) are **not** scored. Google-Extended is a usage-control token, not a separate HTTP crawler. Blocking training while allowing search is a legitimate choice, and the report lists them separately.

## Structure (20)

| Check | Points | Passes when |
| --- | ---: | --- |
| One H1 per page | 5 | exactly one H1 |
| Heading levels in order | 4 | no skipped levels (H2 straight to H4) and no empty headings |
| Title length | 4 | 10 to 70 characters |
| Meta description | 3 | 50 to 170 characters |
| Scannable content | 4 | at least one list, table or question-style heading |

## Structured data (15)

| Check | Points | Passes when |
| --- | ---: | --- |
| JSON-LD present | 8 | at least one JSON-LD item (graphs are flattened) |
| JSON-LD parses | 3 | every block is valid JSON |
| Recommended properties | 4 | each known type has its recommended properties, for example Article needs headline, author, datePublished, dateModified and image |

## llms.txt (10)

| Check | Points | Passes when |
| --- | ---: | --- |
| Published | 5 | `/llms.txt` returns text |
| Follows the format | 3 | H1 site name and at least one H2 section of `[name](url)` links |
| Links resolve | 2 | the first 10 links return 2xx |

`/llms-full.txt` is reported when present but not scored.

## Content (15)

| Check | Points | Passes when |
| --- | ---: | --- |
| Depth | 5 | 300+ words in the main content (nav, header, footer and scripts excluded) |
| Answer first | 4 | the first paragraph is 20 to 80 words, a direct answer or definition |
| Paragraph length | 3 | paragraphs average 80 words or less |
| Question headings | 3 | at least one H2 to H6 phrased as a question |

## Trust (10)

| Check | Points | Passes when |
| --- | ---: | --- |
| Author | 3 | meta author or JSON-LD author |
| Freshness | 3 | a published or modified date in meta, JSON-LD or `<time datetime>` |
| Language | 1 | `<html lang>` set |
| Open Graph | 2 | `og:title` and `og:image` |
| Alt text | 1 | every image has an `alt` attribute |

## Fixes

Every check that loses points becomes a fix. Its impact is the points it would win back. Fixes are sorted by impact and tagged **high** (4+), **medium** (1.5+) or **low**, with up to three example pages.
