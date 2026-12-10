import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { closeAllDropdowns } from "../../../lib/dropdownOpenManager";

/** Closes any open anchored dropdown when the route changes. */
export function DropdownRouteCloser() {
  const location = useLocation();
  useEffect(() => {
    closeAllDropdowns();
  }, [location.pathname, location.search, location.hash]);
  return null;
}