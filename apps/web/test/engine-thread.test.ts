import type { Config } from "@color/engine";
import { Worker } from "node:worker_threads";
import { describe, expect, test } from "vitest";
import { handleRequest } from "../src/lib/engine-protocol.ts";
import { createEngineThread } from "../src/lib/engine-thread.ts";

/** A test thread. It loads in `load` ms, then answers its thread id after `wait` ms of work; "slow" never ends. */
const code = (load = 0) => `
const { parentPort, threadId } = require("node:worker_threads");
const work = (ms) => { const end = Date.now() + ms; while (Date.now() < end); };
work(${load});
parentPort.on("message", (m) => {
  if (m === "slow") for (;;);
  if (m.crash) setTimeout(() => { throw new Error("idle failure"); }, 0);
  work(m.wait ?? 0);
  parentPort.postMessage(m.echo ?? threadId);
});
parentPort.postMessage("ready");`;

/** A thread queue of test threads; `threads` gets each thread that the queue starts, `exits` the end of each one. */
function testQueue(limits: { timeLimit?: number; queueLimit?: number } = {}, source = code()) {
  const threads: Worker[] = [];
  const exits: Promise<unknown>[] = [];
  const queue = createEngineThread<unknown, number>(() => {
    const worker = new Worker(source, { eval: true });
    threads.push(worker);
    exits.push(new Promise((resolve) => worker.once("exit", resolve)));
    return worker;
  }, limits);
  return { queue, threads, exits };
}

describe("the engine thread", () => {
  test("runs the engine of the app in a worker thread: the result is the same as in the process", async () => {
    const queue = createEngineThread(() => new Worker(new URL("../src/lib/engine-thread.worker.ts", import.meta.url)));
    const config: Config = { palettes: { brand: { color: "#3d63dd" } } };
    expect(await queue.run({ id: 1, config })).toEqual({ kind: "done", value: handleRequest({ id: 1, config }) });
    await queue.close();
  });

  test("keeps one thread for the requests and runs them one at a time, in their order", async () => {
    const { queue, threads } = testQueue();
    // The order in which the runs end: Promise.all gives its results in the order of its input, not in that order.
    const ended: number[] = [];
    const run = (echo: number, wait = 0) => queue.run({ wait, echo }).then((outcome) => (ended.push(echo), outcome));
    const outcomes = await Promise.all([run(1, 50), run(2), run(3)]);
    expect(threads).toHaveLength(1);
    expect(outcomes).toEqual([1, 2, 3].map((value) => ({ kind: "done", value })));
    expect(ended).toEqual([1, 2, 3]);
    await queue.close();
  });

  test("a run longer than the time limit gives `time` and stops the thread; the next request gets a new thread", async () => {
    const { queue, threads, exits } = testQueue({ timeLimit: 200 });
    expect(await queue.run("slow")).toEqual({ kind: "time" });
    await exits[0];
    expect(await queue.run({})).toEqual({ kind: "done", value: threads[1]!.threadId });
    expect(threads).toHaveLength(2);
    await queue.close();
  });

  test("the start of a thread does not count in the time limit (the engine loads in about 0.5 s)", async () => {
    const { queue } = testQueue({ timeLimit: 300 }, code(500));
    expect((await queue.run({})).kind).toBe("done");
    await queue.close();
  });

  test("the wait in the queue does not count in the time limit of a request", async () => {
    const { queue } = testQueue({ timeLimit: 2_000 });
    await queue.run({});
    const outcomes = await Promise.all([queue.run({ wait: 1_200 }), queue.run({ wait: 1_200 })]);
    expect(outcomes.map((o) => o.kind)).toEqual(["done", "done"]);
    await queue.close();
  });

  test("a full queue gives `busy` at once; the run and the requests in the queue continue", async () => {
    const { queue } = testQueue({ timeLimit: 2000, queueLimit: 2 });
    const first = queue.run({ wait: 100 });
    const second = queue.run({});
    expect(await queue.run({})).toEqual({ kind: "busy" });
    expect((await Promise.all([first, second])).map((o) => o.kind)).toEqual(["done", "done"]);
    expect((await queue.run({})).kind).toBe("done");
    await queue.close();
  });

  test("after a reset, the next request gets a new thread (the dev server resets it when a file changes)", async () => {
    const { queue, threads, exits } = testQueue();
    await queue.run({});
    queue.reset();
    expect(await queue.run({})).toEqual({ kind: "done", value: threads[1]!.threadId });
    await exits[0];
    await queue.close();
  });

  test("close stops the thread", async () => {
    const { queue, exits } = testQueue();
    await queue.run({});
    await queue.close();
    await exits[0];
  });

  test("close with requests in the queue: they get `busy`, and no new thread starts", async () => {
    const { queue, threads, exits } = testQueue({ timeLimit: 60_000 });
    const running = queue.run("slow");
    const waiting = [queue.run({}), queue.run({})];
    await new Promise((resolve) => setTimeout(resolve, 100));
    await queue.close();
    await expect(Promise.all(waiting)).resolves.toEqual([{ kind: "busy" }, { kind: "busy" }]);
    await expect(running).rejects.toThrow();
    expect(await queue.run({})).toEqual({ kind: "busy" });
    await Promise.all(exits);
    expect(threads).toHaveLength(1);
  });

  test("a thread that stops while it waits: the next request gets a new thread at once, not a time limit", async () => {
    const { queue, threads } = testQueue({ timeLimit: 2_000 });
    expect((await queue.run({})).kind).toBe("done");
    await threads[0]!.terminate();
    // Without the fix the next run waits for the old thread and gives `time`.
    expect((await queue.run({})).kind).toBe("done");
    expect(threads).toHaveLength(2);
    await queue.close();
  });

  test("an error of a thread while it waits does not stop the process; the next request gets a new thread", async () => {
    const { queue, threads, exits } = testQueue({ timeLimit: 2_000 });
    expect((await queue.run({ crash: true })).kind).toBe("done");
    await exits[0];
    expect((await queue.run({})).kind).toBe("done");
    expect(threads).toHaveLength(2);
    await queue.close();
  });

  test("a thread that fails gives the error, and the next request gets a new thread", async () => {
    const { queue, threads } = testQueue({}, `throw new Error("no engine")`);
    await expect(queue.run({})).rejects.toThrow("no engine");
    await expect(queue.run({})).rejects.toThrow("no engine");
    expect(threads).toHaveLength(2);
    await queue.close();
  });
});
