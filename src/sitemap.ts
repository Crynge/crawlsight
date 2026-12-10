export interface SitemapEntry { loc: string; lastmod?: string }

/** Parse a urlset or sitemapindex. Returns page entries and child sitemap URLs. */
export function parseSitemap(xml: string): { urls: SitemapEntry[]; sitemaps: string[] } {
  const urls: SitemapEntry[] = [];
  const sitemaps: string[] = [];
  const isIndex = /<sitemapindex[\s>]/i.test(xml);
  const blockRe = isIndex ? /<sitemap>([\s\S]*?)<\/sitemap>/gi : /<url>([\s\S]*?)<\/url>/gi;
  for (const m of xml.matchAll(blockRe)) {
    const loc = m[1].match(/<loc>\s*(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?\s*<\/loc>/i)?.[1]?.trim();
    if (!loc) continue;
    const decoded = loc.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'");
    if (isIndex) sitemaps.push(decoded);
    else urls.push({ loc: decoded, lastmod: m[1].match(/<lastmod>\s*([^<]+?)\s*<\/lastmod>/i)?.[1] });
  }
  return { urls, sitemaps };
}
