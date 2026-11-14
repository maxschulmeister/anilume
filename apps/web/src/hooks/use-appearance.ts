import { useCallback, useLayoutEffect, useState } from "react";
import { useMedia } from "@/hooks/use-media";
import { isDark } from "@/lib/appearance";
import { loadAppearance, saveAppearance } from "@/lib/storage";

/**
 * Light or dark mode for the app, the strips and the preview. The first value comes from the system;
 * a choice is kept. The page gets the class "dark" in dark mode.
 */
export function useDarkMode() {
  const [appearance, setAppearance] = useState(loadAppearance);
  const systemIsDark = useMedia("(prefers-color-scheme: dark)");
  const dark = isDark(appearance, systemIsDark);

  useLayoutEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("dark", dark);
    // The bar of the browser gets the page background.
    const background = getComputedStyle(root).getPropertyValue("--background").trim();
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", background);
  }, [dark]);

  const setDark = useCallback((next: boolean) => {
    const appearance = next ? "dark" : "light";
    saveAppearance(appearance);
    setAppearance(appearance);
  }, []);

  return [dark, setDark] as const;
}
