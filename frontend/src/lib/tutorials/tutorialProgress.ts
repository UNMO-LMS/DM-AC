const STORAGE_KEY = "ampra_tutorial_completed";

/** Optional analytics — tours are on-demand and not gated by this list. */
export function loadCompletedScreens(): string[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((id) => typeof id === "string") : [];
  } catch {
    return [];
  }
}

export function markScreenComplete(screenId: string): void {
  const current = loadCompletedScreens();
  if (current.includes(screenId)) return;
  localStorage.setItem(STORAGE_KEY, JSON.stringify([...current, screenId]));
}

// Future: swap to API-backed persistence without changing call sites.
// export async function loadCompletedScreensFromApi(): Promise<string[]> { ... }
// export async function markScreenCompleteOnApi(screenId: string): Promise<void> { ... }
