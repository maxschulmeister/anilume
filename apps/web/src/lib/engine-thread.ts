// The engine thread of the local API. vite.config.ts imports this file: keep it without imports of the app.
// When a file that the config imports changes, the dev server restarts.
import type { Worker } from "node:worker_threads";

/**
 * The longest time of one engine run in the API. Normal configs take 0.01 to 4 s. Some configs inside all the
 * other limits take minutes: the time grows fast with the steps that have contrast limits.
 */
export const TIME_LIMIT_MS = 10_000;

/**
 * The most requests in the queue of the engine thread, with the one that runs. Each run has its own time limit
 * (a config must not fail because of the config before it), so a request waits 30 s or less before its run.
 */
export const QUEUE_LIMIT = 4;

/** The end of a request: the answer of the thread, the time limit, or a full queue. */
export type Outcome<T> = { readonly kind: "done"; readonly value: T } | { readonly kind: "time" } | { readonly kind: "busy" };

/**
 * Runs requests in one worker thread, one at a time, in their order. `start` makes the thread at the first request.
 * A run longer than `timeLimit` stops the thread; the next request makes a new one. The wait in the queue does not
 * count in the time limit. When `queueLimit` requests are in the queue, a request gets `busy` at once.
 */
export function createEngineThread<In, Out>(start: () => Worker, { timeLimit = TIME_LIMIT_MS, queueLimit = QUEUE_LIMIT } = {}) {
  let worker: Worker | undefined;
  let stale = false;
  let queued = 0;
  let last: Promise<unknown> = Promise.resolve();

  const stop = () => {
    void worker?.terminate();
    worker = undefined;
  };

  const runNow = (input: In) =>
    new Promise<Outcome<Out>>((resolve, reject) => {
      if (stale) stop();
      stale = false;
      const thread = (worker ??= start());
      const end = () => {
        clearTimeout(timer);
        thread.off("message", onMessage).off("error", onError).off("exit", onExit);
      };
      const onMessage = (value: Out) => {
        end();
        resolve({ kind: "done", value });
      };
      const onError = (error: Error) => {
        end();
        stop();
        reject(error);
      };
      const onExit = () => onError(new Error("The engine thread stopped."));
      const timer = setTimeout(() => {
        end();
        stop();
        resolve({ kind: "time" });
      }, timeLimit);
      thread.on("message", onMessage).on("error", onError).on("exit", onExit);
      thread.postMessage(input);
    });

  return {
    run(input: In): Promise<Outcome<Out>> {
      if (queued >= queueLimit) return Promise.resolve({ kind: "busy" });
      queued++;
      const outcome = last.then(() => runNow(input)).finally(() => queued--);
      last = outcome.catch(() => undefined);
      return outcome;
    },
    /** The next request gets a new thread, for example after an edit of the engine. */
    reset() {
      stale = true;
    },
    /** Stops the thread. */
    async close() {
      const thread = worker;
      worker = undefined;
      await thread?.terminate();
    },
  };
}
