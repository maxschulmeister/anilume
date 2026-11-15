import type { Config } from "@color/engine";
import { expect, test } from "vitest";
import { historyReducer, initialHistory, type History } from "../src/lib/history.ts";

const config = (color: string): Config => ({ palettes: { brand: { color } } });
const edit = (state: History<Config>, color: string, time: number, key?: string, isGesture?: boolean) =>
  historyReducer(state, { type: "edit", change: () => config(color), time, ...(key ? { key } : {}), ...(isGesture ? { isGesture } : {}) });

test("undo and redo move through the edits", () => {
  let state = edit(edit(initialHistory(config("#111")), "#222", 0), "#333", 5000);
  expect(state.past).toHaveLength(2);
  state = historyReducer(state, { type: "undo" });
  expect(state.present).toEqual(config("#222"));
  state = historyReducer(state, { type: "redo" });
  expect(state.present).toEqual(config("#333"));
  expect(state.future).toEqual([]);
});

test("an edit after an undo drops the redo steps", () => {
  let state = historyReducer(edit(initialHistory(config("#111")), "#222", 0), { type: "undo" });
  state = edit(state, "#444", 0);
  expect(state.future).toEqual([]);
  expect(state.past).toEqual([config("#111")]);
});

test("an edit that changes nothing is not a step", () => {
  const start = initialHistory(config("#111"));
  expect(edit(start, "#111", 0)).toBe(start);
});

test("undo and redo with nothing to do keep the state", () => {
  const start = initialHistory(config("#111"));
  expect(historyReducer(start, { type: "undo" })).toBe(start);
  expect(historyReducer(start, { type: "redo" })).toBe(start);
});

test("fast edits with the same key are one undo step", () => {
  let state = initialHistory(config("#111"));
  state = edit(state, "#222", 0, "drag");
  state = edit(state, "#333", 200, "drag");
  state = edit(state, "#444", 400, "drag");
  expect(state.past).toEqual([config("#111")]);
  expect(historyReducer(state, { type: "undo" }).present).toEqual(config("#111"));
});

test("a slow edit or an edit with another key is a new step", () => {
  let state = edit(initialHistory(config("#111")), "#222", 0, "drag");
  state = edit(state, "#333", 2000, "drag");
  state = edit(state, "#444", 2100, "other");
  state = edit(state, "#555", 2200);
  expect(state.past).toHaveLength(4);
});

test("the edits of one gesture are one undo step, also after a pause; the next gesture is a new step", () => {
  let state = edit(initialHistory(config("#111")), "#222", 0, "drag-1", true);
  state = edit(state, "#333", 5000, "drag-1", true);
  expect(state.past).toEqual([config("#111")]);
  state = edit(state, "#444", 5100, "drag-2", true);
  expect(state.past).toEqual([config("#111"), config("#333")]);
});

test("the history keeps the last 100 steps", () => {
  let state = initialHistory(config("#0"));
  for (let i = 1; i <= 150; i++) state = edit(state, `#${i}`, i * 5000);
  expect(state.past).toHaveLength(100);
  expect(state.past[0]).toEqual(config("#50"));
});

test("an edit changes the newest config, so two edits in one event both stay", () => {
  const add = (name: string) => (current: Config): Config => ({ palettes: { ...current.palettes, [name]: { color: "#123456" } } });
  let state = historyReducer(initialHistory(config("#111")), { type: "edit", change: add("one"), time: 0 });
  state = historyReducer(state, { type: "edit", change: add("two"), time: 0 });
  expect(Object.keys(state.present.palettes)).toEqual(["brand", "one", "two"]);
});

test("the state can have more than the config: one edit of both is one step, and an undo gives both back", () => {
  const start = initialHistory({ config: config("#111"), roles: {} as Record<string, string> });
  const renamed = historyReducer(start, { type: "edit", change: (s) => ({ config: config("#222"), roles: { ...s.roles, primary: "sea" } }), time: 0 });
  expect(renamed.past).toHaveLength(1);
  expect(historyReducer(renamed, { type: "undo" }).present).toEqual({ config: config("#111"), roles: {} });
});
