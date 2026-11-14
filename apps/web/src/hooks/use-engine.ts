import type { Config } from "@color/engine";
import { useEffect, useRef, useState } from "react";
import { createScheduler, initialEngineState, type EngineResponse, type EngineState } from "@/lib/engine-protocol";

/** Runs the engine in a worker for each new config. The page stays free while the engine works. */
export function useEngine(config: Config): EngineState {
  const [state, setState] = useState<EngineState>(initialEngineState);
  const scheduler = useRef<ReturnType<typeof createScheduler> | null>(null);

  useEffect(() => {
    const worker = new Worker(new URL("../lib/engine.worker.ts", import.meta.url), { type: "module" });
    const current = createScheduler((request) => worker.postMessage(request), setState);
    worker.addEventListener("message", (event: MessageEvent<EngineResponse>) => current.receive(event.data));
    worker.addEventListener("error", () => {
      // The worker is gone: send no more configs, so the page does not wait for a result.
      scheduler.current = null;
      setState((previous) => ({ ...previous, isPending: false, error: "The color engine stopped. Load the page again" }));
    });
    scheduler.current = current;
    return () => {
      worker.terminate();
      scheduler.current = null;
    };
  }, []);

  useEffect(() => {
    scheduler.current?.request(config);
  }, [config]);

  return state;
}
