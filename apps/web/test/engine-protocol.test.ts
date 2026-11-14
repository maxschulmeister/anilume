import type { Config, PaletteResult } from "@color/engine";
import { expect, test } from "vitest";
import { createScheduler, handleRequest, initialEngineState, type EngineRequest, type EngineState } from "../src/lib/engine-protocol.ts";

const config = (color: string): Config => ({ palettes: { brand: { color } } });
const result: PaletteResult = { palettes: [], diagnostics: [], contexts: {} };

test("the worker answers a request with the result and its id", () => {
  const response = handleRequest({ id: 7, config: config("#3d63dd") });
  expect(response.id).toBe(7);
  expect(response.ok && response.result.palettes[0]?.name).toBe("brand");
});

test("the result can go through postMessage", () => {
  const response = handleRequest({ id: 1, config: config("#3d63dd") });
  expect(structuredClone(response)).toEqual(response);
});

test("the worker answers an engine error with its message", () => {
  const response = handleRequest({ id: 2, config: { palettes: { brand: {} } } });
  expect(response).toEqual({ id: 2, ok: false, error: 'Palette "brand" needs a hue rule or a color' });
});

test("the worker answers a thrown value that is not an error", () => {
  const response = handleRequest({ id: 3, config: config("#fff") }, () => {
    throw "stop";
  });
  expect(response).toEqual({ id: 3, ok: false, error: "stop" });
});

function setup() {
  const posted: EngineRequest[] = [];
  const states: EngineState[] = [];
  const scheduler = createScheduler(
    (request) => posted.push(request),
    (state) => states.push(state),
  );
  return { posted, states, scheduler, last: () => states.at(-1) ?? initialEngineState };
}

test("a request goes to the worker and the state is pending until the answer", () => {
  const { posted, scheduler, last } = setup();
  scheduler.request(config("#111"));
  expect(posted).toEqual([{ id: 1, config: config("#111") }]);
  expect(last().isPending).toBe(true);
  scheduler.receive({ id: 1, ok: true, result });
  expect(last()).toEqual({ result, resultConfig: config("#111"), error: null, isPending: false });
});

test("while the worker is busy, only the newest config waits", () => {
  const { posted, scheduler, last } = setup();
  scheduler.request(config("#111"));
  scheduler.request(config("#222"));
  scheduler.request(config("#333"));
  expect(posted).toHaveLength(1);
  scheduler.receive({ id: 1, ok: true, result });
  expect(posted.at(-1)).toEqual({ id: 2, config: config("#333") });
  // The older result shows, and the work continues.
  expect(last()).toMatchObject({ resultConfig: config("#111"), isPending: true });
  scheduler.receive({ id: 2, ok: true, result });
  expect(last()).toMatchObject({ resultConfig: config("#333"), isPending: false });
  expect(posted).toHaveLength(2);
});

test("an error keeps the last good result", () => {
  const { scheduler, last } = setup();
  scheduler.request(config("#111"));
  scheduler.receive({ id: 1, ok: true, result });
  scheduler.request(config("bad"));
  scheduler.receive({ id: 2, ok: false, error: "No color" });
  expect(last()).toEqual({ result, resultConfig: config("#111"), error: "No color", isPending: false });
  scheduler.request(config("#222"));
  scheduler.receive({ id: 3, ok: true, result });
  expect(last().error).toBeNull();
});

test("an error of a config that is not the newest does not show", () => {
  const { scheduler, last } = setup();
  scheduler.request(config("bad"));
  scheduler.request(config("#222"));
  scheduler.receive({ id: 1, ok: false, error: "No color" });
  expect(last()).toMatchObject({ error: null, isPending: true });
});

test("an answer with an unknown id is ignored", () => {
  const { scheduler, states } = setup();
  scheduler.request(config("#111"));
  const count = states.length;
  scheduler.receive({ id: 99, ok: true, result });
  expect(states).toHaveLength(count);
});

test("a request while the state is pending makes no new state", () => {
  const { scheduler, states } = setup();
  scheduler.request(config("#111"));
  scheduler.request(config("#222"));
  // The first state is pending already.
  expect(states).toEqual([]);
  scheduler.receive({ id: 1, ok: true, result });
  expect(states).toHaveLength(1);
  scheduler.receive({ id: 2, ok: true, result });
  scheduler.request(config("#333"));
  expect(states.map((state) => state.isPending)).toEqual([true, false, true]);
});
