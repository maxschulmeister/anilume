import {
  categorical,
  fix,
  neutral,
  radix12,
  radixCategories,
  semantics,
  spread,
  type Categories,
  type Category,
  type Config,
  type Limit,
  type Mode,
  type PaletteConfig,
  type Property,
  type Rule,
  type Shape,
  type Solid,
} from "@color/engine";
import { LADDER_STEPS } from "./defaults.ts";
import { semanticRoles, statusRole } from "./status.ts";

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

const round = (value: number, digits: number) => Number(value.toFixed(digits));

// Palettes

export function updatePalette(config: Config, name: string, change: (palette: PaletteConfig) => PaletteConfig): Config {
  const palette = config.palettes[name];
  if (!palette) return config;
  return { ...config, palettes: { ...config.palettes, [name]: change(palette) } };
}

/** A name that no palette has: the base, or the base with the first free number. */
export function freeName(config: Config, base: string): string {
  if (!config.palettes[base]) return base;
  for (let n = 2; ; n++) if (!config.palettes[`${base}-${n}`]) return `${base}-${n}`;
}

/** Adds a palette with a free hue: the engine puts it far from the other palettes. */
export function addPalette(config: Config, base = "palette"): { config: Config; name: string } {
  const name = freeName(config, base);
  return { config: { ...config, palettes: { ...config.palettes, [name]: { hue: spread() } } }, name };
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
  if (name !== current && config.palettes[name]) return "Use a name that no other color has.";
  return undefined;
}

/** Renames a palette in place and in the relate rules that follow it. */
export function renamePalette(config: Config, from: string, to: string): Config {
  if (from === to || !config.palettes[from] || nameProblem(config, to, from)) return config;
  const follow = (rule: Rule | undefined) => (rule?.rule === "relate" && rule.palette === from ? { ...rule, palette: to } : rule);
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

/** Changes a palette with one color to rules that fix the same solid step. */
export function toRules(config: Config, name: string, solid: Solid): Config {
  return updatePalette(config, name, ({ color: _color, ...rest }) => ({
    ...rest,
    hue: fix(round(solid.h, 1)),
    chroma: fix(round(solid.c, 3)),
    lightness: fix(round(solid.l, 3)),
  }));
}

export function setAdjust(config: Config, name: string, adjust: boolean): Config {
  return updatePalette(config, name, (palette) => withKey(palette, "adjust", adjust || undefined));
}

/** Removes the shape of one palette, so that it uses the shared steps. */
export function shareShape(config: Config, name: string): Config {
  return updatePalette(config, name, (palette) => withKey(palette, "shape", undefined));
}

/** Sets the color of one step in one mode. Undefined removes the override. */
export function setOverride(config: Config, name: string, mode: Mode, step: number, color: string | undefined): Config {
  return updatePalette(config, name, (palette) => {
    const steps = withKey(palette.overrides?.[mode] ?? {}, String(step), color);
    return withKey(palette, "overrides", withKey(palette.overrides ?? {}, mode, steps));
  });
}

// Group controls: the Gray and Status controls change the rows of their group, with the names that they have.

export type NeutralPreset = keyof typeof neutral;
export type SemanticsPreset = keyof typeof semantics;

const sameJson = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** The palette that a tinted or harmonic gray follows: "brand", or the first palette that can be followed and is not one of the grays. */
export function tintSource(config: Config, grays: readonly string[]): string | undefined {
  const candidates = Object.entries(config.palettes)
    .filter(([name, palette]) => !grays.includes(name) && palette.count === undefined && palette.hue?.rule !== "relate")
    .map(([name]) => name);
  return candidates.includes("brand") ? "brand" : candidates[0];
}

function neutralPreset(config: Config, preset: NeutralPreset, grays: readonly string[]): PaletteConfig | undefined {
  if (preset === "pure") return neutral.pure();
  const source = tintSource(config, grays);
  return source === undefined ? undefined : neutral[preset](source);
}

/**
 * Sets each gray to a preset. Without grays, adds a gray with a free name.
 * A preset that needs a palette to follow does nothing when there is none.
 */
export function applyNeutral(config: Config, preset: NeutralPreset, grays: readonly string[]): Config {
  const palette = neutralPreset(config, preset, grays);
  if (!palette) return config;
  const names = grays.length > 0 ? grays : [freeName(config, "neutral")];
  return { ...config, palettes: { ...config.palettes, ...Object.fromEntries(names.map((name) => [name, palette])) } };
}

/** The gray preset of the config: each gray is equal to it. Undefined without grays or when they are different. */
export function neutralChoice(config: Config, grays: readonly string[]): NeutralPreset | undefined {
  if (grays.length === 0) return undefined;
  return (Object.keys(neutral) as NeutralPreset[]).find((preset) => {
    const palette = neutralPreset(config, preset, grays);
    return palette !== undefined && grays.every((name) => sameJson(config.palettes[name], palette));
  });
}

const semanticsOptions: Record<SemanticsPreset, boolean> = { classic: false, withoutRedGreen: true };

/**
 * Sets the status colors to a preset, by role: each status color gets the preset of its role and keeps its name.
 * A role without a color gets a color with the name of the preset.
 * The set without red and green also measures the distance for color vision deficiencies, as the engine recommends.
 */
export function applySemantics(config: Config, preset: SemanticsPreset, names: readonly string[]): Config {
  const palettes = semantics[preset]();
  const changes = semanticRoles.flatMap((role) => {
    const own = names.filter((name) => statusRole(name) === role);
    return (own.length > 0 ? own : [freeName(config, role)]).map((name) => [name, palettes[role]] as const);
  });
  const next = { ...config, palettes: { ...config.palettes, ...Object.fromEntries(changes) } };
  return semanticsOptions[preset] ? setDistance(next, { deficiencies: true }) : next;
}

/** The status preset of the config: each role has a color, and each status color is equal to the preset of its role. */
export function semanticsChoice(config: Config, names: readonly string[]): SemanticsPreset | undefined {
  const roles = names.map(statusRole);
  if (!semanticRoles.every((role) => roles.includes(role))) return undefined;
  return (Object.keys(semantics) as SemanticsPreset[]).find((preset) => {
    const palettes = semantics[preset]();
    return names.every((name, i) => roles[i] !== undefined && sameJson(config.palettes[name], palettes[roles[i]]));
  });
}

/** The number of chart colors: the count of the first palette with a count. 0 when there is none. */
export function chartCount(config: Config): number {
  return Object.values(config.palettes).find((palette) => palette.count !== undefined)?.count ?? 0;
}

/** The largest number of chart colors in the app. The preview chart shows each. */
export const MAX_CHART_COUNT = 12;

/**
 * Sets the number of chart colors. 0 removes each palette with a count. Without chart colors, a count adds
 * the chart preset. The chart preset stays a preset (above 8 it also spreads the lightness); a changed palette keeps its rules.
 * A count above the maximum becomes the maximum: an old link can have more chart colors.
 */
export function setChartCount(config: Config, value: number): Config {
  if (!Number.isInteger(value) || value < 0) return config;
  const count = Math.min(value, MAX_CHART_COUNT);
  const counted = Object.entries(config.palettes).filter(([, palette]) => palette.count !== undefined);
  if (count === 0) return { ...config, palettes: Object.fromEntries(Object.entries(config.palettes).filter(([, palette]) => palette.count === undefined)) };
  const [first] = counted;
  if (!first) return { ...config, palettes: { ...config.palettes, [freeName(config, "series")]: categorical(count) } };
  const [name, palette] = first;
  const isPreset = sameJson(palette, categorical(palette.count!));
  return updatePalette(config, name, () => (isPreset ? categorical(count) : { ...palette, count }));
}

// Categories and steps

const clamp = (value: number, low: number, high: number) => Math.min(Math.max(value, low), high);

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

/** Sets how many steps a category has in the shared shape. */
export function setSteps(config: Config, name: string, count: number): Config {
  if (!Number.isInteger(count) || count < 0) return config;
  return { ...config, shape: { ...shapeOf(config), [name]: count } };
}

export function categoryNameProblem(config: Config, name: string): string | undefined {
  if (!NAME.test(name)) return "Start with a letter. Use only letters, digits and hyphens.";
  if (name === "page") return "Use a different name. The name “page” is the background.";
  if (categoriesOf(config)[name]) return "Use a name that no other group has.";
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

/** The level of text contrast: WCAG AA (4.5) or AAA (7) for the group "text" against the page background. */
export type TextContrast = "aa" | "aaa";
const textLevels: Record<TextContrast, number> = { aa: 4.5, aaa: 7 };

/** The WCAG limit of the text group against the page background. */
const isTextTarget = (limit: Limit) => limit.against === "page" && (limit.model ?? "wcag") === "wcag";

/** The text contrast of the config. "other": the target is not AA or AAA. "none": the config has no group "text". */
export function textContrast(config: Config): TextContrast | "other" | "none" {
  const text = categoriesOf(config).text;
  if (!text) return "none";
  const min = text.limits?.find(isTextTarget)?.min;
  return min === textLevels.aa ? "aa" : min === textLevels.aaa ? "aaa" : "other";
}

/** Sets the contrast target of the text group against the page background. The other limits stay. */
export function setTextContrast(config: Config, level: TextContrast): Config {
  if (textContrast(config) === "none" || textContrast(config) === level) return config;
  const min = textLevels[level];
  const next = updateLimits(config, "text", (limits) =>
    limits.some(isTextTarget) ? limits.map((limit) => (isTextTarget(limit) ? { ...limit, min } : limit)) : [{ against: "page", min }, ...limits],
  );
  // The default categories are not kept, so the link stays short.
  return sameJson(next.categories, radixCategories) ? withKey(next, "categories", undefined) : next;
}

// Contexts and options

/** Sets the page background of a mode. Undefined gives the background of the base. */
export function setBackground(config: Config, mode: Mode, color: string | undefined): Config {
  return withKey(config, "contexts", withKey(config.contexts ?? {}, mode, color));
}

export function setStrict(config: Config, strict: boolean): Config {
  return withKey(config, "strict", strict || undefined);
}

export function setDistance(config: Config, change: { deficiencies?: boolean; minimum?: number | undefined }): Config {
  let distance = config.distance ?? {};
  if ("deficiencies" in change) distance = withKey(distance, "deficiencies", change.deficiencies || undefined);
  if ("minimum" in change) distance = withKey(distance, "minimum", change.minimum);
  return withKey(config, "distance", distance);
}
