import { useCallback, useLayoutEffect, useState } from "react";
import { useMedia } from "@/hooks/use-media";
import { isDark, type Appearance } from "@/lib/appearance";
import { loadAppearance, saveAppearance } from "@/lib/storage";

/** The mode of the app: system, light or dark, and whether the page is dark now. The page gets the class "dark" in dark mode. */
export function useAppearance() {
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

  const change = useCallback((next: Appearance) => {
    saveAppearance(next);
    setAppearance(next);
  }, []);

  return [appearance, change, dark] as const;
}
