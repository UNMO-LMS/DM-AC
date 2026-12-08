/**
 * Reply-content assertions for canonical E2E AI tests.
 */
import type { AiChatResult } from "../src/services/aiService";
import type { E2eAssertion } from "./aiCanonicalGuideParser";

export interface AssertionResult {
  pass: boolean;
  detail?: string;
}

export function evaluateAssertions(
  result: AiChatResult,
  assertions: E2eAssertion[]
): AssertionResult {
  if (!assertions.length) {
    return result.ok && result.reply ? { pass: true } : { pass: false, detail: "no reply" };
  }

  for (const a of assertions) {
    const r = evaluateOne(result, a);
    if (!r.pass) return r;
  }
  return { pass: true };
}

function toJsRegex(pattern: string): RegExp {
  let body = pattern;
  let flags = "i";
  const inline = body.match(/^\(\?([a-z]+)\)/);
  if (inline) {
    const f = inline[1];
    if (f.includes("i")) flags = "i";
    else flags = "";
    body = body.slice(inline[0].length);
  }
  return new RegExp(body, flags || undefined);
}

function evaluateOne(result: AiChatResult, a: E2eAssertion): AssertionResult {
  switch (a.type) {
    case "ok":
      return result.ok
        ? { pass: true }
        : { pass: false, detail: `ok=false error=${result.error ?? "unknown"}` };

    case "context":
      return result.contextType === a.value
        ? { pass: true }
        : {
            pass: false,
            detail: `contextType=${result.contextType ?? "none"}, expected ${a.value}`,
          };

    case "min_length": {
      const min = Number(a.value);
      const len = result.reply?.length ?? 0;
      return len >= min
        ? { pass: true }
        : { pass: false, detail: `reply length ${len} < ${min}` };
    }

    case "contains": {
      const hay = (result.reply ?? "").toLowerCase();
      const needle = a.value.toLowerCase();
      return hay.includes(needle)
        ? { pass: true }
        : { pass: false, detail: `reply missing "${a.value}"` };
    }

    case "not_contains": {
      const hay = (result.reply ?? "").toLowerCase();
      const needle = a.value.toLowerCase();
      return !hay.includes(needle)
        ? { pass: true }
        : { pass: false, detail: `reply must not contain "${a.value}"` };
    }

    case "regex": {
      const re = toJsRegex(a.value);
      return re.test(result.reply ?? "")
        ? { pass: true }
        : { pass: false, detail: `reply did not match /${a.value}/` };
    }

    case "not_regex": {
      const re = toJsRegex(a.value);
      return !re.test(result.reply ?? "")
        ? { pass: true }
        : { pass: false, detail: `reply matched forbidden /${a.value}/` };
    }

    default:
      return { pass: false, detail: `unknown assertion type` };
  }
}
