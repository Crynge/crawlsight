/**
 * robots.txt parsing per RFC 9309: groups by user-agent, the most specific group wins, and within it
 * the longest matching rule wins with Allow beating Disallow on a tie. Supports `*` and `$`.
 */
export interface RobotsRule { allow: boolean; path: string }
export interface RobotsGroup { agents: string[]; rules: RobotsRule[] }
export interface Robots { groups: RobotsGroup[]; sitemaps: string[]; raw: string }

export type BotPurpose = "search" | "user" | "training";

/** AI crawlers worth checking. Purposes follow each operator's own documentation. */
export const AI_BOTS: { token: string; operator: string; purpose: BotPurpose; note: string }[] = [
  { token: "OAI-SearchBot", operator: "OpenAI", purpose: "search", note: "Shows your pages in ChatGPT search results" },
  { token: "ChatGPT-User", operator: "OpenAI", purpose: "user", note: "Fetches pages when a ChatGPT user asks" },
  { token: "GPTBot", operator: "OpenAI", purpose: "training", note: "Collects data for training OpenAI models" },
  { token: "Claude-SearchBot", operator: "Anthropic", purpose: "search", note: "Indexes pages for Claude's search results" },
  { token: "Claude-User", operator: "Anthropic", purpose: "user", note: "Fetches pages when a Claude user asks" },
  { token: "ClaudeBot", operator: "Anthropic", purpose: "training", note: "Collects data for training Anthropic models" },
  { token: "PerplexityBot", operator: "Perplexity", purpose: "search", note: "Indexes pages for Perplexity answers" },
  { token: "Perplexity-User", operator: "Perplexity", purpose: "user", note: "Fetches pages when a Perplexity user asks" },
  { token: "Googlebot", operator: "Google", purpose: "search", note: "Google Search, including AI Overviews and AI Mode" },
  { token: "Google-Extended", operator: "Google", purpose: "training", note: "Controls use in Gemini training and grounding" },
  { token: "Bingbot", operator: "Microsoft", purpose: "search", note: "Bing and Copilot answers" },
  { token: "Applebot", operator: "Apple", purpose: "search", note: "Siri and Spotlight suggestions" },
  { token: "Applebot-Extended", operator: "Apple", purpose: "training", note: "Controls use in Apple's AI training" },
  { token: "DuckAssistBot", operator: "DuckDuckGo", purpose: "search", note: "DuckDuckGo AI-assisted answers" },
  { token: "Meta-ExternalAgent", operator: "Meta", purpose: "training", note: "Collects data for Meta AI" },
  { token: "Amazonbot", operator: "Amazon", purpose: "search", note: "Alexa and Amazon answers" },
  { token: "CCBot", operator: "Common Crawl", purpose: "training", note: "Open dataset used by many model builders" },
  { token: "Bytespider", operator: "ByteDance", purpose: "training", note: "Collects data for ByteDance models" },
];

export function parseRobots(text: string): Robots {
  const groups: RobotsGroup[] = [];
  const sitemaps: string[] = [];
  let current: RobotsGroup | null = null;
  let lastWasAgent = false;
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.replace(/#.*/, "").trim();
    if (!line) continue;
    const idx = line.indexOf(":");
    if (idx === -1) continue;
    const key = line.slice(0, idx).trim().toLowerCase();
    const value = line.slice(idx + 1).trim();
    if (key === "user-agent") {
      if (!current || !lastWasAgent) {
        current = { agents: [], rules: [] };
        groups.push(current);
      }
      current.agents.push(value.toLowerCase());
      lastWasAgent = true;
    } else if (key === "allow" || key === "disallow") {
      lastWasAgent = false;
      if (!current) continue;
      if (key === "disallow" && value === "") continue;
      current.rules.push({ allow: key === "allow", path: value });
    } else if (key === "sitemap") {
      sitemaps.push(value);
    } else {
      lastWasAgent = false;
    }
  }
  return { groups, sitemaps, raw: text };
}

function ruleRegex(path: string): RegExp {
  const anchored = path.endsWith("$");
  const body = (anchored ? path.slice(0, -1) : path).split("*").map((s) => s.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*");
  return new RegExp("^" + body + (anchored ? "$" : ""));
}

/** The group that applies to a user agent: the longest matching agent token, else `*`. */
export function groupFor(robots: Robots, userAgent: string): RobotsGroup | null {
  const ua = userAgent.toLowerCase();
  let best: { g: RobotsGroup; len: number } | null = null;
  for (const g of robots.groups) {
    for (const a of g.agents) {
      if (a !== "*" && ua.includes(a) && (!best || a.length > best.len)) best = { g, len: a.length };
    }
  }
  if (best) {
    // Merge every group naming the same agent, as RFC 9309 asks.
    const token = best.g.agents.find((a) => ua.includes(a))!;
    const rules = robots.groups.filter((g) => g.agents.includes(token)).flatMap((g) => g.rules);
    return { agents: [token], rules };
  }
  const star = robots.groups.filter((g) => g.agents.includes("*"));
  return star.length ? { agents: ["*"], rules: star.flatMap((g) => g.rules) } : null;
}

export function isAllowed(robots: Robots, userAgent: string, path: string): { allowed: boolean; rule?: RobotsRule; group: string } {
  const g = groupFor(robots, userAgent);
  if (!g) return { allowed: true, group: "none" };
  let best: RobotsRule | undefined;
  for (const r of g.rules) {
    if (!ruleRegex(r.path).test(path)) continue;
    if (!best || r.path.length > best.path.length || (r.path.length === best.path.length && r.allow && !best.allow)) best = r;
  }
  if (path === "/robots.txt") return { allowed: true, group: g.agents[0] };
  return { allowed: best ? best.allow : true, rule: best, group: g.agents[0] };
}

export interface BotAccess { token: string; operator: string; purpose: BotPurpose; note: string; allowed: boolean; via: string; rule?: string }

export function checkAiBots(robots: Robots | null, path = "/"): BotAccess[] {
  return AI_BOTS.map((b) => {
    if (!robots) return { ...b, allowed: true, via: "no robots.txt" };
    const r = isAllowed(robots, b.token, path);
    return { ...b, allowed: r.allowed, via: r.group === "none" ? "no matching group" : `user-agent: ${r.group}`, rule: r.rule ? `${r.rule.allow ? "Allow" : "Disallow"}: ${r.rule.path}` : undefined };
  });
}

/** A robots.txt block that lets AI search and user-triggered fetchers in while leaving training to you. */
export function suggestRobots(blockTraining: boolean): string {
  const lines = ["# Let AI search engines and assistants read and cite the site"];
  for (const b of AI_BOTS.filter((x) => x.purpose !== "training")) lines.push(`User-agent: ${b.token}`);
  lines.push("Allow: /", "");
  if (blockTraining) {
    lines.push("# Restrict the listed training-related controls");
    lines.push("# Google-Extended also controls Gemini grounding.");
    lines.push("# Amazonbot is still allowed by this preset and may be used for AI training.");
    for (const b of AI_BOTS.filter((x) => x.purpose === "training")) lines.push(`User-agent: ${b.token}`);
    lines.push("Disallow: /", "");
  }
  return lines.join("\n");
}
