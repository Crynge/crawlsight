#!/usr/bin/env node
import { realpathSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { audit, type AuditReport } from "./crawl.js";
import { generateLlmsTxt } from "./llmstxt.js";
import { suggestRobots } from "./robots.js";
import { render, FORMATS, type Format } from "./report/index.js";
import { VERSION } from "./index.js";

const HELP = `crawlsight ${VERSION}: audit how ready a website is for AI search

Usage:
  crawlsight audit <url> [options]          Crawl the site and score it for AI search readiness
  crawlsight llms-txt <url> [--out file]    Draft an llms.txt from the site's own pages
  crawlsight robots-snippet [--block-training]
                                            Print a robots.txt block for AI crawlers

Audit options:
  --max-pages <n>     Pages to crawl (default 25)
  --format <f>        text, json, markdown or html (default text)
  --out <file>        Write the report to a file instead of stdout
  --fail-under <n>    Exit with code 2 when the score is below n (for CI)
  --user-agent <ua>   User agent to send
  --ignore-robots     Crawl pages that robots.txt disallows for Crawlsight
  --verbose           Show every check in the text report
  --quiet             No progress output
`;

export function parseArgs(argv: string[]) {
  const flags: Record<string, string | boolean> = {};
  const positional: string[] = [];
  const valued = new Set(["max-pages", "format", "out", "fail-under", "user-agent"]);
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("--")) {
      const [k, inline] = a.slice(2).split("=", 2);
      if (inline !== undefined) flags[k] = inline;
      else if (valued.has(k)) {
        if (i + 1 >= argv.length) throw new Error(`--${k} needs a value`);
        flags[k] = argv[++i];
      } else flags[k] = true;
    } else if (a === "-h") flags.help = true;
    else positional.push(a);
  }
  return { flags, positional };
}

function num(v: string | boolean | undefined, name: string, fallback: number): number {
  if (v === undefined) return fallback;
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0) throw new Error(`--${name} must be a number`);
  return n;
}

function siteName(report: AuditReport): string {
  const home = report.pages.find((p) => p.analysis)?.analysis;
  const t = home?.og.title ?? home?.title ?? new URL(report.origin).hostname;
  return t.split(/\s[|–—-]\s/)[0].trim() || new URL(report.origin).hostname;
}

export async function main(argv = process.argv.slice(2), io = { out: (s: string) => process.stdout.write(s), err: (s: string) => process.stderr.write(s) }): Promise<number> {
  try {
    const { flags, positional } = parseArgs(argv);
    const cmd = positional[0];
    if (flags.version) {
      io.out(`${VERSION}\n`);
      return 0;
    }
    if (!cmd || flags.help || cmd === "help") {
      io.out(HELP);
      return cmd || flags.help ? 0 : 1;
    }
    if (cmd === "robots-snippet") {
      io.out(suggestRobots(!!flags["block-training"]));
      return 0;
    }
    if (cmd === "audit" || cmd === "llms-txt") {
      const url = positional[1];
      if (!url) throw new Error(`${cmd} needs a URL`);
      const format = (flags.format as Format | undefined) ?? "text";
      if (!FORMATS.includes(format)) throw new Error(`--format must be one of ${FORMATS.join(", ")}`);
      const quiet = !!flags.quiet || format !== "text" && !flags.out;
      let n = 0;
      const report = await audit(url, {
        maxPages: num(flags["max-pages"], "max-pages", cmd === "llms-txt" ? 50 : 25),
        userAgent: typeof flags["user-agent"] === "string" ? flags["user-agent"] : undefined,
        respectRobots: !flags["ignore-robots"],
        checkLlmsLinks: cmd === "llms-txt" ? 0 : 10,
        onPage: quiet ? undefined : (p) => io.err(`\r  crawled ${++n} pages… ${p.url.slice(0, 70).padEnd(70)}`),
      });
      if (!quiet) io.err("\r" + " ".repeat(90) + "\r");
      if (!report.pages.some((p) => p.analysis)) {
        const first = report.pages[0];
        throw new Error(`could not load ${report.url}${first ? ` (${first.error ?? `HTTP ${first.status}`})` : ""}`);
      }

      if (cmd === "llms-txt") {
        const home = report.pages.find((p) => p.analysis)!.analysis!;
        const pages = report.pages
          .filter((p) => p.analysis && !p.noindex && p.status < 300)
          .map((p) => ({ url: p.finalUrl, title: p.analysis!.title?.split(/\s[|–—]\s/)[0], description: p.analysis!.description }));
        const text = generateLlmsTxt(siteName(report), home.description ?? `${siteName(report)} website.`, pages);
        if (typeof flags.out === "string") {
          writeFileSync(flags.out, text);
          io.err(`Wrote ${flags.out} with ${pages.length} links. Edit it before publishing: curation is the point.\n`);
        } else io.out(text);
        return 0;
      }

      const body = render(report, format, { verbose: !!flags.verbose });
      if (typeof flags.out === "string") {
        writeFileSync(flags.out, body);
        if (format !== "text") io.out(render(report, "text"));
        io.err(`Report written to ${flags.out}\n`);
      } else io.out(body.endsWith("\n") ? body : body + "\n");
      const threshold = flags["fail-under"];
      if (threshold !== undefined && report.score.total < num(threshold, "fail-under", 0)) {
        io.err(`Score ${report.score.total} is below ${threshold}\n`);
        return 2;
      }
      return 0;
    }
    throw new Error(`unknown command "${cmd}". Run crawlsight --help`);
  } catch (e) {
    io.err(`crawlsight: ${(e as Error).message}\n`);
    return 1;
  }
}

function invokedDirectly(): boolean {
  try {
    return Boolean(process.argv[1]) && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url);
  } catch {
    return false;
  }
}
if (invokedDirectly()) main().then((code) => process.exit(code));
