import type { Config } from "./palette.ts";

/** A config that does not match the schema. The message names the path of the first problem. */
export class ConfigError extends Error {}

type Check = (value: unknown, path: string) => void;

const fail = (path: string, problem: string): never => {
  throw new ConfigError(`${path || "config"}: ${problem}`);
};
const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const string: Check = (v, p) => {
  if (typeof v !== "string") fail(p, "must be a string");
};
const boolean: Check = (v, p) => {
  if (typeof v !== "boolean") fail(p, "must be true or false");
};
const number: Check = (v, p) => {
  if (typeof v !== "number" || !Number.isFinite(v)) fail(p, "must be a number");
};
const atLeast = (min: number, integer = false): Check => (v, p) => {
  number(v, p);
  if (integer && !Number.isInteger(v)) fail(p, "must be a whole number");
  if ((v as number) < min) fail(p, `must be ${min} or more`);
};
const range: Check = (v, p) => {
  if (!Array.isArray(v) || v.length !== 2) fail(p, "must be a list of 2 numbers");
  (v as unknown[]).forEach((n, i) => number(n, `${p}/${i}`));
};
const list = (item: Check): Check => (v, p) => {
  if (!Array.isArray(v)) fail(p, "must be a list");
  (v as unknown[]).forEach((n, i) => item(n, `${p}/${i}`));
};

/** An object with known keys; `required` keys must be present. */
const object = (fields: Record<string, Check>, required: readonly string[] = []): Check => (v, p) => {
  if (!isObject(v)) return fail(p, "must be an object");
  for (const key of required) if (!(key in v)) fail(p, `needs "${key}"`);
  for (const [key, value] of Object.entries(v)) {
    const field = fields[key];
    if (!field) fail(p, `has an unknown key "${key}"`);
    field!(value, `${p}/${key}`);
  }
};
/** An object with any keys, each checked by `item`; `key` checks each key and gives the problem. */
const record = (item: Check, key?: { pattern: RegExp; problem: (key: string) => string }): Check => (v, p) => {
  if (!isObject(v)) return fail(p, "must be an object");
  for (const [k, value] of Object.entries(v)) {
    if (key && !key.pattern.test(k)) fail(p, key.problem(k));
    item(value, `${p}/${k}`);
  }
};

const rule: Check = (v, p) => {
  if (!isObject(v)) return fail(p, "must be a rule object");
  const kinds: Record<string, Check> = {
    fix: object({ rule: string, value: number }, ["rule", "value"]),
    relate: object({ rule: string, palette: string, offset: number, factor: number }, ["rule", "palette"]),
    spread: object({ rule: string, range }, ["rule"]),
  };
  const kind = kinds[String(v.rule)];
  if (!kind) return fail(`${p}/rule`, 'must be "fix", "relate" or "spread"');
  kind(v, p);
};
const shape = record(atLeast(0, true));
const steps = record(string, { pattern: /^[1-9][0-9]*$/, problem: (k) => `the key "${k}" is not a step number` });
const palette = object({
  color: string,
  hue: rule,
  chroma: rule,
  lightness: rule,
  count: atLeast(1, true),
  shape,
  adjust: boolean,
  overrides: object({ light: steps, dark: steps }),
});
const limit: Check = (v, p) => {
  object({ against: string, min: atLeast(0), model: string }, ["against", "min"])(v, p);
  const model = (v as Record<string, unknown>).model;
  if (model !== undefined && model !== "wcag" && model !== "apca") fail(`${p}/model`, 'must be "wcag" or "apca"');
};
const config = object(
  {
    $schema: string,
    palettes: (v, p) => {
      record(palette, {
        pattern: /^[A-Za-z][A-Za-z0-9-]*$/,
        problem: (k) => `the name "${k}" must start with a letter and have only letters, digits and hyphens`,
      })(v, p);
      if (Object.keys(v as object).length === 0) fail(p, "needs at least one palette");
    },
    contexts: object({ light: string, dark: string }),
    shape,
    categories: record(object({ range, main: number, limits: list(limit) }, ["range", "main"])),
    strict: boolean,
    distance: object({ deficiencies: boolean, minimum: atLeast(0) }),
  },
  ["palettes"],
);

/**
 * Checks parsed JSON against the config schema and returns it as a config.
 * Rules that need the whole config (bounds, relations, categories) are checked by `definePalette`.
 */
export function parseConfig(json: unknown): Config {
  config(json, "");
  return json as Config;
}
