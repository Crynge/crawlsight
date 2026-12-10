// Use Crawlsight as a library: audit a site and print the three biggest fixes.
// node examples/library.mjs https://example.com
import { audit } from "../dist/index.js"; // or "crawlsight" once installed

const report = await audit(process.argv[2] ?? "https://example.com", { maxPages: 10 });
console.log(`${report.origin}: ${report.score.total}/100 (${report.score.grade})`);
for (const fix of report.score.fixes.slice(0, 3)) console.log(`- [${fix.priority}] ${fix.message}`);
