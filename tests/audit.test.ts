import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { audit, type AuditReport } from "../src/crawl.js";
import { render } from "../src/report/index.js";
import { badSite, goodSite, serve } from "./fixtures/sites.js";

let good: Awaited<ReturnType<typeof serve>>;
let bad: Awaited<ReturnType<typeof serve>>;
let goodReport: AuditReport;
let badReport: AuditReport;

beforeAll(async () => {
  good = await serve(goodSite);
  bad = await serve(badSite);
  goodReport = await audit(good.origin, { maxPages: 10 });
  badReport = await audit(bad.origin, { maxPages: 10 });
});
afterAll(async () => {
  await good.close();
  await bad.close();
});

const check = (r: AuditReport, id: string) => r.score.categories.flatMap((c) => c.checks).find((c) => c.id === id)!;

describe("audit of a well-prepared site", () => {
  it("scores high", () => {
    expect(goodReport.score.total).toBeGreaterThanOrEqual(90);
    expect(goodReport.score.grade).toBe("A");
  });

  it("finds robots, llms.txt and the sitemap", () => {
    expect(goodReport.robots.present).toBe(true);
    expect(goodReport.llms.present).toBe(true);
    expect(goodReport.llms.valid).toBe(true);
    expect(goodReport.llms.brokenLinks).toEqual([]);
    expect(goodReport.sitemap).toMatchObject({ present: true, urls: 3 });
  });

  it("crawls same-origin pages and respects robots.txt for itself", () => {
    const paths = goodReport.pages.map((p) => new URL(p.url).pathname).sort();
    expect(paths).toEqual(["/", "/about", "/blog/answer-engines", "/guide"]);
    expect(good.hits).not.toContain("/admin");
  });

  it("has every category near full marks", () => {
    for (const c of goodReport.score.categories) expect(c.score / c.max).toBeGreaterThan(0.8);
  });
});

describe("audit of a site that is hard for AI search", () => {
  it("scores low", () => {
    expect(badReport.score.total).toBeLessThan(40);
    expect(badReport.score.grade).toBe("F");
  });

  it("reports blocked AI crawlers by purpose", () => {
    const blocked = badReport.robots.bots.filter((b) => !b.allowed).map((b) => b.token);
    expect(blocked).toEqual(expect.arrayContaining(["GPTBot", "OAI-SearchBot", "PerplexityBot", "ChatGPT-User"]));
    expect(check(badReport, "search-bots").ratio).toBeLessThan(1);
    expect(check(badReport, "search-bots").failing).toContain("OAI-SearchBot");
  });

  it("flags the JavaScript shell, noindex, broken pages and bad JSON-LD", () => {
    expect(check(badReport, "ssr").failing).toContain(`${bad.origin}/`);
    const hidden = badReport.pages.find((p) => p.url.endsWith("/hidden"))!;
    expect(hidden.noindex).toBe(true);
    expect(badReport.pages.find((p) => p.url.endsWith("/gone"))!.status).toBe(404);
    expect(check(badReport, "indexable").ratio).toBeLessThan(1);
    expect(check(badReport, "schema-valid").failing).toContain(`${bad.origin}/broken-json`);
    expect(badReport.llms.present).toBe(false);
    expect(badReport.sitemap.present).toBe(false);
  });

  it("puts the biggest fixes first", () => {
    const fixes = badReport.score.fixes;
    expect(fixes[0].priority).toBe("high");
    for (let i = 1; i < fixes.length; i++) expect(fixes[i - 1].impact).toBeGreaterThanOrEqual(fixes[i].impact);
    expect(fixes.map((f) => f.check)).toEqual(expect.arrayContaining(["search-bots", "llms-present", "ssr", "has-schema"]));
  });
});

describe("reports", () => {
  it("renders every format", () => {
    const json = JSON.parse(render(badReport, "json"));
    expect(json.score.total).toBe(badReport.score.total);
    expect(render(badReport, "markdown")).toContain("| OAI-SearchBot |");
    const html = render(goodReport, "html");
    expect(html).toMatch(/^<!doctype html>/);
    expect(html).not.toContain("<script");
    expect(render(goodReport, "text", { verbose: true })).toContain("AI search crawlers allowed");
  });

  it("escapes page content in the HTML report", () => {
    const copy = structuredClone(badReport);
    copy.pages[0].url = `${bad.origin}/<script>alert(1)</script>`;
    expect(render(copy, "html")).not.toContain("<script>alert(1)</script>");
  });
});

describe("unreachable sites", () => {
  it("returns a report with no pages instead of throwing", async () => {
    const r = await audit("http://127.0.0.1:9", { maxPages: 2, timeoutMs: 2000 });
    expect(r.pages[0].status).toBe(0);
    expect(r.pages[0].error).toBeTruthy();
    expect(r.score.total).toBeLessThan(40);
  });
});
