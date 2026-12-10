/**
 * Copy src/templates to dist/templates so email templates work when running from dist (production).
 * Run after tsc as part of build.
 */
const fs = require("fs");
const path = require("path");

const projectRoot = path.join(__dirname, "..");
const srcTemplates = path.join(projectRoot, "src", "templates");
const distTemplates = path.join(projectRoot, "dist", "templates");

if (!fs.existsSync(srcTemplates)) {
  console.warn("scripts/copy-email-templates.js: src/templates not found, skipping.");
  process.exit(0);
}

if (!fs.existsSync(path.join(projectRoot, "dist"))) {
  console.warn("scripts/copy-email-templates.js: dist not found (run tsc first), skipping.");
  process.exit(0);
}

try {
  if (!fs.existsSync(distTemplates)) {
    fs.mkdirSync(distTemplates, { recursive: true });
  }
  const files = fs.readdirSync(srcTemplates);
  for (const f of files) {
    const src = path.join(srcTemplates, f);
    if (fs.statSync(src).isFile()) {
      fs.copyFileSync(src, path.join(distTemplates, f));
    }
  }
  console.log("Copied email templates to dist/templates");
} catch (err) {
  console.error("scripts/copy-email-templates.js error:", err.message);
  process.exit(1);
}
