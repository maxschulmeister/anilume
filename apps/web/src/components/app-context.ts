import type { Config, Mode, ShadcnRoles } from "@color/engine";
import { createContext, useContext } from "react";
import type { Work } from "@/hooks/use-config";
import type { EngineState } from "@/lib/engine-protocol";

export interface AppState extends EngineState {
  readonly config: Config;
  /** Changes the config. Edits with the same key that follow each other fast are one undo step. */
  readonly update: (change: (config: Config) => Config, key?: string) => void;
  /** The palettes that the user chose for the shadcn/ui roles. A role that is not here has its default. */
  readonly roles: ShadcnRoles;
  readonly setRoles: (roles: ShadcnRoles) => void;
  /** Changes the config and the roles in one undo step, for example at a palette rename. */
  readonly edit: (change: (work: Work) => Work, key?: string) => void;
  /** The mode on the screen: the strips, the preview and the app itself. */
  readonly mode: Mode;
  /**
   * True while the engine works on a newer config. A fix, a role choice and the export belong to the result,
   * so they wait.
   */
  readonly isStale: boolean;
}

export const AppContext = createContext<AppState | null>(null);

export function useApp(): AppState {
  const state = useContext(AppContext);
  if (!state) throw new Error("useApp needs the AppContext");
  return state;
}
