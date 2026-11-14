import type { Config } from "@color/engine";

/** Edits with the same key that follow each other faster than this are one undo step. */
const COALESCE_MS = 1000;
const MAX_PAST = 100;

export interface History {
  readonly past: readonly Config[];
  readonly present: Config;
  readonly future: readonly Config[];
  /** The key and time of the last edit, to join the edits of one drag or one typed value. */
  readonly last?: { readonly key: string; readonly time: number };
}

export type HistoryAction =
  /** A key joins this edit with the edit before it, when that has the same key and is recent. */
  | { readonly type: "edit"; readonly change: (config: Config) => Config; readonly key?: string; readonly time: number }
  | { readonly type: "undo" }
  | { readonly type: "redo" };

export const initialHistory = (present: Config): History => ({ past: [], present, future: [] });

const same = (a: Config, b: Config) => JSON.stringify(a) === JSON.stringify(b);

export function historyReducer(state: History, action: HistoryAction): History {
  switch (action.type) {
    case "edit": {
      const config = action.change(state.present);
      if (same(state.present, config)) return state;
      const joins =
        action.key !== undefined && state.last?.key === action.key && action.time - state.last.time < COALESCE_MS && state.past.length > 0;
      return {
        past: joins ? state.past : [...state.past, state.present].slice(-MAX_PAST),
        present: config,
        future: [],
        ...(action.key !== undefined ? { last: { key: action.key, time: action.time } } : {}),
      };
    }
    case "undo": {
      const previous = state.past.at(-1);
      if (!previous) return state;
      return { past: state.past.slice(0, -1), present: previous, future: [state.present, ...state.future] };
    }
    case "redo": {
      const [next, ...future] = state.future;
      if (!next) return state;
      return { past: [...state.past, state.present], present: next, future };
    }
  }
}
