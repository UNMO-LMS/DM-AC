export const EXTENSION_TOUR_VIDEO_URL = "/help/extension-tour.mp4";

const SEEN_KEY = "mrp_extension_tour_seen";

export function hasSeenExtensionTour(): boolean {
  try {
    return window.localStorage.getItem(SEEN_KEY) === "1";
  } catch {
    return true;
  }
}

export function markExtensionTourSeen(): void {
  try {
    window.localStorage.setItem(SEEN_KEY, "1");
  } catch {
    /* ignore */
  }
}

export async function probeExtensionTourVideo(): Promise<boolean> {
  try {
    const response = await fetch(EXTENSION_TOUR_VIDEO_URL, { method: "HEAD" });
    return response.ok;
  } catch {
    return false;
  }
}