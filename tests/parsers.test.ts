import { describe, expect, it } from "vitest";
import { parseRobots, isAllowed, checkAiBots, suggestRobots, AI_BOTS } from "../src/robots.js";
import { parseLlmsTxt, generateLlmsTxt, linksIn } from "../src/llmstxt.js";
import { parseSitemap } from "../src/sitemap.js";
import { checkJsonLd } from "../src/schema.js";

describe("robots.txt", () => {
  const robots = parseRobots(`# comment
User-agent: GPTBot
User-agent: CCBot
Disallow: /

User-agent: *
Disallow: /private
Allow: /private/press
Disallow: /*.pdf$

Sitemap: https://ex.com/sitemap.xml`);

  it("groups agents and reads sitemaps", () => {
    expect(robots.groups).toHaveLength(2);
    expect(robots.groups[0].agents).toEqual(["gptbot", "ccbot"]);
    expect(robots.sitemaps).toEqual(["https://ex.com/sitemap.xml"]);
  });

  it("applies the longest match, with Allow winning ties", () => {
    expect(isAllowed(robots, "Googlebot", "/private/x").allowed).toBe(false);
    expect(isAllowed(robots, "Googlebot", "/private/press/kit").allowed).toBe(true);
    expect(isAllowed(robots, "Googlebot", "/files/a.pdf").allowed).toBe(false);
    expect(isAllowed(robots, "Googlebot", "/files/a.pdfx").allowed).toBe(true);
    expect(isAllowed(robots, "GPTBot/1.2", "/anything").allowed).toBe(false);
  });

  it("merges the longest matching token, even when a shorter one is listed first", () => {
    const grouped = parseRobots(`User-agent: Applebot
User-agent: Applebot-Extended
Disallow: /shared

User-agent: Applebot
Disallow: /search-only

User-agent: Applebot-Extended
Disallow: /training-only

User-agent: *
Disallow: /fallback`);
    expect(isAllowed(grouped, "APPLEBOT-EXTENDED/1.0", "/training-only")).toMatchObject({ allowed: false, group: "applebot-extended" });
    expect(isAllowed(grouped, "Applebot-Extended", "/search-only")).toMatchObject({ allowed: true, group: "applebot-extended" });
    expect(isAllowed(grouped, "Applebot-Extended", "/shared").allowed).toBe(false);
    expect(isAllowed(grouped, "Applebot", "/search-only").allowed).toBe(false);
    expect(isAllowed(grouped, "Applebot", "/training-only").allowed).toBe(true);
    expect(isAllowed(grouped, "OtherBot", "/fallback").allowed).toBe(false);
  });

  it("checks each AI bot against its own group", () => {
    const access = checkAiBots(robots);
    expect(access.find((b) => b.token === "GPTBot")!.allowed).toBe(false);
    expect(access.find((b) => b.token === "OAI-SearchBot")!.allowed).toBe(true);
    expect(checkAiBots(null).every((b) => b.allowed)).toBe(true);
  });

  it("treats an empty Disallow as allow-all", () => {
    expect(isAllowed(parseRobots("User-agent: *\nDisallow:\n"), "x", "/a").allowed).toBe(true);
  });

  it("suggests a block that never blocks search bots", () => {
    const text = suggestRobots(true);
    const parsed = parseRobots(text);
    for (const b of AI_BOTS) expect(isAllowed(parsed, b.token, "/").allowed).toBe(b.purpose !== "training");
    expect(suggestRobots(false)).not.toContain("Disallow");
  });
});

describe("llms.txt", () => {
  it("parses a valid file", () => {
    const r = parseLlmsTxt("# Site\n\n> Summary here.\n\n## Docs\n\n- [A](https://x.com/a): note\n- [B](/b)\n\n## Optional\n\n- [C](https://x.com/c)\n");
    expect(r.valid).toBe(true);
    expect(r.title).toBe("Site");
    expect(r.summary).toBe("Summary here.");
    expect(r.sections).toEqual([{ name: "Docs", links: 2 }, { name: "Optional", links: 1 }]);
    expect(r.links).toBe(3);
  });

  it("flags a file without an H1 or links", () => {
    const r = parseLlmsTxt("Some text\n## Docs\nno links\n");
    expect(r.valid).toBe(false);
    expect(r.issues.join(" ")).toMatch(/H1/);
  });

  it("extracts links and generates a draft grouped by section", () => {
    expect(linksIn("- [A](https://x.com/a)\n- [B](/b): c")).toEqual(["https://x.com/a", "/b"]);
    const draft = generateLlmsTxt("Acme", "Acme makes things.", [
      { url: "https://acme.com/blog/one", title: "One", description: "First post" },
      { url: "https://acme.com/docs/start", title: "Start [here]" },
      { url: "https://acme.com/about", title: "About" },
    ]);
    expect(draft.startsWith("# Acme\n\n> Acme makes things.")).toBe(true);
    expect(draft.indexOf("## Docs")).toBeLessThan(draft.indexOf("## Blog"));
    expect(draft).toContain("- [Start here](https://acme.com/docs/start)");
    expect(parseLlmsTxt(draft).valid).toBe(true);
  });
});

describe("sitemap", () => {
  it("reads urlsets and indexes", () => {
    expect(parseSitemap(`<urlset><url><loc> https://a.com/x </loc><lastmod>2026-01-01</lastmod></url><url><loc>https://a.com/y?a=1&amp;b=2</loc></url></urlset>`).urls).toEqual([
      { loc: "https://a.com/x", lastmod: "2026-01-01" },
      { loc: "https://a.com/y?a=1&b=2" },
    ]);
    expect(parseSitemap(`<sitemapindex><sitemap><loc>https://a.com/s1.xml</loc></sitemap></sitemapindex>`).sitemaps).toEqual(["https://a.com/s1.xml"]);
  });
});

describe("JSON-LD", () => {
  it("flattens graphs and reports missing properties", () => {
    const r = checkJsonLd([JSON.stringify({ "@graph": [{ "@type": "Article", headline: "h", author: "a" }, { "@type": ["Organization"], name: "o", url: "u", logo: "l", sameAs: ["https://x.org"] }] }), "{bad"]);
    expect(r.types).toEqual(["Article", "Organization"]);
    expect(r.items[0].missing).toEqual(["datePublished", "dateModified", "image"]);
    expect(r.items[1].missing).toEqual([]);
    expect(r.errors).toHaveLength(1);
  });
});
