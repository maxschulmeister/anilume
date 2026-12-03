import {
  fix,
  isPaletteExclusion,
  neutral,
  radix12,
  radixCategories,
  semantics,
  spread,
  type Categories,
  type Category,
  type Config,
  type HueExclusion,
  type Limit,
  type Mode,
  type PaletteConfig,
  type Property,
  type Rule,
  type Shape,
  type Solid,
} from "@color/engine";
import { defaultConfig, defaultDistinctExclude, LADDER_STEPS } from "./defaults.ts";
import { clamp, MAX_WITHIN, MIN_WITHIN, wrapHue, type HueRange } from "./hue.ts";
import { round, solidKey, solidOf, roundSolid } from "./oklch.ts";

// Each edit takes a config and returns a new one. The config stays plain JSON:
// an edit removes a key when its value is the default, so the link stays short.

export const properties: readonly Property[] = ["hue", "chroma", "lightness"];

export const categoriesOf = (config: Config): Categories => config.categories ?? radixCategories;
export const shapeOf = (config: Config): Shape => config.shape ?? radix12;

/** A palette or category name: it becomes part of CSS variable names. */
export const NAME = /^[A-Za-z][A-Za-z0-9-]*$/;

/** A copy without the keys whose value is undefined. */
function compact<T extends object>(value: { [K in keyof T]?: T[K] | undefined }): T {
  return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined)) as T;
}

/** A copy with one key set, or removed when the value is undefined or an empty object. */
function withKey<T extends object, K extends keyof T>(object: T, key: K, value: T[K] | undefined): T {
  const isEmpty = typeof value === "object" && value !== null && !Array.isArray(value) && Object.keys(value).length === 0;
  const { [key]: _removed, ...rest } = object;
  return (value === undefined || isEmpty ? rest : { ...object, [key]: value }) as T;
}

// Palettes

export function updatePalette(config: Config, name: string, change: (palette: PaletteConfig) => PaletteConfig): Config {
  const palette = config.palettes[name];
  if (!palette) return config;
  return { ...config, palettes: { ...config.palettes, [name]: change(palette) } };
}

/** The names of a palette in the result: its name, or for a count the name and a number ("info-1", "info-2"). */
const resultNames = (name: string, count: number | undefined) => (count === undefined ? [name] : Array.from({ length: count }, (_, i) => `${name}-${i + 1}`));

/** The names that are taken: each palette name and each name in the result. `except`: a palette to leave out. */
function takenNames(config: Config, except?: string): Set<string> {
  const others = Object.entries(config.palettes).filter(([name]) => name !== except);
  return new Set(others.flatMap(([name, palette]) => [name, ...resultNames(name, palette.count)]));
}

/** True when a palette can have this name and count: no other palette has the name or one of its names in the result. */
const isFree = (config: Config, name: string, count: number | undefined, except?: string) => {
  const taken = takenNames(config, except);
  return [name, ...resultNames(name, count)].every((n) => !taken.has(n));
};

/** A name that no color has: the base, or the base with the first free number. `count`: the count of the new palette. */
export function freeName(config: Config, base: string, count?: number): string {
  if (isFree(config, base, count)) return base;
  for (let n = 2; ; n++) if (isFree(config, `${base}-${n}`, count)) return `${base}-${n}`;
}

/** The palettes that follow this palette with a relate rule. */
export function dependentsOf(config: Config, name: string): string[] {
  return Object.entries(config.palettes)
    .filter(([other, palette]) => other !== name && properties.some((p) => palette[p]?.rule === "relate" && palette[p].palette === name))
    .map(([other]) => other);
}

export function removePalette(config: Config, name: string): Config {
  const { [name]: _removed, ...palettes } = config.palettes;
  return { ...config, palettes };
}

/** Why a new name is not possible, as an instruction. Undefined when the name is good. */
export function nameProblem(config: Config, name: string, current?: string): string | undefined {
  if (!NAME.test(name)) return "Start with a letter. Use only letters, digits and hyphens.";
  const count = current === undefined ? undefined : config.palettes[current]?.count;
  if (name !== current && !isFree(config, name, count, current)) return "Use a name that no other color has.";
  return undefined;
}

/** Renames a palette in place, in relate rules that follow it, and in hue exclusions targeting it. */
export function renamePalette(config: Config, from: string, to: string): Config {
  if (from === to || !config.palettes[from] || nameProblem(config, to, from)) return config;
  const follow = (rule: Rule | undefined): Rule | undefined => {
    if (rule?.rule === "relate" && rule.palette === from) return { ...rule, palette: to };
    if (rule?.rule === "spread" && rule.exclude?.some((e) => isPaletteExclusion(e) && e.palette === from)) {
      return {
        ...rule,
        exclude: rule.exclude.map((e) => (isPaletteExclusion(e) && e.palette === from ? { ...e, palette: to } : e)),
      };
    }
    return rule;
  };
  const palettes = Object.fromEntries(
    Object.entries(config.palettes).map(([name, palette]) => [
      name === from ? to : name,
      compact<PaletteConfig>({ ...palette, hue: follow(palette.hue), chroma: follow(palette.chroma), lightness: follow(palette.lightness) }),
    ]),
  );
  return { ...config, palettes };
}

/** Sets the rule of one property. Undefined gives the natural value of the base (not for hue). */
export function setRule(config: Config, name: string, property: Property, rule: Rule | undefined): Config {
  return updatePalette(config, name, (palette) => {
    const next = withKey(palette, property, rule);
    // A count needs a spread rule.
    return properties.some((p) => next[p]?.rule === "spread") ? next : withKey(next, "count", undefined);
  });
}

/** Changes a palette with rules to one color. */
export function toColor(config: Config, name: string, color: string): Config {
  return updatePalette(config, name, ({ hue: _h, chroma: _c, lightness: _l, count: _n, ...rest }) => ({ ...rest, color }));
}

/** Changes a palette with one color to rules that fix the same solid step. A palette with rules stays as it is. */
export function toRules(config: Config, name: string): Config {
  const color = config.palettes[name]?.color;
  if (color === undefined) return config;
  const solid = roundSolid(solidOf(color));
  return updatePalette(config, name, ({ color: _color, ...rest }) => ({ ...rest, hue: fix(solid.h), chroma: fix(solid.c), lightness: fix(solid.l) }));
}

export function setCount(config: Config, name: string, count: number): Config {
  return updatePalette(config, name, (palette) => withKey(palette, "count", count > 1 ? Math.round(count) : undefined));
}

// Presets

export type SemanticsPreset = keyof typeof semantics;

/** The palette that a tinted or harmonic neutral follows: "brand", or the first palette that can be followed. */
export function tintSource(config: Config): string | undefined {
  const candidates = Object.entries(config.palettes)
    .filter(([name, palette]) => name !== "neutral" && palette.count === undefined && palette.hue?.rule !== "relate")
    .map(([name]) => name);
  return candidates.includes("brand") ? "brand" : candidates[0];
}

const sameJson = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

// Categories and steps

function updateCategory(config: Config, name: string, change: (category: Category) => Category): Config {
  const categories = categoriesOf(config);
  const category = categories[name];
  if (!category) return config;
  return { ...config, categories: { ...categories, [name]: change(category) } };
}

export type RangePart = "start" | "main" | "end";

/**
 * Moves one part of a category on the ladder. The parts stay in order (start, main point, end)
 * and on the ladder: a start that passes the main point pushes it, and so on.
 */
/** `before`: the category before a typed value, so that each keystroke pushes from it and not from the keystroke before. */
export function moveCategory(config: Config, name: string, part: RangePart, position: number, before?: Category): Config {
  if (!Number.isFinite(position)) return config;
  const value = clamp(position, 1, LADDER_STEPS);
  return updateCategory(config, name, (current) => {
    const category = before ?? current;
    let [start, end] = category.range;
    let main = category.main;
    if (part === "start") start = value;
    if (part === "main") main = value;
    if (part === "end") end = value;
    if (part === "start") [main, end] = [Math.max(main, start), Math.max(end, start)];
    if (part === "end") [start, main] = [Math.min(start, end), Math.min(main, end)];
    if (part === "main") [start, end] = [Math.min(start, main), Math.max(end, main)];
    return { ...category, range: [start, end], main };
  });
}

/** Sets how many steps a category has in the shared shape. A color whose number is the shared number follows it. */
export function setSteps(config: Config, name: string, count: number): Config {
  if (!Number.isInteger(count) || count < 0) return config;
  const old = shapeOf(config)[name] ?? 0;
  const palettes = Object.fromEntries(
    Object.entries(config.palettes).map(([key, palette]) => [
      key,
      palette.shape && (palette.shape[name] ?? 0) === old ? { ...palette, shape: { ...palette.shape, [name]: count } } : palette,
    ]),
  );
  return { ...config, palettes, shape: { ...shapeOf(config), [name]: count } };
}

export function categoryNameProblem(config: Config, name: string): string | undefined {
  if (!NAME.test(name)) return "Start with a letter. Use only letters, digits and hyphens.";
  if (name === "page") return "Use a different name. The name “page” is the page background.";
  if (categoriesOf(config)[name]) return "Use a name that no other category has.";
  return undefined;
}

/** Adds a category with one step in the middle of the ladder. */
export function addCategory(config: Config, name: string): Config {
  if (categoryNameProblem(config, name)) return config;
  return {
    ...config,
    categories: { ...categoriesOf(config), [name]: { range: [6, 8], main: 7 } },
    shape: { ...shapeOf(config), [name]: 1 },
  };
}

/** Renames a category in place: in the categories, in each shape, and in the limits against it. */
export function renameCategory(config: Config, from: string, to: string): Config {
  const current = categoriesOf(config);
  if (!current[from] || categoryNameProblem(config, to)) return config;
  const rename = (name: string) => (name === from ? to : name);
  const renameKeys = (shape: Shape): Shape => Object.fromEntries(Object.entries(shape).map(([category, count]) => [rename(category), count]));
  const categories = Object.fromEntries(
    Object.entries(current).map(([category, value]) => [
      rename(category),
      withKey(value, "limits", value.limits?.map((limit) => ({ ...limit, against: rename(limit.against) }))),
    ]),
  );
  const palettes = Object.fromEntries(
    Object.entries(config.palettes).map(([palette, value]) => [palette, value.shape ? { ...value, shape: renameKeys(value.shape) } : value]),
  );
  return { ...config, categories, shape: renameKeys(shapeOf(config)), palettes };
}

/** Removes a category, its steps in each shape, and the limits of other categories against it. */
export function removeCategory(config: Config, name: string): Config {
  const drop = (shape: Shape): Shape => Object.fromEntries(Object.entries(shape).filter(([category]) => category !== name));
  const categories = Object.fromEntries(
    Object.entries(categoriesOf(config))
      .filter(([category]) => category !== name)
      .map(([category, value]) => [category, withKey(value, "limits", value.limits?.filter((limit) => limit.against !== name))]),
  );
  const palettes = Object.fromEntries(
    Object.entries(config.palettes).map(([palette, value]) => [palette, value.shape ? { ...value, shape: drop(value.shape) } : value]),
  );
  return { ...config, categories, shape: drop(shapeOf(config)), palettes };
}

function updateLimits(config: Config, name: string, change: (limits: readonly Limit[]) => readonly Limit[]): Config {
  return updateCategory(config, name, (category) => {
    const limits = change(category.limits ?? []);
    return withKey(category, "limits", limits.length > 0 ? limits : undefined);
  });
}

/** Adds a limit against the page background: WCAG 3, the level for interface parts. */
export function addLimit(config: Config, name: string): Config {
  return updateLimits(config, name, (limits) => [...limits, { against: "page", min: 3 }]);
}

export function updateLimit(config: Config, name: string, index: number, change: Partial<Limit>): Config {
  return updateLimits(config, name, (limits) =>
    limits.map((limit, i) => {
      if (i !== index) return limit;
      const next = { ...limit, ...change };
      // WCAG is the default model.
      return withKey(next, "model", next.model === "apca" ? "apca" : undefined);
    }),
  );
}

export function removeLimit(config: Config, name: string, index: number): Config {
  return updateLimits(config, name, (limits) => limits.filter((_, i) => i !== index));
}

// Contexts and options

/** Sets the page background of a mode. Undefined gives the background of the base. */
export function setBackground(config: Config, mode: Mode, color: string | undefined): Config {
  return withKey(config, "contexts", withKey(config.contexts ?? {}, mode, color));
}

export function setDistance(config: Config, change: { deficiencies?: boolean; minimum?: number | undefined }): Config {
  let distance = config.distance ?? {};
  if ("deficiencies" in change) distance = withKey(distance, "deficiencies", change.deficiencies || undefined);
  if ("minimum" in change) distance = withKey(distance, "minimum", change.minimum);
  return withKey(config, "distance", distance);
}

// The main screen: every row is a color with constraints.

const isFollowing = (config: Config, name: string) => dependentsOf(config, name).length > 0;

/** The own number of steps of a color in one category. Undefined: the color follows the shared number. */
export function ownSteps(config: Config, name: string, category: string): number | undefined {
  const own = config.palettes[name]?.shape;
  if (!own) return undefined;
  const value = own[category] ?? 0;
  return value === (shapeOf(config)[category] ?? 0) ? undefined : value;
}

/**
 * Sets the number of steps of one color in one category. Undefined, or the shared number: the color follows the shared number.
 * A color whose numbers are all the shared numbers has no shape of its own.
 */
export function setPaletteSteps(config: Config, name: string, category: string, count: number | undefined): Config {
  if (count !== undefined && (!Number.isInteger(count) || count < 0)) return config;
  const shared = shapeOf(config);
  return updatePalette(config, name, (palette) => {
    // In an own shape, a category that is not there has no steps. Without an own shape, the color has the shared numbers.
    const shape = { ...(palette.shape ?? shared), [category]: count ?? shared[category] ?? 0 };
    const isShared = Object.keys({ ...shared, ...shape }).every((key) => (shape[key] ?? 0) === (shared[key] ?? 0));
    return withKey(palette, "shape", isShared ? undefined : shape);
  });
}

/** Sets a constraint of a color. A color with one exact value first gets rules for the same solid step. */
export function setConstraint(config: Config, name: string, property: Property, rule: Rule | undefined): Config {
  return setRule(toRules(config, name), name, property, rule);
}


/** Adds a hue range to include (it replaces the range) or to exclude (it adds to the excluded ranges). */
export function addHueRange(config: Config, name: string, kind: "include" | "exclude", range: HueRange): Config {
  const start = toRules(config, name);
  const current = start.palettes[name]?.hue;
  const now = current?.rule === "spread" ? current : spread();
  const next = kind === "include" ? spread(range, now.exclude ? { exclude: now.exclude } : {}) : spread(now.range, { exclude: [...(now.exclude ?? []), range] });
  return setRule(start, name, "hue", next);
}

/** Adds or updates a palette exclusion (±within degrees around another palette). */
export function addPaletteExclude(config: Config, name: string, target: string, within = 20): Config {
  if (target === name || !config.palettes[target]) return config;
  const clamped = clamp(Math.round(within), MIN_WITHIN, MAX_WITHIN);
  const start = toRules(config, name);
  const current = start.palettes[name]?.hue;
  const now = current?.rule === "spread" ? current : spread();
  const list = now.exclude ?? [];
  const exists = list.some((e) => isPaletteExclusion(e) && e.palette === target);
  const exclude: HueExclusion[] = exists
    ? list.map((e) => (isPaletteExclusion(e) && e.palette === target ? { palette: target, within: clamped } : e))
    : [...list, { palette: target, within: clamped }];
  return setRule(start, name, "hue", spread(now.range, { exclude }));
}

/** Toggles a palette exclusion on a hue rule: removes it if present, adds it with `within` if absent. */
export function togglePaletteExclude(config: Config, name: string, target: string, within = 20): Config {
  if (target === name || !config.palettes[target]) return config;
  const current = config.palettes[name]?.hue;
  const index = current?.rule === "spread" ? (current.exclude ?? []).findIndex((e) => isPaletteExclusion(e) && e.palette === target) : -1;
  return index >= 0 ? removeExclude(config, name, index) : addPaletteExclude(config, name, target, within);
}

/** Changes one excluded hue range or palette exclusion. */
export function setExclude(config: Config, name: string, index: number, entry: HueExclusion): Config {
  const current = config.palettes[name]?.hue;
  if (current?.rule !== "spread" || !current.exclude?.[index]) return config;
  const exclude = current.exclude.map((r, i) => (i === index ? entry : r));
  return setRule(config, name, "hue", spread(current.range, { exclude }));
}

/** Removes one excluded hue range or palette exclusion. */
export function removeExclude(config: Config, name: string, index: number): Config {
  const current = config.palettes[name]?.hue;
  if (current?.rule !== "spread" || !current.exclude) return config;
  const exclude = current.exclude.filter((_, i) => i !== index);
  return setRule(config, name, "hue", spread(current.range, exclude.length > 0 ? { exclude } : {}));
}

/**
 * Why a row cannot have this number of colors. Undefined when it can.
 * A color that other colors follow has one color: the engine cannot follow a count.
 * The colors of a count have the name and a number, so these names must be free.
 */
export function colorsProblem(config: Config, name: string, count: number): string | undefined {
  if (count <= 1) return undefined;
  if (isFollowing(config, name)) return "Other colors follow this color. A color that others follow has one color.";
  const taken = takenNames(config, name);
  const used = resultNames(name, count).find((n) => taken.has(n));
  return used === undefined ? undefined : `Another color has the name “${used}”. Change one of the names.`;
}

/** Sets the number of colors of a row. More than one needs a free value: a color without one gets a free hue. */
export function setColors(config: Config, name: string, count: number): Config {
  if (!Number.isInteger(count) || count < 1) return config;
  if (count === 1) return setCount(config, name, 1);
  if (colorsProblem(config, name, count)) return config;
  const start = toRules(config, name);
  const palette = start.palettes[name];
  if (!palette) return config;
  const free = properties.some((p) => palette[p]?.rule === "spread") ? start : setRule(start, name, "hue", spread());
  return setCount(free, name, count);
}

/** The starting values of a new color. */
export const presets = ["blank", "neutral", "negative", "warning", "positive", "info", "distinct"] as const;
export type Preset = (typeof presets)[number];

const statusNames = ["negative", "warning", "positive", "info"] as const;

/** A copy of the palettes with a new palette after `after`, or at the end. */
function insertPalette(config: Config, name: string, palette: PaletteConfig, after?: string): Config {
  const entries = Object.entries(config.palettes);
  const at = after === undefined ? entries.length : entries.findIndex(([key]) => key === after) + 1;
  entries.splice(at, 0, [name, palette]);
  return { ...config, palettes: Object.fromEntries(entries) };
}

/**
 * A shape of the default categories in the categories of the config. A category that has another name now
 * is the category at the same place on the lightness scale (the main step of the default category).
 * A step with no category at that place goes away; with no steps left, the color uses the shared steps.
 */
function inCategories(config: Config, shape: Shape): Shape | undefined {
  const categories = categoriesOf(config);
  const placed: Record<string, number> = {};
  for (const [name, count] of Object.entries(shape)) {
    const main = radixCategories[name]?.main;
    const target = categories[name] ? name : Object.entries(categories).find(([, c]) => main !== undefined && c.range[0] <= main && main <= c.range[1])?.[0];
    if (target) placed[target] = (placed[target] ?? 0) + count;
  }
  return Object.keys(placed).length > 0 ? placed : undefined;
}

/** Adds a color with starting values at the end of the list. Returns the config and the name of the new color. */
export function addPreset(config: Config, preset: Preset): { config: Config; name: string } {
  const source = tintSource(config);
  const status = semantics[isColorBlindSafe(config) ? "withoutRedGreen" : "classic"]();
  const distinctExclude = defaultDistinctExclude.filter((e) => config.palettes[e.palette]);
  const palette: PaletteConfig =
    preset === "blank"
      ? { hue: spread() }
      : preset === "neutral"
        ? source
          ? neutral.tinted(source)
          : neutral.pure()
        : preset === "distinct"
          ? withKey(
              { ...defaultConfig.palettes.distinct!, hue: spread(undefined, distinctExclude.length > 0 ? { exclude: distinctExclude } : {}) },
              "shape",
              inCategories(config, defaultConfig.palettes.distinct!.shape!),
            )
          : status[preset];
  const name = freeName(config, preset === "blank" ? "color" : preset, palette.count);
  return { config: insertPalette(config, name, palette), name };
}

/** A copy of a color after it, with a free name. */
export function duplicatePalette(config: Config, name: string): { config: Config; name: string } {
  const palette = config.palettes[name];
  if (!palette) return { config, name };
  const copy = freeName(config, name, palette.count);
  return { config: insertPalette(config, copy, palette, name), name: copy };
}

/**
 * Removes a color. A color that follows it gets the values that it follows now, as exact values,
 * so that it keeps its color. Palette exclusions targeting the removed color are dropped.
 * Returns the names of the detached follower colors.
 */
export function removeKeepingFollowers(config: Config, name: string, result: { palettes: readonly { source: string; solid: Solid }[] } | null): { config: Config; detached: string[] } {
  const solid = result?.palettes.find((palette) => palette.source === name)?.solid;
  const detached: string[] = [];
  let next = removePalette(config, name);
  for (const [other, palette] of Object.entries(next.palettes)) {
    const hue = palette.hue;
    if (hue?.rule === "spread" && hue.exclude?.some((e) => isPaletteExclusion(e) && e.palette === name)) {
      const kept = hue.exclude.filter((e) => !(isPaletteExclusion(e) && e.palette === name));
      next = setRule(next, other, "hue", spread(hue.range, kept.length > 0 ? { exclude: kept } : {}));
    }
    const follows = properties.filter((property) => palette[property]?.rule === "relate" && (palette[property] as { palette: string }).palette === name);
    if (follows.length === 0) continue;
    detached.push(other);
    next = updatePalette(next, other, (current) => {
      const changed: Record<string, unknown> = { ...current };
      for (const property of follows) {
        const rule = current[property] as Extract<Rule, { rule: "relate" }>;
        const value = (solid ? solid[solidKey[property]] : 0) * (rule.factor ?? 1) + (rule.offset ?? 0);
        changed[property] = fix(property === "hue" ? round(wrapHue(value), 1) : round(value, 3));
      }
      return changed as PaletteConfig;
    });
  }
  return { config: next, detached };
}

/** The classic status ranges and the ranges without red and green, by status. */
const statusRanges = (set: SemanticsPreset) =>
  statusNames.map((status) => (semantics[set]()[status].hue as Extract<Rule, { rule: "spread" }>).range!);

/** True when the theme is color-blind safe: the distance between colors includes color blindness. */
export const isColorBlindSafe = (config: Config) => config.distance?.deficiencies === true;

/**
 * One switch for the whole theme. On: each status color (found by its hue range) gets the range without red and green,
 * and the distance between colors includes color blindness. Off gives back the classic ranges.
 */
export function setColorBlindSafe(config: Config, on: boolean): Config {
  const [from, to] = on ? [statusRanges("classic"), statusRanges("withoutRedGreen")] : [statusRanges("withoutRedGreen"), statusRanges("classic")];
  const palettes = Object.fromEntries(
    Object.entries(config.palettes).map(([name, palette]) => {
      const hue = palette.hue;
      const index = hue?.rule === "spread" && hue.range ? from.findIndex((range) => sameJson(range, hue.range)) : -1;
      if (index < 0 || hue?.rule !== "spread") return [name, palette];
      return [name, { ...palette, hue: spread(to[index], hue.exclude ? { exclude: hue.exclude } : {}) }];
    }),
  );
  return setDistance({ ...config, palettes }, { deficiencies: on });
}

/** A category name that no category has. */
export function freeCategoryName(config: Config, base = "category"): string {
  const categories = categoriesOf(config);
  if (!categories[base]) return base;
  for (let n = 2; ; n++) if (!categories[`${base}-${n}`]) return `${base}-${n}`;
}
