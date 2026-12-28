// Inside the Extension canvas, pages that would open elsewhere become new cards on the board.
import { isEmbedMode, isFramedWindow } from "./embedMode";

export const EMBED_OPEN_MESSAGE = "mrp-embed-open";

type To = string | number | { pathname?: string; search?: string } | null;
type Router = {
  state: { location: { pathname: string } };
  // The router overloads navigate, so keep the signature loose here.
  navigate: (...args: any[]) => Promise<void>;
};

/** App path ("/sales-orders/edit/5") for a same-origin page link, otherwise null. */
export function boardPath(url: string): string | null {
  if (!url || url === "about:blank") return null;
  let target: URL;
  try {
    target = new URL(url, window.location.origin);
  } catch {
    return null;
  }
  if (target.origin !== window.location.origin) return null;
  const path = target.pathname.replace(/^\/app(?=\/|$)/, "") || "/";
  // Files and API downloads keep their normal behaviour.
  if (/^\/(api|uploads|files|login)(\/|$)/.test(path) || /\.\w{2,5}$/.test(path) || path === "/") return null;
  return path + target.search;
}

export function openPagesOnBoard(router: Router) {
  if (!isFramedWindow() || !isEmbedMode()) return;
  const send = (path: string) =>
    window.parent.postMessage({ type: EMBED_OPEN_MESSAGE, path }, window.location.origin);

  // useNavigate and <Link> both end up in router.navigate.
  const navigate = router.navigate.bind(router);
  router.navigate = (to: To, options?: { replace?: boolean }) => {
    const pathname = typeof to === "string" ? to.split(/[?#]/)[0] : typeof to === "object" ? to?.pathname : "";
    const path = !options?.replace && pathname?.startsWith("/") ? boardPath(typeof to === "string" ? to : `${pathname}${(to as { search?: string }).search ?? ""}`) : null;
    if (path) {
      const here = router.state.location.pathname.replace(/^\/app(?=\/|$)/, "");
      const next = path.split("?")[0];
      // Same record (tabs, preview) or saving a new record stays in this card.
      // From a list, opening a record is a new card; within a record it stays put.
      const onRecord = /\/\d+(\/|$)/.test(here);
      const same =
        next === here || (onRecord && (next.startsWith(`${here}/`) || here.startsWith(`${next}/`))) || /\/(new|create|add)$/.test(here);
      if (!same) {
        send(path);
        return Promise.resolve();
      }
    }
    return navigate(to, options);
  };

  const open = window.open.bind(window);
  window.open = (url?: string | URL, target?: string, features?: string) => {
    const path = boardPath(String(url ?? ""));
    if (path) {
      send(path);
      return null;
    }
    return open(url, target, features);
  };

  document.addEventListener(
    "click",
    (event) => {
      const link = (event.target as Element | null)?.closest?.("a[target='_blank']");
      const path = link ? boardPath(link.getAttribute("href") ?? "") : null;
      if (!path) return;
      event.preventDefault();
      event.stopPropagation();
      send(path);
    },
    true
  );
}
