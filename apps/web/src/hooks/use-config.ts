import type { Config } from "@color/engine";
import { useCallback, useEffect, useReducer, useState } from "react";
import { defaultConfig } from "@/lib/defaults";
import { historyReducer, initialHistory } from "@/lib/history";
import { loadLastConfig, saveLastConfig } from "@/lib/storage";
import { decodeConfig, encodeConfig } from "@/lib/url";

const defaultJson = JSON.stringify(defaultConfig);

/** The text for the link: undefined for the default config. */
const linkText = (config: Config) => (JSON.stringify(config) === defaultJson ? undefined : encodeConfig(config));

/** Reads the first config from the link. A bad link gives the last valid config and a message. */
function readLink(text: string | undefined): { config: Config; problem?: string } {
  if (text === undefined) return { config: defaultConfig };
  const decoded = decodeConfig(text);
  if (decoded.ok) return { config: decoded.config };
  return { config: loadLastConfig() ?? defaultConfig, problem: decoded.message };
}

/**
 * The config, with undo and redo. The link follows the config:
 * `setLink` gets the text for the link, or undefined for the default config.
 */
export function useConfig(link: string | undefined, setLink: (text: string | undefined) => void) {
  const [first] = useState(() => readLink(link));
  const [linkProblem, setLinkProblem] = useState(first.problem);
  const [history, dispatch] = useReducer(historyReducer, first.config, initialHistory);
  const config = history.present;

  // A drag gives many edits each second. The link and the storage wait until the edits stop,
  // because browsers limit how often a page can change its link.
  useEffect(() => {
    const timer = setTimeout(() => {
      const text = linkText(config);
      if (text !== link) setLink(text);
      saveLastConfig(config);
    }, 300);
    return () => clearTimeout(timer);
  }, [config, link, setLink]);

  /** Changes the config. Edits with the same key that follow each other fast are one undo step. */
  const update = useCallback(
    (change: (config: Config) => Config, key?: string) =>
      dispatch({ type: "edit", change, time: Date.now(), ...(key === undefined ? {} : { key }) }),
    [],
  );

  return {
    config,
    update,
    undo: useCallback(() => dispatch({ type: "undo" }), []),
    redo: useCallback(() => dispatch({ type: "redo" }), []),
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
    /** The link of the newest config. The link in the address bar can be up to 300 ms older. */
    shareLink: useCallback(() => {
      const url = new URL(window.location.href);
      const text = linkText(config);
      if (text === undefined) url.searchParams.delete("c");
      else url.searchParams.set("c", text);
      return url.href;
    }, [config]),
    linkProblem,
    dismissLinkProblem: useCallback(() => setLinkProblem(undefined), []),
  };
}
