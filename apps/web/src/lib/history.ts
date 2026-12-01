/** Edits with the same key that follow each other faster than this are one undo step. */
const COALESCE_MS = 1000;
const MAX_PAST = 100;

/** The undo history of a state that can be written as JSON. */
export interface History<T> {
  readonly past: readonly T[];
  readonly present: T;
  readonly future: readonly T[];
  /** The key and time of the last edit, to join the edits of one drag or one typed value. */
  readonly last?: { readonly key: string; readonly time: number };
}

export type HistoryAction<T> =
  /**
   * A key joins this edit with the edit before it, when that has the same key and is recent.
   * The edits of a gesture (one drag, with its own key) join also after a pause.
   */
  | { readonly type: "edit"; readonly change: (state: T) => T; readonly key?: string; readonly isGesture?: boolean; readonly time: number }
  | { readonly type: "undo" }
  | { readonly type: "redo" };

export const initialHistory = <T>(present: T): History<T> => ({ past: [], present, future: [] });

const same = <T>(a: T, b: T) => JSON.stringify(a) === JSON.stringify(b);

export function historyReducer<T>(state: History<T>, action: HistoryAction<T>): History<T> {
  switch (action.type) {
    case "edit": {
      const present = action.change(state.present);
      if (same(state.present, present)) return state;
      const joins =
        action.key !== undefined && state.last?.key === action.key && (action.isGesture || action.time - state.last.time < COALESCE_MS) && state.past.length > 0;
      return {
        past: joins ? state.past : [...state.past, state.present].slice(-MAX_PAST),
        present,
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
