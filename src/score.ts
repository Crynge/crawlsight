import type { AuditData } from "./types.js";
import type { PageAnalysis } from "./page.js";

export interface Check {
  id: string;
  label: string;
  weight: number;
  /** 0..1 share of the check that passed. */
  ratio: number;
  points: number;
  detail: string;
  failing?: string[];
}
export interface Category { id: string; name: string; max: number; score: number; checks: Check[] }
export type Priority = "high" | "medium" | "low";
export interface Fix { priority: Priority; category: string; check: string; impact: number; message: string; examples: string[] }
export interface Score { total: number; grade: string; categories: Category[]; fixes: Fix[] }

const round = (n: number) => Math.round(n * 10) / 10;

export function grade(total: number): string {
  if (total >= 90) return "A";
  if (total >= 80) return "B";
  if (total >= 70) return "C";
  if (total >= 60) return "D";
  return "F";
}

function share(pages: PageAnalysis[], pass: (p: PageAnalysis) => boolean): { ratio: number; failing: string[] } {
  if (!pages.length) return { ratio: 0, failing: [] };
  const failing = pages.filter((p) => !pass(p)).map((p) => p.url);
  return { ratio: (pages.length - failing.length) / pages.length, failing };
}

function check(id: string, label: string, weight: number, ratio: number, detail: string, failing?: string[]): Check {
  const r = Math.max(0, Math.min(1, ratio));
  return { id, label, weight, ratio: r, points: round(weight * r), detail, failing: failing?.length ? failing : undefined };
}

const pct = (r: number) => `${Math.round(r * 100)}%`;

/** How to fix each check, in plain words. */
const FIX_TEXT: Record<string, string> = {
  "search-bots": "Allow AI search crawlers (OAI-SearchBot, PerplexityBot, Claude-SearchBot and others) in robots.txt so answer engines can read and cite you. `crawlsight robots-snippet` prints a ready block.",
  "user-bots": "Allow user-triggered fetchers (ChatGPT-User, Claude-User, Perplexity-User) so assistants can open your pages when someone asks about them.",
  indexable: "Some pages return an error or carry noindex (meta robots or X-Robots-Tag). Answer engines skip them.",
  ssr: "Pages render their text with JavaScript. Most AI crawlers do not run scripts, so they see an empty page. Server-render or pre-render the main content.",
  sitemap: "Publish an XML sitemap and list it in robots.txt so crawlers find every page.",
  h1: "Give each page exactly one H1 that names the topic.",
  hierarchy: "Fix heading levels so they nest in order (H2 under H1, H3 under H2). Answer engines use them to split pages into passages.",
  title: "Write a unique title of 10 to 70 characters for each page.",
  description: "Add a meta description of 50 to 170 characters that answers what the page is about.",
  scannable: "Break content into lists, tables or question-style headings. Extractable passages get quoted more often.",
  "has-schema": "Add JSON-LD structured data (Article, Organization, Product, FAQPage and so on) to describe each page.",
  "schema-valid": "Some JSON-LD blocks are not valid JSON, so parsers drop them entirely.",
  "schema-complete": "Fill in the recommended JSON-LD properties (author, datePublished, dateModified, image and similar).",
  "llms-present": "Publish /llms.txt, a short Markdown map of your site for language models. `crawlsight llms-txt <url>` drafts one from your pages.",
  "llms-valid": "Fix /llms.txt so it follows the format: an H1 site name, a > summary line and H2 sections of [name](url) links.",
  "llms-links": "Some links in /llms.txt are broken.",
  depth: "Some pages are thin (under 300 words). Expand them or fold them into stronger pages.",
  "answer-first": "Open each page with a direct 20 to 80 word answer or definition before the detail. Answer engines favour the first passage.",
  paragraphs: "Shorten long paragraphs (aim under 80 words) so each one can stand alone as a quoted passage.",
  questions: "Phrase some H2 or H3 headings as the questions people ask (What is…, How do I…).",
  author: "Name an author on each article (meta author or JSON-LD author) so sources look accountable.",
  freshness: "Show when each page was last updated (dateModified in JSON-LD or article:modified_time).",
  lang: "Set the lang attribute on the html element.",
  og: "Add Open Graph title and image tags so links render as rich cards in assistants and social apps.",
  alt: "Add alt text to images.",
};

export function scoreAudit(data: AuditData): Score {
  const pages = data.pages.filter((p) => p.analysis).map((p) => p.analysis!) as PageAnalysis[];
  const fetched = data.pages;

  const bots = data.robots.bots;
  const searchBots = bots.filter((b) => b.purpose === "search");
  const userBots = bots.filter((b) => b.purpose === "user");
  const allowedShare = (list: typeof bots) => (list.length ? list.filter((b) => b.allowed).length / list.length : 1);
  const blockedNames = (list: typeof bots) => list.filter((b) => !b.allowed).map((b) => b.token);

  const indexable = fetched.length
    ? fetched.filter((p) => p.status >= 200 && p.status < 300 && !p.noindex).length / fetched.length
    : 0;
  const notIndexable = fetched.filter((p) => !(p.status >= 200 && p.status < 300 && !p.noindex)).map((p) => p.url);
  const ssr = share(pages, (p) => !p.jsDependent);

  const access: Check[] = [
    check("search-bots", "AI search crawlers allowed", 12, allowedShare(searchBots), blockedNames(searchBots).length ? `Blocked: ${blockedNames(searchBots).join(", ")}` : "All allowed", blockedNames(searchBots)),
    check("user-bots", "Assistant fetchers allowed", 5, allowedShare(userBots), blockedNames(userBots).length ? `Blocked: ${blockedNames(userBots).join(", ")}` : "All allowed", blockedNames(userBots)),
    check("indexable", "Pages load and are indexable", 5, indexable, `${pct(indexable)} of ${fetched.length} pages`, notIndexable),
    check("ssr", "Content in the HTML (no JS needed)", 5, ssr.ratio, `${pct(ssr.ratio)} of pages`, ssr.failing),
    check("sitemap", "XML sitemap", 3, data.sitemap.present ? 1 : 0, data.sitemap.present ? `${data.sitemap.urls} URLs` : "Not found"),
  ];

  const h1 = share(pages, (p) => p.h1.length === 1);
  const hier = share(pages, (p) => !p.headingIssues.some((i) => i.startsWith("Skips") || i.startsWith("Empty")));
  const title = share(pages, (p) => !!p.title && p.title.length >= 10 && p.title.length <= 70);
  const desc = share(pages, (p) => !!p.description && p.description.length >= 50 && p.description.length <= 170);
  const scan = share(pages, (p) => p.lists + p.tables > 0 || p.questionHeadings > 0);
  const structure: Check[] = [
    check("h1", "One H1 per page", 5, h1.ratio, `${pct(h1.ratio)} of pages`, h1.failing),
    check("hierarchy", "Heading levels in order", 4, hier.ratio, `${pct(hier.ratio)} of pages`, hier.failing),
    check("title", "Title 10 to 70 characters", 4, title.ratio, `${pct(title.ratio)} of pages`, title.failing),
    check("description", "Meta description 50 to 170 characters", 3, desc.ratio, `${pct(desc.ratio)} of pages`, desc.failing),
    check("scannable", "Lists, tables or question headings", 4, scan.ratio, `${pct(scan.ratio)} of pages`, scan.failing),
  ];

  const has = share(pages, (p) => p.schema.items.length > 0);
  const valid = share(pages, (p) => p.schema.errors.length === 0);
  const withSchema = pages.filter((p) => p.schema.items.length > 0);
  const complete = withSchema.length ? share(withSchema, (p) => p.schema.items.every((i) => i.missing.length === 0)) : { ratio: 0, failing: [] };
  const types = [...new Set(pages.flatMap((p) => p.schema.types))];
  const structured: Check[] = [
    check("has-schema", "JSON-LD on the page", 8, has.ratio, types.length ? `Types: ${types.slice(0, 6).join(", ")}` : "None found", has.failing),
    check("schema-valid", "JSON-LD parses", 3, has.ratio ? valid.ratio : 0, `${pct(valid.ratio)} of pages`, valid.failing),
    check("schema-complete", "Recommended properties filled", 4, complete.ratio, withSchema.length ? `${pct(complete.ratio)} of pages with schema` : "No schema to check", complete.failing),
  ];

  const l = data.llms;
  const checkedLinks = l.checkedLinks ?? 0;
  const llms: Check[] = [
    check("llms-present", "/llms.txt published", 5, l.present ? 1 : 0, l.present ? `${l.links} links in ${l.sections.length} sections${l.fullPresent ? ", plus llms-full.txt" : ""}` : "Not found"),
    check("llms-valid", "/llms.txt follows the format", 3, l.present && l.valid ? 1 : 0, l.present ? (l.issues.length ? l.issues.join("; ") : "Valid") : "Not found"),
    check("llms-links", "/llms.txt links resolve", 2, l.present ? (checkedLinks ? (checkedLinks - l.brokenLinks.length) / checkedLinks : 1) : 0, l.present ? `${l.brokenLinks.length} broken of ${checkedLinks} checked` : "Not found", l.brokenLinks),
  ];

  const depth = share(pages, (p) => p.wordCount >= 300);
  const answer = share(pages, (p) => p.openingParagraphWords >= 20 && p.openingParagraphWords <= 80);
  const paras = share(pages, (p) => p.paragraphs.count > 0 && p.paragraphs.avgWords <= 80);
  const q = share(pages, (p) => p.questionHeadings > 0);
  const content: Check[] = [
    check("depth", "300+ words of content", 5, depth.ratio, `${pct(depth.ratio)} of pages`, depth.failing),
    check("answer-first", "Opens with a short direct answer", 4, answer.ratio, `${pct(answer.ratio)} of pages`, answer.failing),
    check("paragraphs", "Paragraphs average 80 words or less", 3, paras.ratio, `${pct(paras.ratio)} of pages`, paras.failing),
    check("questions", "Question-style headings", 3, q.ratio, `${pct(q.ratio)} of pages`, q.failing),
  ];

  const author = share(pages, (p) => !!p.author);
  const fresh = share(pages, (p) => !!p.modified || !!p.published);
  const lang = share(pages, (p) => !!p.lang);
  const og = share(pages, (p) => !!p.og.title && !!p.og.image);
  const alt = share(pages, (p) => p.images.missingAlt === 0);
  const trust: Check[] = [
    check("author", "Author named", 3, author.ratio, `${pct(author.ratio)} of pages`, author.failing),
    check("freshness", "Published or updated date", 3, fresh.ratio, `${pct(fresh.ratio)} of pages`, fresh.failing),
    check("lang", "Language declared", 1, lang.ratio, `${pct(lang.ratio)} of pages`, lang.failing),
    check("og", "Open Graph title and image", 2, og.ratio, `${pct(og.ratio)} of pages`, og.failing),
    check("alt", "Images have alt text", 1, alt.ratio, `${pct(alt.ratio)} of pages`, alt.failing),
  ];

  const make = (id: string, name: string, checks: Check[]): Category => ({
    id,
    name,
    max: checks.reduce((a, c) => a + c.weight, 0),
    score: round(checks.reduce((a, c) => a + c.points, 0)),
    checks,
  });
  const categories = [
    make("access", "Access", access),
    make("structure", "Structure", structure),
    make("structured-data", "Structured data", structured),
    make("llms", "llms.txt", llms),
    make("content", "Content", content),
    make("trust", "Trust", trust),
  ];
  const total = Math.round(categories.reduce((a, c) => a + c.score, 0));

  const fixes: Fix[] = [];
  for (const cat of categories) {
    for (const c of cat.checks) {
      const impact = round(c.weight - c.points);
      if (impact <= 0) continue;
      fixes.push({
        priority: impact >= 4 ? "high" : impact >= 1.5 ? "medium" : "low",
        category: cat.name,
        check: c.id,
        impact,
        message: FIX_TEXT[c.id] ?? c.label,
        examples: (c.failing ?? []).slice(0, 3),
      });
    }
  }
  fixes.sort((a, b) => b.impact - a.impact);
  return { total, grade: grade(total), categories, fixes };
}
