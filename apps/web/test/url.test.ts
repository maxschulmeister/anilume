import { definePalette, parseConfig } from "@color/engine";
import { expect, test } from "vitest";
import { defaultConfig } from "../src/lib/defaults.ts";
import { decodeConfig, encodeConfig } from "../src/lib/url.ts";

test("a config comes back from its link text", () => {
  const text = encodeConfig(defaultConfig);
  expect(decodeConfig(text)).toEqual({ ok: true, config: defaultConfig });
});

test("the link text is safe in a URL and shorter than the JSON", () => {
  const text = encodeConfig(defaultConfig);
  expect(text).toMatch(/^v1\.[A-Za-z0-9_-]+$/);
  expect(text.length).toBeLessThan(JSON.stringify(defaultConfig).length);
});

test("a config with text outside ASCII comes back", () => {
  const config = parseConfig({ palettes: { brand: { color: "#3d63dd" } }, $schema: "schéma ✓" });
  expect(decodeConfig(encodeConfig(config))).toEqual({ ok: true, config });
});

test.each([
  ["", "The link format is not known."],
  ["abc", "The link format is not known."],
  ["v1.", "The link is damaged."],
  ["v1.!!!", "The link is damaged."],
  ["v1.AAAA", "The link is damaged."],
  [`v1.${"A".repeat(30_000)}`, "The link is too long."],
])("bad text %j gives a message", (text, message) => {
  expect(decodeConfig(text)).toEqual({ ok: false, message });
});

test("a cut link gives a message", () => {
  const text = encodeConfig(defaultConfig);
  expect(decodeConfig(text.slice(0, text.length / 2))).toEqual({ ok: false, message: "The link is damaged." });
});

test("JSON that is not a config gives the path of the problem", () => {
  const text = encodeConfig({ palettes: { "1st": {} } } as never);
  const decoded = decodeConfig(text);
  expect(decoded.ok).toBe(false);
  expect(!decoded.ok && decoded.message).toContain('the name "1st" must start with a letter');
});

test("the default config is valid for the engine", () => {
  expect(definePalette(defaultConfig).diagnostics).toEqual([]);
});

test("a link with a category that the engine cannot use gives a message", () => {
  const decoded = decodeConfig(encodeConfig({ categories: { text: { range: [12, 11], main: 11 } }, palettes: { brand: { color: "#3d63dd" } } }));
  expect(decoded).toEqual({ ok: false, message: 'Category "text" must have range start <= main <= range end' });
});
