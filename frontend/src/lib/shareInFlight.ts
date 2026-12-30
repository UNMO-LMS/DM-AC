/**
 * Share one in-flight GET between callers that ask for the same thing at the same time
 * (e.g. several sidebars on the Sales Order page mounting together). Nothing is cached once
 * the request settles, so later calls — like a refresh after saving — always hit the server.
 * Each caller gets its own copy, so one component mutating the result can't affect another.
 */
const pending = new Map<string, Promise<unknown>>();

const copy = <T,>(value: T): T => {
  try {
    return typeof structuredClone === "function" ? structuredClone(value) : value;
  } catch {
    return value;
  }
};

export function shareInFlight<T>(key: string, run: () => Promise<T>): Promise<T> {
  let request = pending.get(key) as Promise<T> | undefined;
  if (!request) {
    request = run().finally(() => {
      if (pending.get(key) === request) pending.delete(key);
    });
    pending.set(key, request);
  }
  return request.then(copy);
}
