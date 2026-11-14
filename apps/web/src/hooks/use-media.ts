import { useCallback, useMemo, useSyncExternalStore } from "react";

/** Whether a media query matches now. */
export function useMedia(query: string): boolean {
  // One list for each query: a new subscribe function makes React subscribe again at each render.
  const list = useMemo(() => window.matchMedia(query), [query]);
  const subscribe = useCallback(
    (onChange: () => void) => {
      list.addEventListener("change", onChange);
      return () => list.removeEventListener("change", onChange);
    },
    [list],
  );
  return useSyncExternalStore(subscribe, () => list.matches);
}

/** The gamut to show colors in: P3 when the screen can show it. */
export const useGamut = () => (useMedia("(color-gamut: p3)") ? "p3" : "srgb");
