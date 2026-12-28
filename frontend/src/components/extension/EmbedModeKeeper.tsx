import { useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { EMBED_QUERY, isEmbedSearch, isFramedWindow } from "../../lib/embedMode";

/** Keep embed=1 on framed pages after redirects and in-frame navigation. */
export function EmbedModeKeeper() {
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    if (!isFramedWindow()) return;
    if (isEmbedSearch(location.search)) return;
    const params = new URLSearchParams(location.search);
    params.set(EMBED_QUERY, "1");
    const search = params.toString();
    navigate(
      { pathname: location.pathname, search: search ? `?${search}` : "", hash: location.hash },
      { replace: true }
    );
  }, [location.hash, location.pathname, location.search, navigate]);

  return null;
}
