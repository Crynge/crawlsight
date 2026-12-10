import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";

type Route = { status?: number; type?: string; body: string; headers?: Record<string, string> };

const para = (n: number, seed: string) => Array.from({ length: n }, (_, i) => `${seed}${i}`).join(" ");

function article(origin: string, path: string, title: string, extra = ""): string {
  const ld = {
    "@context": "https://schema.org",
    "@graph": [
      { "@type": "Article", headline: title, author: { "@type": "Person", name: "Asha Rao" }, datePublished: "2026-10-01", dateModified: "2026-11-20", image: `${origin}/img.png` },
      { "@type": "Organization", name: "Good Co", url: origin, logo: `${origin}/logo.png`, sameAs: ["https://example.org/goodco"] },
    ],
  };
  return `<!doctype html><html lang="en"><head>
<title>${title} | Good Co</title>
<meta name="description" content="A clear explanation of ${title.toLowerCase()} with steps, examples and the trade-offs that matter in practice.">
<meta property="og:title" content="${title}"><meta property="og:image" content="${origin}/og.png">
<meta property="article:modified_time" content="2026-11-20">
<link rel="canonical" href="${origin}${path}">
<script type="application/ld+json">${JSON.stringify(ld)}</script>
</head><body><nav><a href="/">Home</a> <a href="/guide">Guide</a> <a href="/blog/answer-engines">Blog</a> <a href="/about">About</a></nav>
<main><h1>${title}</h1>
<p>${title} is the practice of making pages easy for AI answer engines to find, read and quote, so that a brand shows up inside generated answers.</p>
<h2>What does it involve?</h2><p>${para(60, "alpha")}</p>
<ul><li>Allow AI crawlers</li><li>Publish llms.txt</li><li>Add structured data</li></ul>
<h2>How do I start?</h2><p>${para(70, "beta")}</p>
<h3>Measure first</h3><p>${para(70, "gamma")}</p>
<h3>Then improve</h3><p>${para(70, "delta")}</p>
<table><tr><th>Step</th><th>Effort</th></tr><tr><td>robots.txt</td><td>Low</td></tr></table>
<img src="/img.png" alt="Diagram">${extra}
</main><footer>© Good Co</footer></body></html>`;
}

export function goodSite(origin: string): Record<string, Route> {
  return {
    "/robots.txt": { type: "text/plain", body: `User-agent: *\nAllow: /\nDisallow: /admin\n\nSitemap: ${origin}/sitemap.xml\n` },
    "/sitemap.xml": {
      type: "application/xml",
      body: `<?xml version="1.0"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${origin}/</loc></url><url><loc>${origin}/guide</loc><lastmod>2026-11-20</lastmod></url><url><loc>${origin}/blog/answer-engines</loc></url></urlset>`,
    },
    "/llms.txt": {
      type: "text/plain",
      body: `# Good Co\n\n> Good Co helps teams get cited by AI answer engines.\n\n## Guides\n\n- [AEO guide](${origin}/guide): How to start\n- [Answer engines](${origin}/blog/answer-engines)\n\n## Optional\n\n- [About](${origin}/about)\n`,
    },
    "/": { body: article(origin, "/", "Answer engine optimisation") },
    "/guide": { body: article(origin, "/guide", "Answer engine optimisation guide") },
    "/blog/answer-engines": { body: article(origin, "/blog/answer-engines", "How answer engines choose sources") },
    "/about": { body: article(origin, "/about", "About Good Co") },
    "/admin": { body: "<html><body>secret</body></html>" },
  };
}

export function badSite(origin: string): Record<string, Route> {
  return {
    "/robots.txt": {
      type: "text/plain",
      body: "User-agent: GPTBot\nUser-agent: OAI-SearchBot\nUser-agent: PerplexityBot\nUser-agent: ChatGPT-User\nDisallow: /\n\nUser-agent: *\nAllow: /\n",
    },
    "/": {
      body: `<!doctype html><html><head><title>App</title></head><body><div id="root"></div>
<script src="/a.js"></script><script src="/b.js"></script><script src="/c.js"></script><script src="/d.js"></script><script src="/e.js"></script>
<a href="/hidden">x</a><a href="/broken-json">y</a></body></html>`,
    },
    "/hidden": { headers: { "x-robots-tag": "noindex" }, body: `<html><body><h1>Hidden</h1><h1>Twice</h1><h4>Skip</h4><p>${para(20, "w")}</p><img src="a.png"></body></html>` },
    "/broken-json": { body: `<html lang="en"><head><title>Broken</title><script type="application/ld+json">{ not json</script></head><body><h1>Broken</h1><p>${para(40, "z")}</p><a href="/gone">gone</a></body></html>` },
    "/gone": { status: 404, body: "<html><body>Not found</body></html>" },
  };
}

export async function serve(make: (origin: string) => Record<string, Route>): Promise<{ origin: string; close: () => Promise<void>; hits: string[] }> {
  let routes: Record<string, Route> = {};
  const hits: string[] = [];
  const server: Server = createServer((req, res) => {
    const path = new URL(req.url ?? "/", "http://x").pathname;
    hits.push(path);
    const r = routes[path];
    if (!r) {
      res.writeHead(404, { "content-type": "text/html" });
      res.end("<html><body>Not found</body></html>");
      return;
    }
    res.writeHead(r.status ?? 200, { "content-type": r.type ?? "text/html; charset=utf-8", ...(r.headers ?? {}) });
    res.end(r.body);
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  routes = make(origin);
  return { origin, hits, close: () => new Promise((resolve) => server.close(() => resolve())) };
}
