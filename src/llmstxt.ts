/**
 * llms.txt (https://llmstxt.org): a Markdown file at /llms.txt that gives language models a short,
 * curated map of a site. Required: an H1 with the site name. Recommended: a blockquote summary, then
 * H2 sections holding lists of `[name](url): notes` links. An "Optional" section marks skippable links.
 */
export interface LlmsTxtCheck {
  present: boolean;
  valid: boolean;
  title?: string;
  summary?: string;
  sections: { name: string; links: number }[];
  links: number;
  brokenLinks: string[];
  issues: string[];
  fullPresent?: boolean;
}

const LINK = /^\s*[-*]\s*\[([^\]]+)\]\(([^)\s]+)\)(?::\s*(.*))?$/;

export function parseLlmsTxt(text: string): Omit<LlmsTxtCheck, "present" | "brokenLinks" | "fullPresent"> {
  const lines = text.split(/\r?\n/);
  const issues: string[] = [];
  const sections: { name: string; links: number }[] = [];
  let title: string | undefined;
  let summary: string | undefined;
  let links = 0;
  let firstContent = lines.findIndex((l) => l.trim());
  if (firstContent === -1) firstContent = 0;
  const h1 = lines[firstContent]?.match(/^#\s+(.+)/);
  if (h1) title = h1[1].trim();
  else issues.push("The file should start with an H1 (`# Site name`).");
  if (lines.filter((l) => /^#\s/.test(l)).length > 1) issues.push("Use exactly one H1; sections should be H2 (`##`).");
  for (const l of lines) {
    const q = l.match(/^>\s?(.*)/);
    if (q && !summary) summary = q[1].trim();
    const h2 = l.match(/^##\s+(.+)/);
    if (h2) sections.push({ name: h2[1].trim(), links: 0 });
    if (LINK.test(l)) {
      links++;
      if (sections.length) sections[sections.length - 1].links++;
    }
  }
  if (!summary) issues.push("Add a one-line `> summary` under the H1 so models know what the site is.");
  if (!sections.length) issues.push("Group your key pages under `##` sections.");
  if (!links) issues.push("List your key pages as Markdown links: `- [Pricing](https://example.com/pricing): plans and limits`.");
  for (const s of sections) if (s.links === 0) issues.push(`Section "${s.name}" has no links.`);
  if (/<html|<body|<!doctype/i.test(text)) issues.push("The file is HTML, not Markdown. Serve it as plain text.");
  return { valid: Boolean(title) && !/<html/i.test(text), title, summary, sections, links, issues };
}

export function linksIn(text: string): string[] {
  return text.split(/\r?\n/).map((l) => l.match(LINK)?.[2]).filter((x): x is string => Boolean(x));
}

export interface PageSummary { url: string; title?: string; description?: string; section?: string }

/** Draft an llms.txt from pages Crawlsight saw. You should still edit it: curation is the point. */
export function generateLlmsTxt(siteName: string, summary: string, pages: PageSummary[]): string {
  const bySection = new Map<string, PageSummary[]>();
  for (const p of pages) {
    const section = p.section ?? sectionFor(p.url);
    if (!bySection.has(section)) bySection.set(section, []);
    bySection.get(section)!.push(p);
  }
  const order = ["Docs", "Product", "Guides", "Blog", "Company", "Pages", "Optional"];
  const out = [`# ${siteName}`, "", `> ${summary}`, ""];
  const rank = (n: string) => (order.indexOf(n) === -1 ? 99 : order.indexOf(n));
  for (const name of [...bySection.keys()].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b))) {
    out.push(`## ${name}`, "");
    for (const p of bySection.get(name)!.slice(0, 25)) {
      const label = (p.title ?? new URL(p.url).pathname).replace(/[[\]]/g, "").trim();
      out.push(`- [${label}](${p.url})${p.description ? `: ${p.description.replace(/\s+/g, " ").trim()}` : ""}`);
    }
    out.push("");
  }
  return out.join("\n").trimEnd() + "\n";
}

function sectionFor(url: string): string {
  const path = new URL(url).pathname.toLowerCase();
  if (/^\/(docs?|documentation|api|reference)\b/.test(path)) return "Docs";
  if (/^\/(blog|news|articles?|posts?|insights)\b/.test(path)) return "Blog";
  if (/^\/(guides?|learn|tutorials?|how-to|resources)\b/.test(path)) return "Guides";
  if (/^\/(pricing|features?|product|products|solutions|integrations)\b/.test(path)) return "Product";
  if (/^\/(about|team|careers|contact|press|legal|privacy|terms)\b/.test(path)) return "Company";
  return "Pages";
}
