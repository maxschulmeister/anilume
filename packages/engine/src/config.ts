import type { Config } from "./palette.ts";
import { configSchema, paletteName, stepNumber } from "./schema.ts";

/** A config that does not match the schema. The message names the path of the first problem. */
export class ConfigError extends Error {}

// The parser walks `configSchema` itself, so the schema is the one source of the structure.
// It knows the keywords that the schema uses, and nothing more.
interface Schema {
  readonly $ref?: string;
  readonly oneOf?: readonly Schema[];
  readonly const?: unknown;
  readonly enum?: readonly unknown[];
  readonly type?: string;
  readonly minimum?: number;
  readonly items?: Schema;
  readonly minItems?: number;
  readonly maxItems?: number;
  readonly required?: readonly string[];
  readonly minProperties?: number;
  readonly properties?: Readonly<Record<string, Schema>>;
  readonly additionalProperties?: Schema | false;
  readonly propertyNames?: { readonly pattern: string };
}

const defs = configSchema.$defs as Readonly<Record<string, Schema>>;

/** The problem with a key that does not match a key pattern of the schema. */
const keyProblems: Record<string, (key: string) => string> = {
  [paletteName]: (key) => `the name "${key}" must start with a letter and have only letters, digits and hyphens`,
  [stepNumber]: (key) => `the key "${key}" is not a step number`,
};

const fail = (path: string, problem: string): never => {
  throw new ConfigError(`${path || "config"}: ${problem}`);
};
const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const quoted = (values: readonly unknown[]) => {
  const items = values.map((v) => `"${String(v)}"`);
  return items.length === 1 ? items[0]! : `${items.slice(0, -1).join(", ")} or ${items.at(-1)}`;
};

const resolve = (schema: Schema): Schema => (schema.$ref ? defs[schema.$ref.split("/").at(-1)!]! : schema);

function check(schema: Schema, value: unknown, path: string): void {
  if (schema.$ref) return check(resolve(schema), value, path);
  if (schema.oneOf) {
    const options = schema.oneOf.map(resolve);
    if (options.every((o) => o.properties?.rule?.const !== undefined)) {
      // Rule options differ by the const of their "rule" key.
      if (!isObject(value)) return fail(path, "must be a rule object");
      const option = options.find((o) => o.properties?.rule?.const === value.rule);
      if (!option) return fail(`${path}/rule`, `must be ${quoted(options.map((o) => o.properties!.rule!.const))}`);
      return check(option, value, path);
    }
    const kind = Array.isArray(value) ? "array" : isObject(value) ? "object" : typeof value;
    const option = options.find((o) => o.type === kind);
    if (!option) return fail(path, "must be a range [from, to] or { palette, within }");
    return check(option, value, path);
  }
  if ("const" in schema) {
    if (value !== schema.const) fail(path, `must be ${quoted([schema.const])}`);
    return;
  }
  if (schema.enum) {
    if (!schema.enum.includes(value)) fail(path, `must be ${quoted(schema.enum)}`);
    return;
  }
  switch (schema.type) {
    case "string":
      if (typeof value !== "string") fail(path, "must be a string");
      return;
    case "boolean":
      if (typeof value !== "boolean") fail(path, "must be true or false");
      return;
    case "number":
    case "integer":
      if (typeof value !== "number" || !Number.isFinite(value)) return fail(path, "must be a number");
      if (schema.type === "integer" && !Number.isInteger(value)) fail(path, "must be a whole number");
      if (schema.minimum !== undefined && value < schema.minimum) fail(path, `must be ${schema.minimum} or more`);
      return;
    case "array": {
      const n = schema.minItems;
      const length = n !== undefined && n === schema.maxItems ? `${n} ` : "";
      const problem = `must be a list of ${length}${schema.items?.type ?? "item"}s`;
      if (!Array.isArray(value)) return fail(path, problem);
      if ((n !== undefined && value.length < n) || (schema.maxItems !== undefined && value.length > schema.maxItems)) fail(path, problem);
      value.forEach((item, i) => schema.items && check(schema.items, item, `${path}/${i}`));
      return;
    }
    case "object": {
      if (!isObject(value)) return fail(path, "must be an object");
      for (const key of schema.required ?? []) if (!Object.hasOwn(value, key)) fail(path, `needs "${key}"`);
      const keys = Object.keys(value);
      if (schema.minProperties !== undefined && keys.length < schema.minProperties) {
        fail(path, `needs at least ${schema.minProperties} ${schema.minProperties === 1 ? "entry" : "entries"}`);
      }
      for (const key of keys) {
        const pattern = schema.propertyNames?.pattern;
        if (pattern !== undefined && !new RegExp(pattern).test(key)) fail(path, keyProblems[pattern]!(key));
        const field = schema.properties && Object.hasOwn(schema.properties, key) ? schema.properties[key] : schema.additionalProperties;
        if (!field) fail(path, `has an unknown key "${key}"`);
        check(field as Schema, value[key], `${path}/${key}`);
      }
      return;
    }
  }
}

/**
 * Checks parsed JSON against the config schema and returns it as a config.
 * Rules that need the whole config (bounds, relations, categories) are checked by `definePalette`.
 */
export function parseConfig(json: unknown): Config {
  check(configSchema as Schema, json, "");
  return json as Config;
}
