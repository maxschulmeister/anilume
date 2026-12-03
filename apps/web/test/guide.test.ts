import { categorical, semantics, textColors } from "@color/engine";
import { describe, expect, test } from "vitest";
import { respond, type Run } from "../src/lib/api.ts";
import { defaultBackgrounds, defaultConfig, LADDER_STEPS, MAX_COLORS, MAX_LIMITS } from "../src/lib/defaults.ts";
import { handleRequest } from "../src/lib/engine-protocol.ts";
import { TIME_LIMIT_MS } from "../src/lib/engine-thread.ts";
import { examples } from "../src/lib/guide.ts";

const ORIGIN = "http://127.0.0.1:5188";
const here: Run = async (request) => ({ kind: "done", value: handleRequest(request) });
const answer = (await respond("GET", "/llms.txt", undefined, ORIGIN, here))!;
const text = answer.body;
const blocks = [...text.matchAll(/```json\n(.*)\n```/g)].map((match) => JSON.parse(match[1]!));

test("GET /llms.txt gives the guide as plain text, with the address of the request", () => {
  expect(answer.status).toBe(200);
  expect(answer.type).toBe("text/plain; charset=utf-8");
  expect(text).toMatch(/^# Anilume\n/);
  expect(text).toContain(`GET ${ORIGIN}/api/theme?config=<URL-encoded JSON>`);
  expect(text).toContain(`POST ${ORIGIN}/api/theme`);
  expect(text).toContain(`GET ${ORIGIN}/api/schema`);
  expect(text).toContain("Access-Control-Allow-Origin: *");
  expect(text).not.toMatch(/undefined|\[object Object\]/);
});

test("the guide is short", () => {
  expect(text.split("\n").length).toBeLessThan(250);
});

test("the guide has the default config of the app and the ranges of the status presets", () => {
  expect(blocks[0]).toEqual(defaultConfig);
  for (const set of [semantics.classic(), semantics.withoutRedGreen()])
    for (const [name, palette] of Object.entries(set)) expect(text).toContain(`${name} ${JSON.stringify((palette.hue as { range: unknown }).range)}`);
});

test("the guide has the limits and the defaults of the app", () => {
  expect(text).toContain(`The largest count is ${MAX_COLORS}.`);
  expect(text).toContain(`a ladder of ${LADDER_STEPS} steps`);
  expect(text).toContain(`"contexts": ${JSON.stringify(defaultBackgrounds)}`);
  expect(text).toContain(`"lightness": ${JSON.stringify(categorical(9).lightness)}`);
  expect(text).toContain('"no green": `"exclude": [[110,175]]`');
  expect(text).toContain(`${LADDER_STEPS} categories or fewer, and ${MAX_LIMITS} contrast limits or fewer in a category.`);
  expect(text).toContain(`A config that takes more than ${TIME_LIMIT_MS / 1000} s to calculate gives 400.`);
  expect(text).not.toContain("against the page only");
});

test("the guide has the targets on a text color, with the colors of the engine", () => {
  expect(text).toContain(`"light text"\` (${textColors["light text"]})`);
  expect(text).toContain(`"dark text"\` (${textColors["dark text"]})`);
  expect(text).not.toContain("Text on a solid step is not checked");
});

test("the guide documents palette-relative hue exclusions", () => {
  expect(text).toContain('{ "palette": "brand", "within": 25 }');
});

test("the guide says once that the ends of an excluded range can be used", () => {
  expect(text.match(/ends of an excluded range/g)).toHaveLength(1);
});

test("the guide has the hue names of the app", () => {
  expect(text).toContain('red [5,40], orange [40,75], yellow [75,120], green [120,165], teal [165,217.5], blue [217.5,275], purple [275,322.5], pink [322.5,5]');
});

describe("each example of the guide", () => {
  test("is in the guide", () => {
    expect(blocks.slice(1)).toEqual(examples.map((e) => e.config));
  });

  test.each(examples.map((e) => [e.words, e.config] as const))("%s: the API gives no problems", async (_, config) => {
    const body = JSON.parse((await respond("POST", "/api/theme", JSON.stringify(config), ORIGIN, here))!.body);
    expect(body).toMatchObject({ ok: true, problems: [] });
  });
});
