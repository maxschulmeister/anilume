import { definePalette, parseConfig } from "@color/engine";
import { expect, test } from "vitest";
import { defaultConfig } from "../src/lib/defaults.ts";
import { decodeConfig, decodeRoles, encodeConfig, encodeRoles, readConfigJson } from "../src/lib/url.ts";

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

test("a plain JSON config from the link (?config=) is read with the same checks", () => {
  expect(readConfigJson(JSON.stringify(defaultConfig))).toEqual({ ok: true, config: defaultConfig });
  expect(readConfigJson('{"palettes":{"1st":{}}}')).toEqual({ ok: false, message: expect.stringContaining('the name "1st" must start with a letter') });
  expect(readConfigJson('{"categories":{"text":{"range":[12,11],"main":11}},"palettes":{"brand":{"color":"#3d63dd"}}}')).toEqual({
    ok: false,
    message: 'Category "text" must have range start <= main <= range end',
  });
});

test.each([
  ["{palettes", "The config is not valid JSON"],
  ["", "The config is not valid JSON"],
  [JSON.stringify({ palettes: { brand: { color: "#3d63dd" } }, $schema: "x".repeat(20_000) }), "The config is too long"],
])("a bad plain JSON config %#: a message", (text, message) => {
  expect(readConfigJson(text)).toEqual({ ok: false, message: expect.stringContaining(message) });
});

test("the roles come back from their link text", () => {
  const roles = { primary: "brand-2", neutral: "gray", destructive: "red", charts: ["a", "b", "c", "series-4", "e"] };
  const text = encodeRoles(roles)!;
  expect(text).toBe("primary.brand-2_neutral.gray_destructive.red_charts.a.b.c.series-4.e");
  // The text needs no escape in a link.
  expect(new URLSearchParams({ r: text }).toString()).toBe(`r=${text}`);
  expect(decodeRoles(text)).toEqual(roles);
  expect(decodeRoles(encodeRoles({ neutral: "gray" }))).toEqual({ neutral: "gray" });
});

test("no roles give no link text", () => {
  expect(encodeRoles({})).toBeUndefined();
  expect(decodeRoles(undefined)).toEqual({});
});

test.each([
  ["", {}],
  ["primary", {}],
  ["primary.", {}],
  ["primary.1st", {}],
  ["primary.a.b", {}],
  ["owner.brand", {}],
  ["__proto__.brand", {}],
  ["charts.a.b.c.d.e.f", {}],
  ["charts.a..c", {}],
  [`primary.${"a".repeat(2000)}`, {}],
  ["primary.brand_neutral.<script>_charts.a.b", { primary: "brand", charts: ["a", "b"] }],
  ["primary.brand_primary.other", { primary: "other" }],
])("bad roles text %j keeps only the valid parts", (text, roles) => {
  expect(decodeRoles(text)).toEqual(roles);
});
