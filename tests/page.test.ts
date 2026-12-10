import { describe, expect, it } from "vitest";
import { analyzeHtml } from "../src/page.js";

const words = (n: number) => Array.from({ length: n }, (_, i) => `word${i}`).join(" ");

describe("analyzeHtml", () => {
  it("reads metadata, headings and content shape", () => {
    const a = analyzeHtml(
      "https://ex.com/post",
      `<html lang="en"><head><title> My   Post </title><meta name="description" content="About things">
<meta name="robots" content="index,follow"><meta name="author" content="Lee">
<meta property="og:title" content="OG"><meta property="og:image" content="/i.png"></head>
<body><nav><a href="/a">A</a> ${words(200)}</nav><main><h1>Post</h1><p>${words(30)}</p><h2>What is it?</h2><p>${words(100)}</p><h4>Deep</h4>
<ul><li>x</li></ul><img src="a.png"><img src="b.png" alt=""><a href="https://other.com/x">o</a><a href="/b#frag">b</a><a href="mailto:x@y">m</a></main>
<script>var t = "${words(50)}"</script></body></html>`,
    );
    expect(a.title).toBe("My Post");
    expect(a.lang).toBe("en");
    expect(a.noindex).toBe(false);
    expect(a.author).toBe("Lee");
    expect(a.h1).toEqual(["Post"]);
    expect(a.headingIssues[0]).toMatch(/Skips from H2 to H4/);
    expect(a.questionHeadings).toBe(1);
    expect(a.openingParagraphWords).toBe(30);
    expect(a.wordCount).toBeGreaterThan(130);
    expect(a.wordCount).toBeLessThan(150); // nav and script text excluded
    expect(a.lists).toBe(1);
    expect(a.images).toEqual({ total: 2, missingAlt: 1 });
    expect(a.links.sort()).toEqual(["https://ex.com/a", "https://ex.com/b"]);
    expect(a.jsDependent).toBe(false);
  });

  it("spots empty single-page-app shells and noindex", () => {
    const a = analyzeHtml("https://ex.com/", `<html><head><meta name="robots" content="noindex"></head><body><div id="root"></div><script src="/app.js"></script></body></html>`);
    expect(a.jsDependent).toBe(true);
    expect(a.noindex).toBe(true);
    expect(a.headingIssues).toContain("No H1");
  });

  it("takes dates and authors from JSON-LD", () => {
    const ld = JSON.stringify({ "@type": "BlogPosting", headline: "h", author: [{ "@type": "Person", name: "Kim" }], datePublished: "2026-01-02", dateModified: "2026-03-04" });
    const a = analyzeHtml("https://ex.com/", `<html><head><script type="application/ld+json">${ld}</script></head><body><h1>x</h1></body></html>`);
    expect(a.author).toBe("Kim");
    expect(a.published).toBe("2026-01-02");
    expect(a.modified).toBe("2026-03-04");
    expect(a.schema.types).toEqual(["BlogPosting"]);
  });
});
