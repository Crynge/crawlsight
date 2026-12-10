import type { AuditReport } from "../crawl.js";
import { renderText } from "./text.js";
import { renderMarkdown } from "./markdown.js";
import { renderHtml } from "./html.js";

export type Format = "text" | "json" | "markdown" | "html";
export const FORMATS: Format[] = ["text", "json", "markdown", "html"];

export function render(report: AuditReport, format: Format, opts: { verbose?: boolean } = {}): string {
  switch (format) {
    case "json":
      return JSON.stringify(report, (k, v) => (k === "raw" || k === "links" && Array.isArray(v) && v.length > 50 ? undefined : v), 2);
    case "markdown":
      return renderMarkdown(report);
    case "html":
      return renderHtml(report);
    default:
      return renderText(report, opts);
  }
}
export { renderText, renderMarkdown, renderHtml };
