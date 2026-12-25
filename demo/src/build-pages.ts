import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadDashboardState, renderDashboardHtml } from "./dashboard.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "../..");
const docsDir = path.join(repoRoot, "docs");

fs.mkdirSync(docsDir, { recursive: true });
const html = renderDashboardHtml(loadDashboardState(repoRoot));
fs.writeFileSync(path.join(docsDir, "index.html"), html, "utf8");
fs.writeFileSync(path.join(docsDir, ".nojekyll"), "", "utf8");
console.log("Built static GitHub Pages dashboard -> docs/index.html (" + html.length + " bytes)");
