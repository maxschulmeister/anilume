import { definePalette, type Config, type PaletteResult } from "@color/engine";

export interface EngineRequest {
  readonly id: number;
  readonly config: Config;
}

export type EngineResponse =
  | { readonly id: number; readonly ok: true; readonly result: PaletteResult }
  | { readonly id: number; readonly ok: false; readonly error: string };

/** The work of the worker: one request in, one response out. An engine error becomes a message. */
export function handleRequest(request: EngineRequest, run: (config: Config) => PaletteResult = definePalette): EngineResponse {
  try {
    return { id: request.id, ok: true, result: run(request.config) };
  } catch (error) {
    return { id: request.id, ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}

/** What the app shows: the last good result, the error of the newest config, and whether work is in progress. */
export interface EngineState {
  readonly result: PaletteResult | null;
  /** The config that made `result`. */
  readonly resultConfig: Config | null;
  readonly error: string | null;
  readonly isPending: boolean;
}

export const initialEngineState: EngineState = { result: null, resultConfig: null, error: null, isPending: true };

/**
 * Sends configs to the worker, one at a time. While the worker is busy, only the newest config waits;
 * older ones are dropped. A result always shows. An error shows only for the newest config.
 */
export function createScheduler(post: (request: EngineRequest) => void, onState: (state: EngineState) => void) {
  let state = initialEngineState;
  let nextId = 1;
  let inFlight: EngineRequest | null = null;
  let waiting: Config | null = null;

  const update = (patch: Partial<EngineState>) => onState((state = { ...state, ...patch }));
  const send = (config: Config) => {
    inFlight = { id: nextId++, config };
    post(inFlight);
  };

  return {
    request(config: Config) {
      if (inFlight) waiting = config;
      else send(config);
      // A new state makes a new render, so it comes only when the state changes.
      if (!state.isPending) update({ isPending: true });
    },
    receive(response: EngineResponse) {
      if (!inFlight || response.id !== inFlight.id) return;
      const config = inFlight.config;
      const next = waiting;
      inFlight = null;
      waiting = null;
      if (next) send(next);
      const isPending = next !== null;
      if (response.ok) update({ result: response.result, resultConfig: config, error: null, isPending });
      else if (!isPending) update({ error: response.error, isPending });
    },
  };
}
