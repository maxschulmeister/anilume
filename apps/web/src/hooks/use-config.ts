import type { Config, ShadcnRoles } from "@color/engine";
import { useCallback, useEffect, useReducer, useState } from "react";
import { defaultConfig } from "@/lib/defaults";
import { historyReducer, initialHistory } from "@/lib/history";
import { loadLastConfig, saveLastConfig } from "@/lib/storage";
import { decodeConfig, decodeRoles, encodeConfig, encodeRoles, readConfigJson } from "@/lib/url";

/** What undo and redo change: the config and the palettes that the user chose for the shadcn/ui roles. */
export interface Work {
  readonly config: Config;
  readonly roles: ShadcnRoles;
}

/** The parameters of the link. Undefined: the parameter is not there. */
export interface Link {
  readonly c: string | undefined;
  readonly r: string | undefined;
  /** A plain JSON config. The app reads it, then writes the config in `c` and removes this parameter. */
  readonly config?: string | undefined;
}

const defaultJson = JSON.stringify(defaultConfig);

/** The link of a state: no config parameter for the default config, no roles parameter without chosen roles. */
const linkOf = ({ config, roles }: Work): Link => ({
  c: JSON.stringify(config) === defaultJson ? undefined : encodeConfig(config),
  r: encodeRoles(roles),
  config: undefined,
});

/** Reads the first state from the link. A bad config gives the last valid config and a message. */
function readLink(link: Link): { work: Work; problem?: string } {
  const roles = decodeRoles(link.r);
  if (link.c === undefined && link.config === undefined) return { work: { config: defaultConfig, roles } };
  const decoded = link.config !== undefined ? readConfigJson(link.config) : decodeConfig(link.c!);
  if (decoded.ok) return { work: { config: decoded.config, roles } };
  return { work: { config: loadLastConfig() ?? defaultConfig, roles }, problem: decoded.message };
}

/**
 * The config and the chosen roles, with undo and redo. The link follows them:
 * `setLink` gets the parameters for the link.
 */
export function useConfig(link: Link, setLink: (link: Link) => void) {
  const [first] = useState(() => readLink(link));
  const [linkProblem, setLinkProblem] = useState(first.problem);
  const [history, dispatch] = useReducer(historyReducer<Work>, first.work, initialHistory);
  const work = history.present;

  // A drag gives many edits each second. The link and the storage wait until the edits stop,
  // because browsers limit how often a page can change its link.
  useEffect(() => {
    const timer = setTimeout(() => {
      const next = linkOf(work);
      if (next.c !== link.c || next.r !== link.r || link.config !== undefined) setLink(next);
      saveLastConfig(work.config);
    }, 300);
    return () => clearTimeout(timer);
  }, [work, link.c, link.r, link.config, setLink]);

  /** Changes the config and the roles. Edits with the same key that follow each other fast, or that are one gesture, are one undo step. */
  const edit = useCallback(
    (change: (work: Work) => Work, key?: string, isGesture?: boolean) =>
      dispatch({ type: "edit", change, time: Date.now(), ...(key === undefined ? {} : { key }), ...(isGesture ? { isGesture } : {}) }),
    [],
  );

  return {
    config: work.config,
    roles: work.roles,
    edit,
    undo: useCallback(() => dispatch({ type: "undo" }), []),
    redo: useCallback(() => dispatch({ type: "redo" }), []),
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
    /** The link of the newest state. The link in the address bar can be up to 300 ms older. */
    shareLink: useCallback(() => {
      const url = new URL(window.location.href);
      for (const [key, value] of Object.entries(linkOf(work))) {
        if (value === undefined) url.searchParams.delete(key);
        else url.searchParams.set(key, value);
      }
      return url.href;
    }, [work]),
    linkProblem,
    dismissLinkProblem: useCallback(() => setLinkProblem(undefined), []),
  };
}
