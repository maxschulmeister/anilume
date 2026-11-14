import { useCallback, useEffect, useState } from "react";

/** Copies text. `isCopied` is true for a short time after a copy. */
export function useCopy() {
  const [isCopied, setIsCopied] = useState(false);
  const [hasFailed, setHasFailed] = useState(false);

  useEffect(() => {
    if (!isCopied) return;
    const timer = setTimeout(() => setIsCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [isCopied]);

  const copy = useCallback(async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setIsCopied(true);
      setHasFailed(false);
    } catch {
      setHasFailed(true);
    }
  }, []);

  return { isCopied, hasFailed, copy };
}
