#!/usr/bin/env node
/** Copy repo-root shared/*.ts into backend/src/shared for tsc (single source of truth: /shared). */
const fs = require("fs");
const path = require("path");

const repoShared = path.resolve(__dirname, "../../shared");
const dest = path.resolve(__dirname, "../src/shared");

if (!fs.existsSync(repoShared)) {
  console.error("[sync-shared] missing", repoShared);
  process.exit(1);
}
fs.mkdirSync(dest, { recursive: true });
const files = fs.readdirSync(repoShared).filter((f) => f.endsWith(".ts"));
for (const f of files) {
  fs.copyFileSync(path.join(repoShared, f), path.join(dest, f));
}
console.log(`[sync-shared] copied ${files.length} file(s) to src/shared`);
