import type { Config, Mode, PaletteResult } from "@color/engine";
import { useEffect, useEffectEvent, useRef } from "react";
import { connectEmbed, themeMessage } from "@/lib/embed";
import type { EngineRequest, EngineResponse } from "@/lib/engine-protocol";

interface EmbedProps {
  readonly config: Config;
  /** The result of the engine and the config that made it. */
  readonly result: PaletteResult | null;
  readonly resultConfig: Config | null;
  readonly mode: Mode;
  readonly shareLink: () => string;
  /** Loads a config from the parent page. */
  readonly onConfig: (config: Config) => void;
}

/**
 * In an iframe, posts the theme to the parent page when the engine has the result of the newest config, and loads
 * a config from the parent when the engine can use it.
 * The engine skips the configs of a drag that come while it works, so the posts follow its speed. Outside an iframe it does nothing.
 */
export function useEmbed({ config, result, resultConfig, mode, shareLink, onConfig }: EmbedProps) {
  const bridge = useRef<ReturnType<typeof connectEmbed>>(null);
  // One bridge for each mount: it keeps the newest theme for a request.
  const loadConfig = useEffectEvent(onConfig);

  useEffect(() => {
    // The check of a config from the parent runs in a worker of its own, so the theme on the screen stays.
    // A newer config stops the check of the older one.
    let checker: Worker | undefined;
    const check = (config: Config) =>
      new Promise<boolean>((resolve) => {
        checker?.terminate();
        const worker = new Worker(new URL("../lib/engine.worker.ts", import.meta.url), { type: "module" });
        checker = worker;
        const end = (ok: boolean) => {
          worker.terminate();
          resolve(ok);
        };
        worker.addEventListener("message", (event: MessageEvent<EngineResponse>) => end(event.data.ok));
        worker.addEventListener("error", () => end(false));
        worker.postMessage({ id: 0, config } satisfies EngineRequest);
      });
    const current = connectEmbed(window, { check, onConfig: (config) => loadConfig(config) });
    bridge.current = current;
    return () => {
      current?.dispose();
      checker?.terminate();
      bridge.current = null;
    };
  }, []);

  useEffect(() => {
    // An older result, or the last good result of a config that the engine cannot use, is not the theme of the config.
    if (!bridge.current || !result || resultConfig !== config) return;
    bridge.current.post(themeMessage({ config, result, link: shareLink(), mode }));
  }, [config, result, resultConfig, mode, shareLink]);
}
