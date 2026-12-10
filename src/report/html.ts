import type { AuditReport } from "../crawl.js";

const esc = (s: unknown) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

function tone(r: number): string {
  return r >= 0.8 ? "good" : r >= 0.5 ? "warn" : "bad";
}

/** A single self-contained HTML file: no scripts, no external assets. */
export function renderHtml(report: AuditReport): string {
  const { score } = report;
  const circ = 2 * Math.PI * 52;
  const dash = (score.total / 100) * circ;
  const cats = score.categories
    .map(
      (c) => `<div class="cat"><div class="cat-head"><span>${esc(c.name)}</span><b>${c.score}<small>/${c.max}</small></b></div>
<div class="meter"><i class="${tone(c.score / c.max)}" style="width:${(c.score / c.max) * 100}%"></i></div>
<ul>${c.checks.map((ch) => `<li class="${tone(ch.ratio)}"><span>${esc(ch.label)}</span><em>${esc(ch.detail)}</em></li>`).join("")}</ul></div>`,
    )
    .join("\n");
  const fixes = score.fixes
    .map(
      (f) => `<li><span class="pill ${f.priority}">${f.priority}</span><div><p>${esc(f.message)}</p>${f.examples.map((e) => `<code>${esc(e)}</code>`).join("")}</div><b>+${f.impact}</b></li>`,
    )
    .join("\n");
  const bots = report.robots.bots
    .map((b) => `<tr><td>${esc(b.token)}</td><td>${esc(b.operator)}</td><td>${esc(b.purpose)}</td><td class="${b.allowed ? "good" : "bad"}">${b.allowed ? "allowed" : "blocked"}</td></tr>`)
    .join("");
  const pages = report.pages
    .map((p) => {
      const a = p.analysis;
      return `<tr><td><a href="${esc(p.url)}">${esc(p.url.replace(report.origin, "") || "/")}</a></td><td>${p.status || "error"}</td><td>${a?.wordCount ?? "-"}</td><td>${esc(a?.schema.types.join(", ") || "-")}</td><td>${a?.jsDependent ? "needs JS" : p.noindex ? "noindex" : esc(a?.headingIssues.join("; ") || "")}</td></tr>`;
    })
    .join("");
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Crawlsight report: ${esc(report.origin)}</title>
<style>
:root{--bg:#0b1020;--card:#121a33;--line:#24304f;--text:#e7ecff;--muted:#8d9bc4;--good:#34d399;--warn:#fbbf24;--bad:#f87171;--accent:#7c9cff}
@media (prefers-color-scheme: light){:root{--bg:#f6f7fb;--card:#fff;--line:#e3e7f2;--text:#141a2e;--muted:#5b6687}}
*{box-sizing:border-box}body{margin:0;font:15px/1.5 ui-sans-serif,system-ui,-apple-system,Segoe UI,sans-serif;background:var(--bg);color:var(--text)}
main{max-width:1080px;margin:0 auto;padding:32px 20px 64px}h1{font-size:22px;margin:0}h2{font-size:17px;margin:36px 0 12px}
.top{display:flex;gap:28px;align-items:center;background:var(--card);border:1px solid var(--line);border-radius:16px;padding:24px}
.ring text{font-size:30px;font-weight:700;fill:var(--text)}.sub{color:var(--muted)}.grade{font-size:44px;font-weight:800}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(320px,1fr));gap:14px}
.cat{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:16px}.cat-head{display:flex;justify-content:space-between}.cat-head small{color:var(--muted);font-weight:400}
.meter{height:6px;background:var(--line);border-radius:6px;margin:10px 0}.meter i{display:block;height:100%;border-radius:6px}
i.good{background:var(--good)}i.warn{background:var(--warn)}i.bad{background:var(--bad)}
ul{list-style:none;margin:0;padding:0}.cat li{display:flex;justify-content:space-between;gap:10px;padding:4px 0;font-size:13.5px}.cat li em{color:var(--muted);font-style:normal;text-align:right}
.cat li.good span:before{content:"● ";color:var(--good)}.cat li.warn span:before{content:"● ";color:var(--warn)}.cat li.bad span:before{content:"● ";color:var(--bad)}
.fixes li{display:flex;gap:12px;align-items:flex-start;background:var(--card);border:1px solid var(--line);border-radius:12px;padding:12px 14px;margin-bottom:8px}.fixes p{margin:0}.fixes div{flex:1}.fixes b{color:var(--accent)}
code{display:block;color:var(--muted);font-size:12.5px;margin-top:4px;word-break:break-all}
.pill{font-size:11px;text-transform:uppercase;font-weight:700;padding:3px 8px;border-radius:99px;white-space:nowrap}.pill.high{background:#f8717133;color:var(--bad)}.pill.medium{background:#fbbf2433;color:var(--warn)}.pill.low{background:#8d9bc433;color:var(--muted)}
table{width:100%;border-collapse:collapse;background:var(--card);border:1px solid var(--line);border-radius:12px;overflow:hidden;font-size:13.5px}td,th{padding:8px 10px;border-bottom:1px solid var(--line);text-align:left}th{color:var(--muted);font-weight:600}
td.good{color:var(--good)}td.bad{color:var(--bad)}a{color:var(--accent)}footer{margin-top:40px;color:var(--muted);font-size:13px}
</style></head><body><main>
<section class="top">
<svg class="ring" width="128" height="128" viewBox="0 0 128 128" role="img" aria-label="Score ${score.total} of 100"><circle cx="64" cy="64" r="52" fill="none" stroke="var(--line)" stroke-width="12"/><circle cx="64" cy="64" r="52" fill="none" stroke="var(--${tone(score.total / 100)})" stroke-width="12" stroke-linecap="round" stroke-dasharray="${dash.toFixed(1)} ${circ.toFixed(1)}" transform="rotate(-90 64 64)"/><text x="64" y="74" text-anchor="middle">${score.total}</text></svg>
<div><h1>${esc(report.origin)}</h1><div class="sub">AI search readiness · ${report.pages.length} pages · ${esc(report.startedAt)}</div></div>
<div style="margin-left:auto;text-align:center"><div class="grade">${score.grade}</div><div class="sub">grade</div></div>
</section>
<h2>Categories</h2><div class="grid">${cats}</div>
<h2>Fixes, biggest first</h2><ul class="fixes">${fixes || "<li><p>Nothing to fix.</p></li>"}</ul>
<h2>AI crawlers</h2><table><tr><th>Crawler</th><th>Operator</th><th>Purpose</th><th>Start page</th></tr>${bots}</table>
<h2>Pages</h2><table><tr><th>Page</th><th>Status</th><th>Words</th><th>Schema</th><th>Notes</th></tr>${pages}</table>
<footer>Generated by Crawlsight. Scores are a guide to how easily AI search engines can reach, read and quote the site; they are not a ranking prediction.</footer>
</main></body></html>`;
}
