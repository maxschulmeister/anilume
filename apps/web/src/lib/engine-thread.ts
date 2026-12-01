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
 * (a config must not fail because of the config before it), so a request waits about 30 s or less before its run:
 * 3 runs, and the start of a new thread after each run that the limit stopped.
 */
export const QUEUE_LIMIT = 4;

/** The end of a request: the answer of the thread, the time limit, or a full queue. */
export type Outcome<T> = { readonly kind: "done"; readonly value: T } | { readonly kind: "time" } | { readonly kind: "busy" };

/**
 * Runs requests in one worker thread, one at a time, in their order. `start` makes the thread at the first request;
 * the thread sends one message when it has loaded. A run longer than `timeLimit` stops the thread; the next request
 * makes a new one. The start of a thread and the wait in the queue do not count in the time limit. When `queueLimit`
 * requests are in the queue, a request gets `busy` at once.
 */
export function createEngineThread<In, Out>(start: () => Worker, { timeLimit = TIME_LIMIT_MS, queueLimit = QUEUE_LIMIT } = {}) {
  let worker: Worker | undefined;
  let stale = false;
  let closed = false;
  let queued = 0;
  let last: Promise<unknown> = Promise.resolve();

  const stop = () => {
    void worker?.terminate();
    worker = undefined;
  };

  /** The next message of the thread, or `time` after `ms`. An error or an exit of the thread stops it and rejects. */
  const receive = (thread: Worker, ms = Infinity) =>
    new Promise<Outcome<Out>>((resolve, reject) => {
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
      const onTime = () => {
        end();
        stop();
        resolve({ kind: "time" });
      };
      const timer = ms === Infinity ? undefined : setTimeout(onTime, ms);
      thread.on("message", onMessage).on("error", onError).on("exit", onExit);
    });

  /**
   * A new thread. Its own listeners stay until it ends: a thread that ends or fails while it waits for a request is
   * no thread any more (the next request makes a new one), and its error does not stop the process.
   */
  const open = () => {
    const thread = start();
    const forget = () => {
      if (worker === thread) worker = undefined;
    };
    thread.on("error", forget).once("exit", forget);
    return thread;
  };

  const runNow = async (input: In): Promise<Outcome<Out>> => {
    // After close, a request in the queue does not start a thread: the server has stopped.
    if (closed) return { kind: "busy" };
    if (stale) stop();
    stale = false;
    if (!worker) {
      worker = open();
      await receive(worker);
    }
    worker.postMessage(input);
    return receive(worker, timeLimit);
  };

  return {
    run(input: In): Promise<Outcome<Out>> {
      if (closed || queued >= queueLimit) return Promise.resolve({ kind: "busy" });
      queued++;
      const outcome = last.then(() => runNow(input)).finally(() => queued--);
      last = outcome.catch(() => undefined);
      return outcome;
    },
    /** The next request gets a new thread, for example after an edit of the engine. */
    reset() {
      stale = true;
    },
    /** Stops the thread. The requests in the queue get `busy`, and no new thread starts. */
    async close() {
      closed = true;
      const thread = worker;
      worker = undefined;
      await thread?.terminate();
    },
  };
}
