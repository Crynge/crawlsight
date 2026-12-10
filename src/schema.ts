/** JSON-LD structured data: extraction and a light check of the properties answer engines lean on. */
export interface SchemaItem { type: string; props: string[]; missing: string[]; raw: unknown }
export interface SchemaCheck { items: SchemaItem[]; types: string[]; errors: string[] }

const RECOMMENDED: Record<string, string[]> = {
  Article: ["headline", "author", "datePublished", "dateModified", "image"],
  BlogPosting: ["headline", "author", "datePublished", "dateModified", "image"],
  NewsArticle: ["headline", "author", "datePublished", "dateModified", "image"],
  Organization: ["name", "url", "logo", "sameAs"],
  LocalBusiness: ["name", "address", "telephone", "openingHoursSpecification"],
  Product: ["name", "description", "offers", "brand"],
  SoftwareApplication: ["name", "applicationCategory", "offers"],
  FAQPage: ["mainEntity"],
  HowTo: ["name", "step"],
  BreadcrumbList: ["itemListElement"],
  WebSite: ["name", "url"],
  Person: ["name"],
  Event: ["name", "startDate", "location"],
  Recipe: ["name", "recipeIngredient", "recipeInstructions"],
};

function flatten(node: unknown, out: Record<string, unknown>[]): void {
  if (Array.isArray(node)) node.forEach((n) => flatten(n, out));
  else if (node && typeof node === "object") {
    const o = node as Record<string, unknown>;
    if (Array.isArray(o["@graph"])) flatten(o["@graph"], out);
    if (o["@type"]) out.push(o);
  }
}

export function checkJsonLd(blocks: string[]): SchemaCheck {
  const items: SchemaItem[] = [];
  const errors: string[] = [];
  for (const [i, text] of blocks.entries()) {
    let data: unknown;
    try {
      data = JSON.parse(text);
    } catch (e) {
      errors.push(`JSON-LD block ${i + 1} is not valid JSON (${(e as Error).message.slice(0, 80)})`);
      continue;
    }
    const nodes: Record<string, unknown>[] = [];
    flatten(data, nodes);
    for (const n of nodes) {
      const types = Array.isArray(n["@type"]) ? (n["@type"] as string[]) : [String(n["@type"])];
      for (const type of types) {
        const props = Object.keys(n).filter((k) => !k.startsWith("@"));
        const missing = (RECOMMENDED[type] ?? []).filter((p) => n[p] === undefined || n[p] === "" || (Array.isArray(n[p]) && !(n[p] as unknown[]).length));
        items.push({ type, props, missing, raw: n });
      }
    }
  }
  return { items, types: [...new Set(items.map((i) => i.type))], errors };
}
