/**
 * Parses amrpacore_ai_canonical_test_guide.md into structured E2E cases.
 */
import * as fs from "fs";
import * as path from "path";

export type AssertionType =
  | "contains"
  | "not_contains"
  | "regex"
  | "not_regex"
  | "min_length"
  | "context"
  | "ok";

export interface E2eAssertion {
  type: AssertionType;
  value: string;
}

export interface E2eCase {
  category: string;
  message: string;
  turn?: number;
  assertions: E2eAssertion[];
}

export interface E2eCategory {
  name: string;
  freshSession: boolean;
  multiTurn: boolean;
  cases: E2eCase[];
}

const GUIDE_PATH = path.join(__dirname, "guides", "amrpacore_ai_canonical_test_guide.md");

function parseAssertion(line: string): E2eAssertion | null {
  const m = line.match(/^-\s*(contains|not_contains|regex|not_regex|min_length|context|ok):\s*(.+)$/i);
  if (!m) return null;
  const type = m[1].toLowerCase() as AssertionType;
  let value = m[2].trim();
  if (type === "ok") value = value || "true";
  return { type, value };
}

function parseTurnMessage(heading: string): { turn?: number; message: string } {
  const turnMatch = heading.match(/^turn:(\d+)\s+(.+)$/i);
  if (turnMatch) {
    return { turn: Number(turnMatch[1]), message: turnMatch[2].trim() };
  }
  return { message: heading.trim() };
}

export function parseCanonicalGuide(guidePath: string = GUIDE_PATH): E2eCategory[] {
  const raw = fs.readFileSync(guidePath, "utf8");
  const lines = raw.split(/\r?\n/);
  const categories: E2eCategory[] = [];

  let current: E2eCategory | null = null;
  let currentCase: E2eCase | null = null;

  const flushCase = () => {
    if (current && currentCase) {
      current.cases.push(currentCase);
      currentCase = null;
    }
  };

  const flushCategory = () => {
    flushCase();
    if (current) categories.push(current);
    current = null;
  };

  for (const line of lines) {
    if (line.startsWith("## ")) {
      flushCategory();
      current = {
        name: line.slice(3).trim(),
        freshSession: false,
        multiTurn: false,
        cases: [],
      };
      continue;
    }

    if (!current) continue;

    if (line.startsWith("fresh_session:")) {
      current.freshSession = /yes|true/i.test(line.split(":")[1] ?? "");
      continue;
    }
    if (line.startsWith("multi_turn:")) {
      current.multiTurn = /yes|true/i.test(line.split(":")[1] ?? "");
      continue;
    }

    if (line.startsWith("### ")) {
      flushCase();
      const heading = line.slice(4).trim();
      const { turn, message } = parseTurnMessage(heading);
      currentCase = {
        category: current.name,
        message,
        turn,
        assertions: [],
      };
      continue;
    }

    if (line.startsWith("- ") && currentCase) {
      const assertion = parseAssertion(line);
      if (assertion) currentCase.assertions.push(assertion);
    }
  }

  flushCategory();
  return categories;
}

export function countGuideCases(categories: E2eCategory[]): number {
  return categories.reduce((n, c) => n + c.cases.length, 0);
}

export function getDefaultGuidePath(): string {
  return GUIDE_PATH;
}
