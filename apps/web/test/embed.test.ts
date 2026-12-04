import { categorical, definePalette, neutral, type Config } from "@color/engine";
import { describe, expect, test } from "vitest";
import { respond, type Run } from "../src/lib/api.ts";
import { defaultConfig, MAX_COLORS } from "../src/lib/defaults.ts";
import { connectEmbed, themeMessage, type EmbedWindow } from "../src/lib/embed.ts";
import { handleRequest } from "../src/lib/engine-protocol.ts";
import { checkConfig, MAX_JSON_LENGTH } from "../src/lib/url.ts";

const ORIGIN = "http://localhost:5187";
const here: Run = async (request) => ({ kind: "done", value: handleRequest(request) });
const api = async (config: Config, more = "") => (await respond("GET", `/api/theme?config=${encodeURIComponent(JSON.stringify(config))}${more}`, undefined, ORIGIN, here))!;

// Step 11 of brand is set by hand, with too little contrast on the white page: the theme has a problem.
const override: Config = { palettes: { brand: { color: "#3d63dd", overrides: { light: { "11": "#6f8ae8" } } }, neutral: neutral.tinted("brand") } };
const overrideResult = definePalette(override);
const LINK = `${ORIGIN}/?c=v1.abc`;

/** A window in an iframe: its parent gets the posted messages; `send` gives the window a message. */
function fakeWindow({ embedded = true } = {}) {
  const posted: { message: unknown; origin: string }[] = [];
  const listeners = new Set<Parameters<EmbedWindow["addEventListener"]>[1]>();
  const parent = { postMessage: (message: unknown, origin: string) => void posted.push({ message, origin }) };
  const win: { -readonly [K in keyof EmbedWindow]: EmbedWindow[K] } = {
    parent,
    postMessage: () => {},
    addEventListener: (_type, listener) => void listeners.add(listener),
    removeEventListener: (_type, listener) => void listeners.delete(listener),
  };
  if (!embedded) win.parent = win;
  const send = (data: unknown, source: unknown = parent) => listeners.forEach((listener) => listener({ data, source }));
  return { win, posted, listeners, send };
}

describe("themeMessage", () => {
  const message = themeMessage({ config: override, result: overrideResult, link: LINK, mode: "light" });

  test("has the type, the version, the link and the config", () => {
    expect(message).toMatchObject({ type: "anilume:theme", version: 1, link: LINK, config: override });
  });

  test("the CSS is the CSS of the API", async () => {
    expect(message.css).toBe((await api(override, "&format=css")).body);
  });

  test("the palettes and the problems are those of the API, in the short form", async () => {
    const body = JSON.parse((await api(override)).body);
    expect(message.palettes).toEqual(body.palettes.map(({ name, light, dark, categories }: Record<string, unknown>) => ({ name, light, dark, categories })));
    expect(message.problems).toEqual(body.problems.map(({ palette, message, step }: Record<string, unknown>) => ({ palette, message, step })));
    expect(message.problems[0]).toEqual({ palette: "brand", message: "Step 11: 3.2:1, needs 4.5:1", step: 11 });
  });

  test("a problem without a step has no step key", () => {
    // A problem of the other mode marks no step.
    const config: Config = { palettes: { brand: { color: "#3d63dd", overrides: { dark: { "11": "#3a4a80" } } }, neutral: neutral.tinted("brand") } };
    const problems = themeMessage({ config, result: definePalette(config), link: LINK, mode: "light" }).problems;
    expect(problems).toStrictEqual([{ palette: "brand", message: "Dark mode, step 11: 2.2:1, needs 4.5:1" }]);
  });

  test("a category can have the name of an Object property", () => {
    const config = checkConfig({ palettes: { brand: { color: "#3d63dd" } }, categories: { constructor: { range: [1, 2], main: 1.5 } }, shape: { constructor: 1 } });
    expect(themeMessage({ config, result: definePalette(config), link: LINK, mode: "light" }).palettes[0]!.categories).toEqual({ constructor: [1] });
  });

  test("a window can post it (structured clone)", () => {
    expect(structuredClone(message)).toEqual(message);
  });
});

describe("connectEmbed", () => {
  const message = themeMessage({ config: defaultConfig, result: overrideResult, link: LINK, mode: "light" });
  const valid: Config = { palettes: { brand: { color: "#0f766e" } } };
  /** Lets the checks of the engine end. */
  const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
  /** Connects with an engine check that accepts each config, and keeps the configs that the app gets. */
  function connect(win: EmbedWindow, check: (config: Config) => Promise<boolean> = async () => true) {
    const configs: Config[] = [];
    const bridge = connectEmbed(win, { check, onConfig: (config) => configs.push(config) });
    return { bridge, configs };
  }

  test("does nothing in a page that is not in an iframe", () => {
    const { win, listeners } = fakeWindow({ embedded: false });
    expect(connect(win).bridge).toBeNull();
    expect(listeners.size).toBe(0);
  });

  test("posts the theme to the parent, for all origins", () => {
    const { win, posted } = fakeWindow();
    connect(win).bridge!.post(message);
    expect(posted).toEqual([{ message, origin: "*" }]);
  });

  test("anilume:request posts the newest theme again", () => {
    const { win, posted, send } = fakeWindow();
    const { bridge } = connect(win);
    send({ type: "anilume:request" });
    expect(posted).toEqual([]);
    const newer = { ...message, link: `${LINK}2` };
    bridge!.post(message);
    bridge!.post(newer);
    send({ type: "anilume:request" });
    expect(posted.map((p) => p.message)).toEqual([message, newer, newer]);
  });

  test("anilume:set-config gives a valid config to the app after the engine check", async () => {
    const { win, send } = fakeWindow();
    const checked: Config[] = [];
    const { configs } = connect(win, async (config) => (checked.push(config), true));
    send({ type: "anilume:set-config", config: valid });
    await flush();
    expect(checked).toEqual([valid]);
    expect(configs).toEqual([valid]);
  });

  const tooMany = { palettes: { chart: categorical(MAX_COLORS + 1) } };
  const tooLong = { palettes: { brand: { color: "#0f766e" } }, $schema: "x".repeat(MAX_JSON_LENGTH) };
  const cycle: Record<string, unknown> = { palettes: { brand: { color: "#0f766e" } } };
  cycle.self = cycle;
  test.each([
    ["no config", { type: "anilume:set-config" }],
    ["a config that is not an object", { type: "anilume:set-config", config: "#0f766e" }],
    ["a config without palettes", { type: "anilume:set-config", config: { shape: {} } }],
    ["a config with no palettes", { type: "anilume:set-config", config: { palettes: {} } }],
    ["a config above a limit of the API", { type: "anilume:set-config", config: tooMany }],
    ["a config longer than a JSON config of a link", { type: "anilume:set-config", config: tooLong }],
    ["a value that JSON does not keep (a Date)", { type: "anilume:set-config", config: { palettes: { brand: { color: "#0f766e", shape: new Date(0) } } } }],
    ["a value that JSON cannot write (a BigInt)", { type: "anilume:set-config", config: { palettes: { brand: { color: "#0f766e", count: 2n } } } }],
    ["a cycle", { type: "anilume:set-config", config: cycle }],
  ])("anilume:set-config with %s is ignored before the engine check", async (_name, data) => {
    const { win, send } = fakeWindow();
    const checked: Config[] = [];
    const { configs } = connect(win, async (config) => (checked.push(config), true));
    send(data);
    await flush();
    expect(checked).toEqual([]);
    expect(configs).toEqual([]);
  });

  test("anilume:set-config with a config that the engine cannot use is ignored", async () => {
    const { win, send } = fakeWindow();
    const { configs } = connect(win, async () => false);
    send({ type: "anilume:set-config", config: valid });
    await flush();
    expect(configs).toEqual([]);
  });

  test("only the newest config counts, also when an older check ends later", async () => {
    const { win, send } = fakeWindow();
    const ends: ((ok: boolean) => void)[] = [];
    const { configs } = connect(win, () => new Promise((resolve) => ends.push(resolve)));
    const newer: Config = { palettes: { brand: { color: "#3d63dd" } } };
    send({ type: "anilume:set-config", config: valid });
    send({ type: "anilume:set-config", config: newer });
    ends[1]!(true);
    await flush();
    ends[0]!(true);
    await flush();
    expect(configs).toEqual([newer]);
  });

  test("ignores messages that are not from the parent, and other messages", async () => {
    const { win, posted, send } = fakeWindow();
    const { bridge, configs } = connect(win);
    bridge!.post(message);
    send({ type: "anilume:set-config", config: valid }, {});
    send({ type: "anilume:request" }, null);
    send(null);
    send("anilume:request");
    send({ type: "other" });
    await flush();
    expect(configs).toEqual([]);
    expect(posted).toHaveLength(1);
  });

  test("dispose removes the listener, and a check that ends later changes nothing", async () => {
    const { win, listeners, send } = fakeWindow();
    const ends: ((ok: boolean) => void)[] = [];
    const { bridge, configs } = connect(win, () => new Promise((resolve) => ends.push(resolve)));
    expect(listeners.size).toBe(1);
    send({ type: "anilume:set-config", config: valid });
    bridge!.dispose();
    expect(listeners.size).toBe(0);
    ends[0]!(true);
    await flush();
    expect(configs).toEqual([]);
  });
});
