import type { AuditReport } from "../crawl.js";

const useColor = () => !!process.stdout.isTTY && !process.env.NO_COLOR;
const paint = (code: string, s: string) => (useColor() ? `\x1b[${code}m${s}\x1b[0m` : s);
const green = (s: string) => paint("32", s);
const yellow = (s: string) => paint("33", s);
const red = (s: string) => paint("31", s);
const bold = (s: string) => paint("1", s);
const dim = (s: string) => paint("2", s);

function bar(score: number, max: number, width = 20): string {
  const filled = Math.round((score / max) * width);
  const s = "█".repeat(filled) + "░".repeat(width - filled);
  const r = score / max;
  return r >= 0.8 ? green(s) : r >= 0.5 ? yellow(s) : red(s);
}

export function renderText(report: AuditReport, opts: { verbose?: boolean } = {}): string {
  const { score } = report;
  const g = score.grade;
  const gradeColor = g === "A" || g === "B" ? green : g === "C" ? yellow : red;
  const out: string[] = [];
  out.push("", `${bold("Crawlsight")} ${dim("AI search readiness")}  ${report.origin}`, "");
  out.push(`  Score ${bold(gradeColor(`${score.total}/100`))}  Grade ${bold(gradeColor(g))}   ${dim(`${report.pages.length} pages in ${(report.durationMs / 1000).toFixed(1)}s`)}`, "");
  for (const c of score.categories) {
    out.push(`  ${c.name.padEnd(16)} ${bar(c.score, c.max)} ${String(c.score).padStart(5)}/${c.max}`);
    if (opts.verbose) {
      for (const ch of c.checks) {
        const mark = ch.ratio >= 0.999 ? green("✓") : ch.ratio > 0 ? yellow("~") : red("✗");
        out.push(`      ${mark} ${ch.label} ${dim(`(${ch.detail})`)}`);
      }
    }
  }
  const blocked = report.robots.bots.filter((b) => !b.allowed);
  out.push("", bold("  AI crawlers"));
  if (!blocked.length) out.push(`    ${green("All " + report.robots.bots.length + " known AI crawlers can read the start page.")}`);
  else {
    for (const purpose of ["search", "user", "training"] as const) {
      const list = blocked.filter((b) => b.purpose === purpose);
      if (list.length) out.push(`    ${purpose === "training" ? yellow("Blocked (training)") : red(`Blocked (${purpose})`)}: ${list.map((b) => b.token).join(", ")}`);
    }
  }
  if (score.fixes.length) {
    out.push("", bold("  Top fixes"));
    for (const [i, f] of score.fixes.slice(0, opts.verbose ? 20 : 6).entries()) {
      const tag = f.priority === "high" ? red("HIGH") : f.priority === "medium" ? yellow("MED ") : dim("LOW ");
      out.push(`  ${String(i + 1).padStart(2)}. ${tag} ${f.message} ${dim(`(+${f.impact})`)}`);
      for (const ex of f.examples.slice(0, opts.verbose ? 3 : 1)) out.push(`        ${dim(ex)}`);
    }
  } else out.push("", green("  Nothing to fix. Nice work."));
  out.push("");
  return out.join("\n");
}
