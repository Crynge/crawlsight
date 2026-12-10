import { parse, type HTMLElement } from "node-html-parser";
import { checkJsonLd, type SchemaCheck } from "./schema.js";

export interface PageAnalysis {
  url: string;
  lang?: string;
  title?: string;
  description?: string;
  canonical?: string;
  robotsMeta?: string;
  noindex: boolean;
  h1: string[];
  headings: { level: number; text: string }[];
  headingIssues: string[];
  wordCount: number;
  textRatio: number;
  paragraphs: { count: number; avgWords: number; long: number };
  lists: number;
  tables: number;
  questionHeadings: number;
  openingParagraphWords: number;
  jsDependent: boolean;
  schema: SchemaCheck;
  og: { title?: string; description?: string; image?: string };
  author?: string;
  published?: string;
  modified?: string;
  images: { total: number; missingAlt: number };
  links: string[];
}

const QUESTION = /\?\s*$|^(what|how|why|when|where|who|which|can|does|do|is|are|should|will)\b/i;
const words = (t: string) => (t.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) ?? []).length;
const clean = (t: string) => t.replace(/\s+/g, " ").trim();

function meta(root: HTMLElement, selector: string): string | undefined {
  const v = root.querySelector(selector)?.getAttribute("content");
  return v ? clean(v) : undefined;
}

export function analyzeHtml(url: string, html: string): PageAnalysis {
  const root = parse(html, { comment: false, blockTextElements: { script: true, style: true, noscript: true, pre: true } });
  const head = root.querySelector("head") ?? root;
  const jsonLd = root.querySelectorAll('script[type="application/ld+json"]').map((s) => s.textContent);
  const scripts = root.querySelectorAll("script[src]").length + root.querySelectorAll("script:not([src])").length;

  const body = root.querySelector("body") ?? root;
  const content = (root.querySelector("main") ?? root.querySelector("article") ?? body).clone() as HTMLElement;
  for (const sel of ["script", "style", "noscript", "nav", "header", "footer", "aside", "svg", "form", "template", "iframe"]) {
    content.querySelectorAll(sel).forEach((n) => n.remove());
  }
  const text = clean(content.textContent);
  const wordCount = words(text);

  const headings = root.querySelectorAll("h1,h2,h3,h4,h5,h6").map((h) => ({ level: Number(h.tagName[1]), text: clean(h.textContent) }));
  const h1 = headings.filter((h) => h.level === 1).map((h) => h.text);
  const headingIssues: string[] = [];
  if (h1.length === 0) headingIssues.push("No H1");
  if (h1.length > 1) headingIssues.push(`${h1.length} H1 headings`);
  for (let i = 1; i < headings.length; i++) {
    if (headings[i].level > headings[i - 1].level + 1) {
      headingIssues.push(`Skips from H${headings[i - 1].level} to H${headings[i].level} at "${headings[i].text.slice(0, 40)}"`);
      break;
    }
  }
  if (headings.some((h) => !h.text)) headingIssues.push("Empty heading");

  const paras = content.querySelectorAll("p").map((p) => words(p.textContent)).filter((n) => n > 0);
  const avgWords = paras.length ? Math.round(paras.reduce((a, b) => a + b, 0) / paras.length) : 0;

  const hostRoot = new URL(url);
  const links = new Set<string>();
  for (const a of root.querySelectorAll("a[href]")) {
    const href = a.getAttribute("href")!;
    if (/^(mailto:|tel:|javascript:|#)/i.test(href)) continue;
    try {
      const u = new URL(href, url);
      u.hash = "";
      if (u.origin === hostRoot.origin && /^https?:$/.test(u.protocol)) links.add(u.toString());
    } catch {
      /* ignore bad hrefs */
    }
  }

  const rootIds = ["root", "app", "__next", "__nuxt", "svelte"];
  const emptyShell = rootIds.some((id) => {
    const el = root.querySelector(`#${id}`);
    return el ? words(el.textContent) < 20 : false;
  });
  const robotsMeta = meta(head, 'meta[name="robots"]') ?? meta(head, 'meta[name="googlebot"]');
  const images = root.querySelectorAll("img");
  const schema = checkJsonLd(jsonLd);
  const ld = schema.items.find((i) => /Article|BlogPosting|NewsArticle|WebPage/.test(i.type))?.raw as Record<string, any> | undefined;
  const ldAuthor = ld?.author ? (Array.isArray(ld.author) ? ld.author[0]?.name : (ld.author.name ?? ld.author)) : undefined;

  return {
    url,
    lang: root.querySelector("html")?.getAttribute("lang") ?? undefined,
    title: root.querySelector("title")?.textContent ? clean(root.querySelector("title")!.textContent) : undefined,
    description: meta(head, 'meta[name="description"]'),
    canonical: head.querySelector('link[rel="canonical"]')?.getAttribute("href") ?? undefined,
    robotsMeta,
    noindex: /noindex|none/i.test(robotsMeta ?? ""),
    h1,
    headings,
    headingIssues,
    wordCount,
    textRatio: html.length ? Math.round((text.length / html.length) * 1000) / 10 : 0,
    paragraphs: { count: paras.length, avgWords, long: paras.filter((n) => n > 120).length },
    lists: content.querySelectorAll("ul,ol").length,
    tables: content.querySelectorAll("table").length,
    questionHeadings: headings.filter((h) => h.level >= 2 && QUESTION.test(h.text)).length,
    openingParagraphWords: paras[0] ?? 0,
    jsDependent: wordCount < 120 && (emptyShell || scripts >= 5),
    schema,
    og: { title: meta(head, 'meta[property="og:title"]'), description: meta(head, 'meta[property="og:description"]'), image: meta(head, 'meta[property="og:image"]') },
    author: meta(head, 'meta[name="author"]') ?? (typeof ldAuthor === "string" ? ldAuthor : undefined),
    published: meta(head, 'meta[property="article:published_time"]') ?? (ld?.datePublished as string | undefined),
    modified: meta(head, 'meta[property="article:modified_time"]') ?? (ld?.dateModified as string | undefined) ?? root.querySelector("time[datetime]")?.getAttribute("datetime") ?? undefined,
    images: { total: images.length, missingAlt: images.filter((i) => i.getAttribute("alt") === undefined).length },
    links: [...links],
  };
}
