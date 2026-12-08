import fs from "fs";
import path from "path";
import dotenv from "dotenv";

/** Resolve paths relative to this file so env loads in monorepo + workspace runs. */
function envCandidates(): string[] {
  const cwd = process.cwd();
  const backendDir = path.resolve(__dirname, "..", "..");
  const repoRoot = path.resolve(backendDir, "..");
  const isProd = process.env.NODE_ENV === "production";
  const names = isProd ? [".env", ".env.production"] : [".env", ".env.local"];

  const dirs = [cwd, backendDir, repoRoot];
  const out: string[] = [];
  for (const dir of dirs) {
    for (const name of names) {
      out.push(path.join(dir, name));
    }
  }
  return [...new Set(out)];
}

export function loadEnv() {
  let loaded = false;
  for (const fullPath of envCandidates()) {
    if (fs.existsSync(fullPath)) {
      dotenv.config({ path: fullPath, override: loaded });
      loaded = true;
    }
  }
  if (!loaded) {
    console.warn(
      "[Env] No .env file found. Copy backend/.env.example to backend/.env and set JWT_SECRET."
    );
  }
}

loadEnv();
