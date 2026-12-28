import { useEffect, useRef, useState } from "react";
import { Moon, Sun } from "lucide-react";

const KEY = "mrp_extension_theme";

function readTheme(): "light" | "dark" {
  try {
    return window.localStorage.getItem(KEY) === "dark" ? "dark" : "light";
  } catch {
    return "light";
  }
}

export function ExtensionThemeToggle() {
  const [theme, setTheme] = useState(readTheme);
  const ref = useRef<HTMLButtonElement>(null);
  const dark = theme === "dark";

  useEffect(() => {
    ref.current?.closest(".extension-canvas-overlay")?.setAttribute("data-theme", theme);
    try {
      window.localStorage.setItem(KEY, theme);
    } catch {
      /* ignore */
    }
  }, [theme]);

  return (
    <button
      ref={ref}
      type="button"
      className="extension-theme"
      aria-label={dark ? "Switch to light theme" : "Switch to dark theme"}
      title={dark ? "Light theme" : "Dark theme"}
      onClick={() => setTheme(dark ? "light" : "dark")}
    >
      {dark ? <Sun size={16} /> : <Moon size={16} />}
    </button>
  );
}