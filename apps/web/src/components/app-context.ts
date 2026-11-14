import type { Config } from "@color/engine";
import { createContext, useContext } from "react";
import type { EngineState } from "@/lib/engine-protocol";

export interface AppState extends EngineState {
  readonly config: Config;
  /** Changes the config. Edits with the same key that follow each other fast are one undo step. */
  readonly update: (change: (config: Config) => Config, key?: string) => void;
}

export const AppContext = createContext<AppState | null>(null);

export function useApp(): AppState {
  const state = useContext(AppContext);
  if (!state) throw new Error("useApp needs the AppContext");
  return state;
}
