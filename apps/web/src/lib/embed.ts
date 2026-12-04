import type { Config, Mode, PaletteResult } from "@color/engine";
import { exportCode } from "./roles.ts";
import { paletteSummaries, problemsOf } from "./table.ts";
import { limitProblem, readConfigJson } from "./url.ts";

// The app in an iframe, for example in the design panel of another site. The app posts its theme to the parent page
// after each result of the engine. The parent can ask for the theme again and can set the config.
//
// Parent to app: { type: "anilume:request" } and { type: "anilume:set-config", config }. The app takes a config only
// when it is a valid JSON config within the limits of the API, and when the engine can use it.
// App to parent: the `ThemeMessage`.

export interface ThemeMessage {
  readonly type: "anilume:theme";
  readonly version: 1;
  /** The share link of the config and the roles. */
  readonly link: string;
  readonly config: Config;
  /** The CSS of `/api/theme?format=css`. */
  readonly css: string;
  /** The palettes of `/api/theme`, in a short form. */
  readonly palettes: readonly { name: string; light: string[]; dark: string[]; categories: Record<string, number[]> }[];
  /** The problems of `/api/theme`, without the fixes. */
  readonly problems: readonly { palette: string; message: string; step?: number }[];
}

/** The theme for the parent page. `config` is the config of `result`; `mode` is the mode of the problems. */
export function themeMessage({ config, result, link, mode }: { config: Config; result: PaletteResult; link: string; mode: Mode }): ThemeMessage {
  return {
    type: "anilume:theme",
    version: 1,
    link,
    config,
    css: exportCode("css", config, result, {}),
    palettes: paletteSummaries(result),
    problems: Object.entries(problemsOf(config, result, mode)).flatMap(([palette, problems]) =>
      problems.map(({ message, step }) => ({ palette, message, ...(step === undefined ? {} : { step }) })),
    ),
  };
}

interface MessageTarget {
  postMessage(message: unknown, targetOrigin: string): void;
}

/** The parts of `window` that the bridge uses. A page that is not in an iframe is its own parent. */
export interface EmbedWindow extends MessageTarget {
  readonly parent: MessageTarget;
  addEventListener(type: "message", listener: (event: IncomingMessage) => void): void;
  removeEventListener(type: "message", listener: (event: IncomingMessage) => void): void;
}

/** The parts of a `MessageEvent` that the bridge reads. */
interface IncomingMessage {
  readonly source: unknown;
  readonly data: unknown;
}

/**
 * A config from the parent, as JSON: so it is a config that a link can hold (a Date, for example, is not), with the
 * length of a JSON config of a link and the limits of the API, which stop a config that takes minutes or never ends.
 */
function parentConfig(value: unknown): Config | undefined {
  let text: string | undefined;
  try {
    text = JSON.stringify(value);
  } catch {
    // A value that JSON cannot write: a BigInt or a cycle.
    return undefined;
  }
  if (text === undefined) return undefined;
  const read = readConfigJson(text);
  return read.ok && limitProblem(read.config) === undefined ? read.config : undefined;
}

interface EmbedHandlers {
  /** Runs the engine for a config from the parent. True: the engine can use it. */
  readonly check: (config: Config) => Promise<boolean>;
  /** Loads a config from the parent. */
  readonly onConfig: (config: Config) => void;
}

/**
 * Connects the app to the page that embeds it. Null when the page is not in an iframe.
 * Only messages from the parent count. Only the newest config from the parent counts.
 */
export function connectEmbed(win: EmbedWindow, { check, onConfig }: EmbedHandlers) {
  if (win.parent === win) return null;
  const parent = win.parent;
  let latest: ThemeMessage | undefined;
  let newest: Config | undefined;
  const post = (message: ThemeMessage) => parent.postMessage(message, "*");
  const onMessage = ({ source, data }: IncomingMessage) => {
    if (source !== parent || typeof data !== "object" || data === null || !("type" in data)) return;
    if (data.type === "anilume:request") {
      if (latest) post(latest);
    } else if (data.type === "anilume:set-config") {
      const config = parentConfig("config" in data ? data.config : undefined);
      if (!config) return;
      newest = config;
      void check(config).then((ok) => {
        if (ok && newest === config) onConfig(config);
      });
    }
  };
  win.addEventListener("message", onMessage);
  return {
    /** Posts the theme, and keeps it for a request. */
    post(message: ThemeMessage) {
      latest = message;
      post(message);
    },
    dispose() {
      win.removeEventListener("message", onMessage);
      newest = undefined;
    },
  };
}
