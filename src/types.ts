import type { BotAccess } from "./robots.js";
import type { LlmsTxtCheck } from "./llmstxt.js";
import type { PageAnalysis } from "./page.js";

export interface PageResult {
  url: string;
  finalUrl: string;
  status: number;
  ms: number;
  bytes: number;
  contentType?: string;
  noindex: boolean;
  xRobotsTag?: string;
  error?: string;
  analysis?: PageAnalysis;
}

export interface AuditData {
  url: string;
  origin: string;
  startedAt: string;
  durationMs: number;
  userAgent: string;
  robots: { present: boolean; status: number; bots: BotAccess[]; sitemaps: string[] };
  llms: LlmsTxtCheck & { checkedLinks?: number };
  sitemap: { present: boolean; urls: number; source?: string; errors: string[] };
  pages: PageResult[];
  skipped: { url: string; reason: string }[];
}
