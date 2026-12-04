import Ajv2020 from "ajv/dist/2020.js";
import { expect, test } from "vitest";
import { ConfigError, configSchema, parseConfig } from "../src/index.ts";

const validate = new Ajv2020({ strict: true, allErrors: true }).compile(configSchema);

const valid: Record<string, unknown> = {
  minimal: { palettes: { brand: { color: "#3d63dd" } } },
  full: {
    $schema: "./color.schema.json",
    contexts: { light: "#ffffff", dark: "#111111" },
    shape: { background: 2, component: 3, border: 3, solid: 2, text: 2 },
    categories: {
      background: { range: [1, 2], main: 1 },
      component: { range: [3, 5], main: 3 },
      border: { range: [6, 8], main: 7, limits: [{ against: "page", min: 1.5 }] },
      solid: { range: [9, 10], main: 9, limits: [{ against: "light text", min: 4.5 }] },
      text: { range: [11, 12], main: 11, limits: [{ against: "page", min: 60, model: "apca" }] },
    },
    strict: true,
    distance: { deficiencies: true, minimum: 12 },
    palettes: {
      brand: { hue: { rule: "fix", value: 264 }, chroma: { rule: "fix", value: 0.19 }, adjust: true },
      neutral: { hue: { rule: "relate", palette: "brand" }, chroma: { rule: "fix", value: 0.01 } },
      negative: { hue: { rule: "spread", range: [0, 50] }, chroma: { rule: "relate", palette: "brand", factor: 1 } },
      series: { count: 10, hue: { rule: "spread" }, shape: { solid: 1, text: 1 } },
      ink: { color: "#202020", overrides: { light: { "12": "#000000" }, dark: { "1": "#0a0a0a" } } },
    },
  },
};

const invalid: Record<string, [unknown, string]> = {
  "not an object": [[], "config: must be an object"],
  "no palettes": [{}, 'config: needs "palettes"'],
  "no palette": [{ palettes: {} }, "/palettes: needs at least 1 entry"],
  "a key of the object prototype": [{ palettes: { a: { color: "red", constructor: 1 } } }, '/palettes/a: has an unknown key "constructor"'],
  "a rule named like a prototype key": [{ palettes: { a: { hue: { rule: "toString" } } } }, '/palettes/a/hue/rule: must be "fix", "relate" or "spread"'],
  "__proto__": [JSON.parse('{ "palettes": { "a": { "color": "red" } }, "__proto__": 1 }'), 'config: has an unknown key "__proto__"'],
  "unknown key": [{ palettes: { a: { color: "red" } }, colors: {} }, 'config: has an unknown key "colors"'],
  "bad palette name": [{ palettes: { "my brand": { color: "red" } } }, '/palettes: the name "my brand" must start with a letter and have only letters, digits and hyphens'],
  "unknown rule": [{ palettes: { a: { hue: { rule: "free" } } } }, '/palettes/a/hue/rule: must be "fix", "relate" or "spread"'],
  "fix without value": [{ palettes: { a: { hue: { rule: "fix" } } } }, '/palettes/a/hue: needs "value"'],
  "range of 3": [{ palettes: { a: { hue: { rule: "spread", range: [1, 2, 3] } } } }, "/palettes/a/hue/range: must be a list of 2 numbers"],
  "count 0": [{ palettes: { a: { count: 0, hue: { rule: "spread" } } } }, "/palettes/a/count: must be 1 or more"],
  "count 1.5": [{ palettes: { a: { count: 1.5, hue: { rule: "spread" } } } }, "/palettes/a/count: must be a whole number"],
  "override key": [{ palettes: { a: { color: "red", overrides: { light: { x: "#fff" } } } } }, '/palettes/a/overrides/light: the key "x" is not a step number'],
  "override mode": [{ palettes: { a: { color: "red", overrides: { dim: {} } } } }, '/palettes/a/overrides: has an unknown key "dim"'],
  "limit model": [
    { palettes: { a: { color: "red" } }, categories: { t: { range: [1, 2], main: 1, limits: [{ against: "page", min: 1, model: "x" }] } } },
    '/categories/t/limits/0/model: must be "wcag" or "apca"',
  ],
  "limit min": [
    { palettes: { a: { color: "red" } }, categories: { t: { range: [1, 2], main: 1, limits: [{ against: "page", min: -1 }] } } },
    "/categories/t/limits/0/min: must be 0 or more",
  ],
  "category without main": [{ palettes: { a: { color: "red" } }, categories: { t: { range: [1, 2] } } }, '/categories/t: needs "main"'],
  "negative count in shape": [{ palettes: { a: { color: "red" } }, shape: { text: -1 } }, "/shape/text: must be 0 or more"],
  "context key": [{ palettes: { a: { color: "red" } }, contexts: { dim: "#000" } }, '/contexts: has an unknown key "dim"'],
  "strict not boolean": [{ palettes: { a: { color: "red" } }, strict: "yes" }, "/strict: must be true or false"],
  "distance minimum": [{ palettes: { a: { color: "red" } }, distance: { minimum: -1 } }, "/distance/minimum: must be 0 or more"],
};

test.each(Object.entries(valid))("the %s config is valid, by the parser and by the schema", (_, config) => {
  expect(parseConfig(config)).toBe(config);
  expect(validate(config)).toBe(true);
});

test.each(Object.entries(invalid))("a config with %s is not valid, by the parser and by the schema", (_, [config, message]) => {
  expect(() => parseConfig(config)).toThrow(new ConfigError(message));
  expect(validate(config)).toBe(false);
});

test("a spread hue can exclude ranges and palettes", () => {
  const exclude = [[15, 45], { palette: "brand", within: 25 }] as const;
  const config = parseConfig({ palettes: { brand: { color: "#3d63dd" }, series: { count: 5, hue: { rule: "spread", exclude } } } });
  expect(config.palettes.series!.hue).toEqual({ rule: "spread", exclude });
  expect(validate(config)).toBe(true);
  expect(() => parseConfig({ palettes: { a: { hue: { rule: "spread", exclude: [[1, 2, 3]] } } } })).toThrow("/palettes/a/hue/exclude/0: must be a list of 2 numbers");
  expect(() => parseConfig({ palettes: { a: { hue: { rule: "spread", exclude: [{ palette: "brand" }] } } } })).toThrow('/palettes/a/hue/exclude/0: needs "within"');
  expect(() => parseConfig({ palettes: { a: { hue: { rule: "spread", exclude: [{ palette: "brand", within: -5 }] } } } })).toThrow("/palettes/a/hue/exclude/0/within: must be 0 or more");
  expect(() => parseConfig({ palettes: { a: { hue: { rule: "spread", exclude: [{ palette: "brand", within: 20, extra: 1 }] } } } })).toThrow('/palettes/a/hue/exclude/0: has an unknown key "extra"');
  expect(() => parseConfig({ palettes: { a: { hue: { rule: "spread", exclude: ["brand"] } } } })).toThrow("/palettes/a/hue/exclude/0:");
  expect(() => parseConfig({ palettes: { a: { hue: { rule: "spread", exclude: [null] } } } })).toThrow(
    "/palettes/a/hue/exclude/0: must be a range [from, to] or { palette, within }",
  );
  expect(validate({ palettes: { a: { hue: { rule: "spread", exclude: [{ palette: "brand" }] } } } })).toBe(false);
  expect(validate({ palettes: { a: { hue: { rule: "spread", exclude: [{ palette: "brand", within: -5 }] } } } })).toBe(false);
  expect(validate({ palettes: { a: { hue: { rule: "spread", exclude: ["brand"] } } } })).toBe(false);
  expect(validate({ palettes: { a: { hue: { rule: "spread", exclude: [null] } } } })).toBe(false);
});

