import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { main, parseArgs } from "../src/cli.js";
import { parseLlmsTxt } from "../src/llmstxt.js";
import { badSite, goodSite, serve } from "./fixtures/sites.js";

let good: Awaited<ReturnType<typeof serve>>;
let bad: Awaited<ReturnType<typeof serve>>;
beforeAll(async () => {
  good = await serve(goodSite);
  bad = await serve(badSite);
});
afterAll(async () => {
  await good.close();
  await bad.close();
});

async function run(...args: string[]) {
  let out = "";
  let err = "";
  const code = await main(args, { out: (s) => void (out += s), err: (s) => void (err += s) });
  return { code, out, err };
}

describe("cli", () => {
  it("parses flags", () => {
    expect(parseArgs(["audit", "x.com", "--max-pages", "5", "--format=json", "--verbose"])).toEqual({
      flags: { "max-pages": "5", format: "json", verbose: true },
      positional: ["audit", "x.com"],
    });
    expect(() => parseArgs(["audit", "--out"])).toThrow(/needs a value/);
  });

  it("prints help and rejects unknown commands", async () => {
    expect((await run("--help")).out).toContain("crawlsight audit <url>");
    expect((await run()).code).toBe(1);
    const r = await run("nope");
    expect(r.code).toBe(1);
    expect(r.err).toContain('unknown command "nope"');
  });

  it("audits to JSON on stdout", async () => {
    const r = await run("audit", good.origin, "--format", "json", "--max-pages", "5");
    expect(r.code).toBe(0);
    expect(JSON.parse(r.out).score.grade).toBe("A");
  });

  it("fails under a threshold for CI", async () => {
    const r = await run("audit", bad.origin, "--fail-under", "70", "--quiet");
    expect(r.code).toBe(2);
    expect(r.err).toMatch(/below 70/);
    expect(r.out).toContain("Top fixes");
  });

  it("writes an HTML report to a file", async () => {
    const dir = mkdtempSync(join(tmpdir(), "crawlsight-"));
    const out = join(dir, "report.html");
    const r = await run("audit", good.origin, "--format", "html", "--out", out, "--quiet");
    expect(r.code).toBe(0);
    expect(readFileSync(out, "utf8")).toContain("AI search readiness");
  });

  it("drafts a valid llms.txt", async () => {
    const r = await run("llms-txt", good.origin, "--quiet");
    expect(r.code).toBe(0);
    expect(r.out.startsWith("# Answer engine optimisation\n")).toBe(true);
    expect(parseLlmsTxt(r.out).valid).toBe(true);
    expect(r.out).toContain(`${good.origin}/guide`);
  });

  it("prints a robots.txt snippet", async () => {
    const r = await run("robots-snippet", "--block-training");
    expect(r.out).toContain("User-agent: OAI-SearchBot");
    expect(r.out).toContain("User-agent: GPTBot\n");
  });

  it("reports an unreachable site clearly", async () => {
    const r = await run("audit", "http://127.0.0.1:9", "--quiet");
    expect(r.code).toBe(1);
    expect(r.err).toMatch(/could not load/);
  });
});
