import { radixBase } from "@color/base-radix";
import Color from "colorjs.io";
import type { Mode, ReferenceBase, ScaleKind } from "./base.ts";
import { fitBase, inverseDistance, type FittedBase } from "./fit.ts";
import { fromLch, hueDifference, toLch } from "./lch.ts";
import { deficiencies, simulate } from "./perception.ts";
import { createScale, type Gamut, type ScaleIssue, type Step } from "./scale.ts";
import { paletteName, stepNumber } from "./schema.ts";
import { isTextTarget, radix12, radixCategories, validateCategories, type Categories, type Category, type Limit, type Shape } from "./shape.ts";

export type Property = "hue" | "chroma" | "lightness";

/** A given value. */
export interface FixRule {
  readonly rule: "fix";
  readonly value: number;
}

/** Follows the same property of another palette: value * factor + offset. Hue takes only an offset. */
export interface RelateRule {
  readonly rule: "relate";
  readonly palette: string;
  readonly offset?: number;
  readonly factor?: number;
}

/** A hue range to avoid around another palette: ±within degrees on each side. */
export interface PaletteExclusion {
  readonly palette: string;
  readonly within: number;
}

export type HueExclusion = readonly [number, number] | PaletteExclusion;

export const isPaletteExclusion = (entry: HueExclusion): entry is PaletteExclusion => !Array.isArray(entry);

/** Free inside a range. The engine places it as far as possible from the palettes that are used together with its palette. */
export interface SpreadRule {
  readonly rule: "spread";
  /**
   * Default: the full hue circle, chroma 0.05 to 0.25, lightness 0.45 to 0.85.
   * A hue range can wrap past 360, for example [330, 30].
   */
  readonly range?: readonly [number, number];
  /** Hue only: ranges or palettes ({ palette, within }) that the hue does not go into. Ranges can wrap past 360. */
  readonly exclude?: readonly HueExclusion[];
}

export type Rule = FixRule | RelateRule | SpreadRule;

export const fix = (value: number): FixRule => ({ rule: "fix", value });
export const relate = (palette: string, options: { offset?: number; factor?: number } = {}): RelateRule => ({
  rule: "relate",
  palette,
  ...options,
});
export const spread = (range?: readonly [number, number], options: { exclude?: readonly HueExclusion[] } = {}): SpreadRule => ({
  rule: "spread",
  ...(range ? { range } : {}),
  ...(options.exclude ? { exclude: options.exclude } : {}),
});

/**
 * A palette: a rule for each property of its solid step, in OKLCH.
 * Without a rule, chroma and lightness take the natural values of the base at the hue.
 */
export interface PaletteConfig {
  /** Shorthand that fixes hue, chroma and lightness to this color. */
  readonly color?: string;
  readonly hue?: Rule;
  readonly chroma?: Rule;
  readonly lightness?: Rule;
  /** Makes this many palettes, named "name-1" to "name-n". Each gets its own spread values. */
  readonly count?: number;
  /** Default: the shape of the config. */
  readonly shape?: Shape;
  /** Let the contrast corrections move the solid step. Default: false, the input color stays. */
  readonly adjust?: boolean;
  /** Colors for single steps in each mode, by step number in the shape (1-based). They stay when other inputs change. */
  readonly overrides?: Partial<Record<Mode, Readonly<Record<string, string>>>>;
}

export interface Config {
  readonly palettes: Readonly<Record<string, PaletteConfig>>;
  /** The page background for each mode. Default: the backgrounds of the base. */
  readonly contexts?: Partial<Record<Mode, string>>;
  /** Default: radix-12. */
  readonly shape?: Shape;
  /** Default: the Radix categories. */
  readonly categories?: Categories;
  /** Turns failed contrast limits into errors. Default: false. */
  readonly strict?: boolean;
  /** How the distance between palettes is measured, for spread rules and warnings. */
  readonly distance?: {
    /** Also measure the distance as seen with protan, deutan and tritan color vision. Default: false. */
    readonly deficiencies?: boolean;
    /** Pairs of palettes nearer than this CIEDE2000 distance get a warning. Default: 10. */
    readonly minimum?: number;
  };
}

/** A solid color in OKLCH. */
export interface Solid {
  readonly l: number;
  readonly c: number;
  readonly h: number;
}

export interface Palette {
  readonly name: string;
  /** The palette in the config that made this one. It differs from the name for the palettes of a count. */
  readonly source: string;
  readonly kind: ScaleKind;
  readonly solid: Solid;
  /** A mode is absent when the base does not have it. */
  readonly scales: Partial<Record<Mode, Record<Gamut, Step[]>>>;
}

/** A change to the config: set the value at the path, or remove it when the value is undefined. */
export interface Patch {
  readonly path: readonly string[];
  readonly value: unknown;
}

/** A one-step fix: one or more patches that are applied together. */
export interface Fix {
  readonly label: string;
  readonly patches: readonly Patch[];
}

export interface Diagnostic {
  readonly severity: "error" | "warning";
  /**
   * contrast: a limit fails. adjusted: a correction moved a step away from the ladder (with the steps that moved with it).
   * order: a limit keeps a step nearer to the background than the step before it. distance: two palettes are near.
   */
  readonly code: "contrast" | "adjusted" | "order" | "distance";
  readonly message: string;
  readonly palettes: readonly string[];
  readonly mode?: Mode;
  /** The gamuts where the finding occurs. */
  readonly gamuts?: readonly Gamut[];
  /** Step number in the shape of the palette, 1-based. */
  readonly step?: number;
  /** The limits that fail, or that a correction reached. */
  readonly limits?: readonly Limit[];
  /** Other steps that moved with this one; this diagnostic and its fix cover them too. */
  readonly moved?: readonly number[];
  /** For a distance diagnostic: the distance of the two palettes, on the scale of `distance.minimum`. */
  readonly distance?: number;
  readonly fix: Fix;
}

export interface PaletteResult {
  readonly palettes: Palette[];
  readonly diagnostics: Diagnostic[];
  /** The page background of each mode that the base has: the config contexts, else the backgrounds of the base. */
  readonly contexts: Partial<Record<Mode, string>>;
  /** The categories of the steps: the config categories, else the Radix categories. */
  readonly categories: Categories;
}

const properties: readonly Property[] = ["hue", "chroma", "lightness"];
const defaultRanges: Record<Property, readonly [number, number]> = {
  hue: [0, 360],
  chroma: [0.05, 0.25],
  lightness: [0.45, 0.85],
};
/** Below this OKLCH chroma, a palette uses the gray reference scales. */
const GRAY_CHROMA = 0.04;
/** Search grid: candidates for each variable in each round, and the number of rounds. */
const GRID = 36;
const ROUNDS = 3;

interface Member {
  readonly name: string;
  readonly source: string;
  readonly config: PaletteConfig;
  readonly index: number;
  readonly count: number;
}

interface Variable {
  readonly key: string;
  readonly member: Member;
  readonly from: number;
  /** Larger than `from`. A hue range that wraps ends above 360. */
  readonly to: number;
  readonly circle: boolean;
  /**
   * With excluded hues: the parts of the range that are left, end to end. Then the value goes from 0 to their
   * total length, and `valueOf` gives the hue. So the excluded parts take no space in the search.
   */
  readonly parts?: readonly (readonly [number, number])[];
  /** With palette exclusions: the base hue span [from, to]; parts are resolved dynamically from the referenced palettes. */
  readonly dynamicExclude?: readonly [number, number];
}

/** A hue range as [from, to] with `to` above `from`: a range that wraps ends above 360. */
function hueSpan(range: readonly [number, number] | undefined): [number, number] {
  const [from, given] = range ?? defaultRanges.hue;
  return [from, given < from ? given + 360 : given];
}

/**
 * The parts of a hue range [from, to] (to can be above 360) that are not in an excluded range.
 * On the full circle, the part at the end and the part at the start are one arc, so they become one part.
 */
function partsLeft(from: number, to: number, exclude: readonly (readonly [number, number])[]): [number, number][] {
  let parts: [number, number][] = [[from, to]];
  for (const range of exclude) {
    const [a, end] = hueSpan(range);
    if (end <= a) continue;
    // The same excluded range one turn lower and one turn higher, because the range can go past 360.
    for (const shift of [-360, 0, 360]) {
      const [x, y] = [a + shift, end + shift];
      parts = parts.flatMap(([p, q]): [number, number][] =>
        y <= p || x >= q ? [[p, q]] : ([[p, Math.min(q, x)], [Math.max(p, y), q]] as [number, number][]).filter(([m, n]) => n > m),
      );
    }
  }
  const [first, last] = [parts[0], parts[parts.length - 1]];
  if (to - from >= 360 && parts.length > 1 && first![0] === from && last![1] === to) {
    parts = [...parts.slice(1, -1), [last![0], first![1] + 360]];
  }
  return parts;
}

/** A position along a list of remaining hue arcs, end to end. */
const alongParts = (parts: readonly (readonly [number, number])[], position: number): number => {
  let rest = position;
  for (const [from, to] of parts) {
    if (rest <= to - from) return from + rest;
    rest -= to - from;
  }
  return parts[parts.length - 1]![1];
};

/** The hue range covered by excluding ±within degrees around a hue. */
export function withinRange(hue: number, within: number): readonly [number, number] {
  if (within <= 0) {
    const h = normalize("hue", hue);
    return [h, h];
  }
  if (within >= 180) return [0, 360];
  const end = normalize("hue", hue + within);
  return [normalize("hue", hue - within), end === 0 ? 360 : end];
}

/** The hue of a search value: the value is a position along the parts that are left. */
const valueOf = (variable: Variable, value: number): number => (variable.parts ? alongParts(variable.parts, value) : value);

const finite = (value: number, what: string) => {
  if (!Number.isFinite(value)) throw new Error(`${what} must be a finite number`);
};

/** Hue values are 0 to 360, chroma 0 to 0.5, lightness 0 to 1. A hue range may wrap, so its end can be below its start. */
const bounds: Record<Property, readonly [number, number]> = { hue: [0, 360], chroma: [0, 0.5], lightness: [0, 1] };
function inBounds(property: Property, values: readonly number[], what: string) {
  const [low, high] = bounds[property];
  if (values.some((v) => v < low || v > high)) throw new Error(`${what} must be between ${low} and ${high}`);
}

/** Checks the palettes and makes one member for each palette, or `count` members. */
function expand(palettes: Config["palettes"]): Member[] {
  const members = Object.entries(palettes).flatMap(([name, config]) => {
    // TypeScript callers do not pass parseConfig, so definePalette checks the structure it relies on too.
    if (!new RegExp(paletteName).test(name)) {
      throw new Error(`The palette name "${name}" must start with a letter and have only letters, digits and hyphens`);
    }
    if (config.color !== undefined && properties.some((p) => config[p] !== undefined)) {
      throw new Error(`Palette "${name}" has a color and rules. Use one of them`);
    }
    if (config.color === undefined && config.hue === undefined) {
      throw new Error(`Palette "${name}" needs a hue rule or a color`);
    }
    if (config.color !== undefined && new Color(config.color).alpha !== 1) {
      throw new Error(`The color of palette "${name}" must be opaque`);
    }
    for (const property of properties) {
      const rule = config[property];
      const what = `The ${property} of palette "${name}"`;
      if (rule === undefined) continue;
      if (!["fix", "relate", "spread"].includes(rule.rule)) throw new Error(`${what} has an unknown rule "${String(rule.rule)}"`);
      if (rule.rule === "fix") {
        finite(rule.value, what);
        inBounds(property, [rule.value], what);
      }
      if (rule.rule === "relate") {
        if (property === "hue" && rule.factor !== undefined) throw new Error(`${what} cannot relate with a factor`);
        finite(rule.offset ?? 0, `${what}: the offset`);
        finite(rule.factor ?? 1, `${what}: the factor`);
      }
      if (rule.rule === "spread" && rule.range) {
        rule.range.forEach((v) => finite(v, `${what}: the range`));
        if (property !== "hue" && !(rule.range[0] < rule.range[1])) {
          throw new Error(`${what}: the range must go from low to high`);
        }
        inBounds(property, rule.range, `${what}: the range`);
      }
      if (rule.rule === "spread" && rule.exclude) {
        if (property !== "hue") throw new Error(`${what}: only a hue can exclude ranges`);
        const fixedRanges: (readonly [number, number])[] = [];
        let hasPalette = false;
        for (const entry of rule.exclude) {
          if (isPaletteExclusion(entry)) {
            hasPalette = true;
            finite(entry.within, `${what}: an excluded palette`);
            if (entry.within < 0 || entry.within > 180) {
              throw new Error(`${what}: an excluded palette distance must be between 0 and 180`);
            }
            if (entry.palette === name) throw new Error(`Palette "${name}" cannot exclude itself`);
            if (!Object.hasOwn(palettes, entry.palette)) {
              throw new Error(`Palette "${name}" excludes an unknown palette "${entry.palette}"`);
            }
          } else {
            entry.forEach((v) => finite(v, `${what}: an excluded range`));
            inBounds(property, entry, `${what}: an excluded range`);
            fixedRanges.push(entry);
          }
        }
        const [from, to] = hueSpan(rule.range);
        if (!hasPalette && partsLeft(from, to, fixedRanges).length === 0) throw new Error(`${what} excludes all of its hues`);
      }
    }
    const count = config.count ?? 1;
    if (!Number.isInteger(count) || count < 1) throw new Error(`The count of palette "${name}" must be a whole number of 1 or more`);
    for (const [mode, steps] of Object.entries(config.overrides ?? {})) {
      if (mode !== "light" && mode !== "dark") throw new Error(`Palette "${name}" has overrides for an unknown mode "${mode}"`);
      for (const [step, color] of Object.entries(steps ?? {})) {
        if (!new RegExp(stepNumber).test(step)) throw new Error(`Override "${step}" of palette "${name}" must be a step number`);
        if (new Color(color).alpha !== 1) throw new Error(`The ${mode} override of step ${step} of palette "${name}" must be opaque`);
      }
    }
    if (config.count !== undefined && !properties.some((p) => config[p]?.rule === "spread")) {
      throw new Error(`Palette "${name}" has a count but no spread rule`);
    }
    return Array.from({ length: count }, (_, index) => ({
      name: config.count === undefined ? name : `${name}-${index + 1}`,
      source: name,
      config,
      index,
      count,
    }));
  });
  const names = new Set<string>();
  for (const { name } of members) {
    if (names.has(name)) throw new Error(`Two palettes are named "${name}"`);
    names.add(name);
  }
  return members;
}

const key = (member: string, property: Property) => `${member} ${property}`;

function variablesOf(members: readonly Member[]): Variable[] {
  return members.flatMap((member) =>
    properties.flatMap((property): Variable[] => {
      const rule = member.config[property];
      if (rule?.rule !== "spread") return [];
      const k = key(member.name, property);
      if (property !== "hue") {
        const [from, to] = rule.range ?? defaultRanges[property];
        return [{ key: k, member, from, to, circle: false }];
      }
      const [from, to] = hueSpan(rule.range);
      if (!rule.exclude?.length) return [{ key: k, member, from, to, circle: to - from >= 360 }];
      if (rule.exclude.some(isPaletteExclusion)) {
        return [{ key: k, member, from: 0, to: 1, circle: false, dynamicExclude: [from, to] }];
      }
      const parts = partsLeft(from, to, rule.exclude as readonly (readonly [number, number])[]);
      const length = parts.reduce((sum, [a, b]) => sum + b - a, 0);
      // An exclusion that removes nothing leaves the normal range.
      if (length >= to - from) return [{ key: k, member, from, to, circle: to - from >= 360 }];
      return [{ key: k, member, from: 0, to: length, circle: false, parts }];
    }),
  );
}

/** Starting values: palettes of a count are spaced evenly in their range; others start in the middle. */
function initialValues(variables: readonly Variable[]): number[] {
  return variables.map((v) => {
    const { member } = v;
    const span = v.to - v.from;
    if (member.count === 1) return v.circle ? v.from : v.from + span / 2;
    return v.circle ? v.from + (member.index * span) / member.count : v.from + (member.index * span) / (member.count - 1);
  });
}

/** A reference color with less than this part of the chroma that its neighbors give at its hue is a muted color. */
const MUTED = 0.6;
/** Two reference colors are neighbors when their hues differ by less than this. */
const NEIGHBOR_HUE = 45;

/**
 * Natural OKLCH chroma and lightness of the solid step at a hue: the inverse-distance mean of the reference solids by hue.
 * A muted reference color (Radix brown, between orange and amber) is a choice, not the natural color of its hue, so it does not count.
 * A color is muted only when it has a neighbor on each side: without them, a low chroma can be the limit of the gamut at that hue.
 */
function naturalSolids(fit: FittedBase) {
  const solids = (fit.modes.light ?? fit.modes.dark)!.scales.map((scale) => ({
    kind: scale.kind,
    ...toLch(fromLch(scale.solid, fit.space, fit.white), "oklch", 1),
  }));
  type Reference = (typeof solids)[number];
  const mean = (scales: readonly Reference[], hue: number, property: "l" | "c") => {
    const weights = inverseDistance(scales.map((s) => hueDifference(s.h, hue) ** 2));
    const total = weights.reduce((a, b) => a + b, 0);
    return scales.reduce((sum, s, i) => sum + s[property] * weights[i]!, 0) / total;
  };
  let vivid = solids.filter((s) => s.kind === "color");
  // The most muted color goes first, then the others are measured again: muted colors side by side must not hide each other.
  for (;;) {
    let lowest = MUTED;
    let muted: Reference | undefined;
    for (const s of vivid) {
      const sides = vivid.map((other) => hueDifference(other.h, s.h));
      const neighbors = vivid.filter((other, i) => other !== s && Math.abs(sides[i]!) < NEIGHBOR_HUE);
      if (!sides.some((d) => d < 0 && d > -NEIGHBOR_HUE) || !sides.some((d) => d > 0 && d < NEIGHBOR_HUE)) continue;
      const part = s.c / mean(neighbors, s.h, "c");
      if (part < lowest) [lowest, muted] = [part, s];
    }
    if (!muted) break;
    vivid = vivid.filter((s) => s !== muted);
  }
  const byKind = { color: vivid, gray: solids.filter((s) => s.kind === "gray") };
  return (hue: number, kind: ScaleKind, property: "l" | "c") => mean(byKind[kind], hue, property);
}

class EmptyHueError extends Error {}

interface ResolvedParts {
  readonly parts: readonly (readonly [number, number])[];
  readonly length: number;
}

/**
 * Builds the solver: it computes the solid of each palette from the rules and the spread values.
 * It also finds the moving palettes, whose solid depends on a spread value, directly or through relate.
 */
function solver(members: readonly Member[], variables: readonly Variable[], fit: FittedBase) {
  const bySource = new Map<string, Member[]>();
  for (const m of members) bySource.set(m.source, [...(bySource.get(m.source) ?? []), m]);
  const variableIndex = new Map(variables.map((v, i) => [v.key, i]));
  const colors = new Map(
    members.flatMap((m) => (m.config.color === undefined ? [] : [[m.name, toLch(m.config.color, "oklch", 1)] as const])),
  );
  const natural = naturalSolids(fit);

  const solve = (
    values: readonly number[],
    subset: readonly Member[] = members,
    fixedParts?: ReadonlyMap<string, ResolvedParts>,
  ) => {
    const cache = new Map<string, { value: number; moving: boolean }>();
    const visiting = new Set<string>();
    const partsCache = new Map<string, ResolvedParts>();

    const get = (member: Member, property: Property): { value: number; moving: boolean } => {
      const k = key(member.name, property);
      const cached = cache.get(k);
      if (cached) return cached;
      if (visiting.has(k)) throw new Error(`The rules of "${member.source}" form a cycle`);
      visiting.add(k);
      const result = compute(member, property);
      visiting.delete(k);
      cache.set(k, result);
      return result;
    };

    const resolveParts = (member: Member, variable: Variable): ResolvedParts => {
      const pre = fixedParts?.get(member.source);
      if (pre) return pre;
      const cached = partsCache.get(member.source);
      if (cached) return cached;
      const rule = member.config.hue;
      const resolved: (readonly [number, number])[] = [];
      if (rule?.rule === "spread") {
        for (const entry of rule.exclude ?? []) {
          if (!isPaletteExclusion(entry)) {
            resolved.push(entry);
            continue;
          }
          if (entry.within <= 0) continue;
          for (const target of bySource.get(entry.palette) ?? []) {
            resolved.push(withinRange(get(target, "hue").value, entry.within));
          }
        }
      }
      const parts = partsLeft(variable.dynamicExclude![0], variable.dynamicExclude![1], resolved);
      if (parts.length === 0) throw new EmptyHueError(`The hue of palette "${member.source}" excludes all of its hues`);
      const length = parts.reduce((sum, [a, b]) => sum + b - a, 0);
      const result: ResolvedParts = { parts, length };
      partsCache.set(member.source, result);
      return result;
    };

    const compute = (member: Member, property: Property): { value: number; moving: boolean } => {
      const color = colors.get(member.name);
      if (color) return { value: property === "hue" ? color.h : property === "chroma" ? color.c : color.l, moving: false };
      const rule = member.config[property];
      if (rule === undefined) {
        const hue = get(member, "hue");
        if (property === "chroma") return { value: natural(hue.value, "color", "c"), moving: hue.moving };
        const chroma = get(member, "chroma");
        const kind = chroma.value < GRAY_CHROMA ? "gray" : "color";
        return { value: natural(hue.value, kind, "l"), moving: hue.moving || chroma.moving };
      }
      if (rule.rule === "fix") return { value: normalize(property, rule.value), moving: false };
      if (rule.rule === "spread") {
        const index = variableIndex.get(key(member.name, property))!;
        const variable = variables[index]!;
        if (variable.dynamicExclude) {
          const { parts, length } = resolveParts(member, variable);
          return { value: normalize("hue", alongParts(parts, values[index]! * length)), moving: true };
        }
        return { value: normalize(property, valueOf(variable, values[index]!)), moving: true };
      }
      const targets = bySource.get(rule.palette);
      if (!targets) throw new Error(`Palette "${member.source}" relates to an unknown palette "${rule.palette}"`);
      if (targets.length > 1) throw new Error(`Palette "${member.source}" relates to "${rule.palette}", which has a count`);
      const target = get(targets[0]!, property);
      return { value: normalize(property, target.value * (rule.factor ?? 1) + (rule.offset ?? 0)), moving: target.moving };
    };

    const solids = new Map<string, Solid>();
    const moving = new Set<string>();
    for (const m of subset) {
      const [h, c, l] = properties.map((p) => get(m, p));
      solids.set(m.name, { l: l!.value, c: c!.value, h: h!.value });
      if (h!.moving || c!.moving || l!.moving) moving.add(m.name);
    }
    return { solids, moving, resolveParts };
  };
  return solve;
}

/** Hue goes into [0, 360); chroma is at least 0; lightness is in [0, 1]. */
function normalize(property: Property, value: number): number {
  if (property === "hue") return ((value % 360) + 360) % 360;
  if (property === "chroma") return Math.max(0, value);
  return Math.min(1, Math.max(0, value));
}

/** Single palettes form one group; each counted palette is its own group. */
const SINGLE = "$single";
const groupOf = (member: Member) => (member.config.count === undefined ? SINGLE : member.source);

/**
 * True when two palettes are used together, so that a user must tell them apart: the palettes of one count
 * (the colors of a chart), or two single palettes. A chart color and a status color are not such a pair.
 */
const together = (a: Member, b: Member) => a.source === b.source || (a.config.count === undefined && b.config.count === undefined);

/**
 * Dependency-first stages of palette groups (Tarjan SCCs).
 * A group that excludes or relates to a palette in another group is solved after it, so upstream palettes are never steered by it.
 */
function stagesOf(members: readonly Member[]): Set<string>[] {
  const groupBySource = new Map<string, string>();
  const groups: string[] = [];
  for (const m of members) {
    const g = groupOf(m);
    groupBySource.set(m.source, g);
    if (!groups.includes(g)) groups.push(g);
  }
  const deps = new Map<string, Set<string>>(groups.map((g) => [g, new Set()]));
  for (const m of members) {
    const g = groupOf(m);
    for (const property of properties) {
      const rule = m.config[property];
      if (rule?.rule === "relate") {
        const target = groupBySource.get(rule.palette);
        if (target && target !== g) deps.get(g)!.add(target);
      }
    }
    const hue = m.config.hue;
    if (hue?.rule === "spread" && hue.exclude) {
      for (const entry of hue.exclude) {
        if (!isPaletteExclusion(entry)) continue;
        const target = groupBySource.get(entry.palette);
        if (target && target !== g) deps.get(g)!.add(target);
      }
    }
  }
  let next = 0;
  const index = new Map<string, number>();
  const low = new Map<string, number>();
  const onStack = new Set<string>();
  const stack: string[] = [];
  const stages: Set<string>[] = [];
  const visit = (g: string) => {
    index.set(g, next);
    low.set(g, next++);
    stack.push(g);
    onStack.add(g);
    for (const dep of deps.get(g)!) {
      if (!index.has(dep)) {
        visit(dep);
        low.set(g, Math.min(low.get(g)!, low.get(dep)!));
      } else if (onStack.has(dep)) {
        low.set(g, Math.min(low.get(g)!, index.get(dep)!));
      }
    }
    if (low.get(g) === index.get(g)) {
      const stage = new Set<string>();
      for (;;) {
        const top = stack.pop()!;
        onStack.delete(top);
        stage.add(top);
        if (top === g) break;
      }
      stages.push(stage);
    }
  };
  for (const g of groups) if (!index.has(g)) visit(g);
  return stages;
}

/** The colors to compare for one solid: as shown in sRGB, and optionally as seen with each deficiency. */
function views(solid: Solid, withDeficiencies: boolean): Color[] {
  const shown = new Color("oklch", [solid.l, solid.c, solid.h]).to("srgb").toGamut({ method: "css" });
  const all = withDeficiencies ? [shown, ...deficiencies.map((d) => simulate(shown, d))] : [shown];
  return all.map((color) => color.to("lab"));
}

const distance = (a: readonly Color[], b: readonly Color[]) => Math.min(...a.map((x, i) => x.deltaE2000(b[i]!)));

/** True when the sorted distances `a` are better than `b`: the first one that differs is larger (leximin). */
function better(a: readonly number[], b: readonly number[]): boolean {
  for (let i = 0; i < a.length; i++) {
    if (Math.abs(a[i]! - b[i]!) > 1e-9) return a[i]! > b[i]!;
  }
  return false;
}

/**
 * Places the spread values with a repeatable coordinate search, one dependency stage at a time. It raises the smallest
 * distance between a moving palette and a palette that is used together with it, then the next smallest, and so on.
 */
function place(
  members: readonly Member[],
  variables: readonly Variable[],
  solve: ReturnType<typeof solver>,
  byName: ReadonlyMap<string, Member>,
  withDeficiencies: boolean,
): number[] {
  const values = initialValues(variables);
  if (variables.length === 0) return values;

  const groupBySource = new Map(members.map((m) => [m.source, groupOf(m)]));
  const viewCache = new Map<string, Color[]>();
  const viewOf = (s: Solid) => {
    const k = `${s.l} ${s.c} ${s.h}`;
    let v = viewCache.get(k);
    if (!v) viewCache.set(k, (v = views(s, withDeficiencies)));
    return v;
  };
  const pairCache = new WeakMap<Color[], WeakMap<Color[], number>>();
  const pairDistance = (a: Color[], b: Color[]) => {
    let row = pairCache.get(a);
    if (!row) pairCache.set(a, (row = new WeakMap()));
    let d = row.get(b);
    if (d === undefined) row.set(b, (d = distance(a, b)));
    return d;
  };

  for (const stage of stagesOf(members)) {
    const stageVars = variables.flatMap((v, i) => (stage.has(groupOf(v.member)) ? [{ v, i }] : []));
    if (stageVars.length === 0) continue;

    const stageMembers = members.filter((m) => stage.has(groupOf(m)));
    const fixedParts = new Map<string, ResolvedParts>();
    let hasSameStageDynamic = false;
    const pre = solve(values, []);
    for (const { v } of stageVars) {
      if (!v.dynamicExclude || fixedParts.has(v.member.source)) continue;
      const rule = v.member.config.hue;
      const sameStage =
        rule?.rule === "spread" &&
        (rule.exclude ?? []).some((e) => isPaletteExclusion(e) && stage.has(groupBySource.get(e.palette)!));
      if (sameStage) hasSameStageDynamic = true;
      else fixedParts.set(v.member.source, pre.resolveParts(v.member, v));
    }

    const score = (candidate: readonly number[]): number[] | null => {
      let solids: Map<string, Solid>;
      let moving: Set<string>;
      try {
        ({ solids, moving } = solve(candidate, stageMembers, fixedParts));
      } catch (err) {
        if (hasSameStageDynamic && err instanceof EmptyHueError) return null;
        throw err;
      }
      const seen = [...solids].map(([name, s]) => ({ name, member: byName.get(name)!, v: viewOf(s) }));
      const distances: number[] = [];
      for (let i = 0; i < seen.length; i++) {
        for (let j = i + 1; j < seen.length; j++) {
          const [a, b] = [seen[i]!, seen[j]!];
          if ((moving.has(a.name) || moving.has(b.name)) && together(a.member, b.member)) distances.push(pairDistance(a.v, b.v));
        }
      }
      return distances.sort((a, b) => a - b);
    };

    let best = score(values);
    for (let round = 0; round < ROUNDS; round++) {
      // Round 0 searches the whole range; each later round searches one grid cell of the
      // previous round on each side of the current value.
      const width = 2 / GRID ** round;
      let changed = false;
      for (const { v, i } of stageVars) {
        const center = values[i]!;
        const span = (v.to - v.from) * width;
        for (let k = 0; k <= GRID; k++) {
          const raw = round === 0 ? v.from + ((v.to - v.from) * k) / GRID : center + span * (k / GRID - 0.5);
          const trial = values.slice();
          trial[i] = v.circle ? raw : Math.min(v.to, Math.max(v.from, raw));
          const s = score(trial);
          if (s !== null && (best === null || better(s, best))) {
            best = s;
            values[i] = trial[i]!;
            changed = true;
          }
        }
      }
      if (!changed && round > 0) break;
    }
  }
  return values;
}

// Each base is fitted once.
const fits = new WeakMap<ReferenceBase, FittedBase>();

/** Resolves the rules of each palette into a solid color, then makes its steps in each mode and gamut. */
export function definePalette(config: Config, options: { base?: ReferenceBase } = {}): PaletteResult {
  const base = options.base ?? radixBase;
  let fit = fits.get(base);
  if (!fit) fits.set(base, (fit = fitBase(base)));
  const members = expand(config.palettes);
  const variables = variablesOf(members);
  const solve = solver(members, variables, fit);
  const withDeficiencies = config.distance?.deficiencies ?? false;
  const byName = new Map(members.map((m) => [m.name, m]));
  const { solids } = solve(place(members, variables, solve, byName, withDeficiencies));

  const minimum = config.distance?.minimum ?? 10;
  const diagnostics: Diagnostic[] = [];
  const related = new Set(members.flatMap((m) => (m.config.hue?.rule === "relate" ? [m.config.hue.palette] : [])));
  const names = [...solids.keys()];
  const seen = new Map(names.map((name) => [name, views(solids.get(name)!, withDeficiencies)]));
  names.forEach((a, i) =>
    names.slice(i + 1).forEach((b) => {
      if (!together(byName.get(a)!, byName.get(b)!)) return;
      const d = distance(seen.get(a)!, seen.get(b)!);
      if (d >= minimum) return;
      diagnostics.push({
        severity: "warning",
        code: "distance",
        message: `"${a}" and "${b}" are hard to tell apart: distance ${d.toFixed(1)}, minimum ${minimum}.`,
        palettes: [a, b],
        distance: d,
        fix: distanceFix([byName.get(b)!, byName.get(a)!], solids, related, d),
      });
    }),
  );

  const categories = config.categories ?? radixCategories;
  validateCategories(categories);
  const checks = new Map<Diagnostic, Check>();
  const modes = (["light", "dark"] as const).filter((mode) => fit.modes[mode]);
  const palettes = members.map((member): Palette => {
    const solid = solids.get(member.name)!;
    const kind: ScaleKind = solid.c < GRAY_CHROMA ? "gray" : "color";
    const css = new Color("oklch", [solid.l, solid.c, solid.h]).toString({ precision: 17 });
    const scales: Partial<Record<Mode, Record<Gamut, Step[]>>> = {};
    for (const mode of modes) {
      const background = config.contexts?.[mode] ?? base.background[mode]!;
      const overrides = member.config.overrides?.[mode];
      const run = (gamut: Gamut, using: Categories, adjust = member.config.adjust ?? false, without: readonly number[] = []) =>
        createScale(fit, {
          solid: css,
          kind,
          shape: member.config.shape ?? config.shape ?? radix12,
          categories: using,
          context: { mode, background, gamut },
          adjustSolid: adjust,
          ...(overrides ? { overrides: withoutKeys(overrides, without.map(String)) } : {}),
        });
      const found: { issue: ScaleIssue; gamut: Gamut }[] = [];
      const make = (gamut: Gamut) => {
        const { steps, issues } = run(gamut, categories);
        found.push(...issues.map((issue) => ({ issue, gamut })));
        return steps;
      };
      scales[mode] = { srgb: make("srgb"), p3: make("p3") };
      // Runs the scales of this palette again with other categories, or with the solid step free, to check a fix.
      const rerun = (using: Categories, adjust?: boolean, without?: readonly number[]) =>
        (["srgb", "p3"] as const).flatMap((gamut) => run(gamut, using, adjust, without).issues.map((issue) => ({ issue, gamut })));
      const diagnosed = diagnoseMode(found, member, mode, categories, config.strict ?? false, rerun);
      diagnostics.push(...diagnosed.diagnostics);
      diagnosed.checks.forEach((check, d) => checks.set(d, check));
    }
    return { name: member.name, source: member.source, kind, solid, scales };
  });
  const contexts = Object.fromEntries(modes.map((mode) => [mode, config.contexts?.[mode] ?? base.background[mode]!]));
  return { palettes, diagnostics: shareValues(diagnostics, checks, categories), contexts, categories };
}

/** How far the lightness fix lets a single palette go from its lightness. */
const LIGHTNESS_FIX = 0.15;

/**
 * The one-step fix for two near palettes. In this order: let the engine vary the lightness of a palette that it placed;
 * free the hue of a palette that has a fixed hue and that no palette follows; lower the minimum.
 */
function distanceFix(pair: readonly Member[], solids: Map<string, Solid>, related: Set<string>, d: number): Fix {
  // A color that the engine placed can change before a color that the user gave. First its lightness,
  // which also separates colors for color vision deficiencies. The palettes of a count get the full range.
  // A single palette stays near its lightness: at the dark end of the range, a warm color is a brown.
  const placed = pair.find((m) => m.config.lightness === undefined && properties.some((p) => m.config[p]?.rule === "spread"));
  if (placed) {
    const [low, high] = defaultRanges.lightness;
    const { l } = solids.get(placed.name)!;
    const near = [Math.max(low, l - LIGHTNESS_FIX), Math.min(high, l + LIGHTNESS_FIX)].map((value) => Math.round(value * 100) / 100);
    const isCount = placed.config.count !== undefined;
    if (isCount || near[0]! < near[1]!) {
      return {
        label: `Let the engine vary the lightness of "${placed.source}"`,
        patches: [{ path: ["palettes", placed.source, "lightness"], value: isCount ? spread() : spread([near[0]!, near[1]!]) }],
      };
    }
  }
  const lower = { label: `Lower the minimum distance to ${Math.floor(d)}`, patches: [{ path: ["distance", "minimum"], value: Math.floor(d) }] };
  // The distance to a gray hardly depends on hue, so a hue change only helps two color palettes.
  if (pair.some((m) => solids.get(m.name)!.c < GRAY_CHROMA)) return lower;
  const free = pair.find(
    (m) =>
      m.config.count === undefined &&
      !related.has(m.source) &&
      solids.get(m.name)!.c >= GRAY_CHROMA &&
      (m.config.hue?.rule === "fix" || m.config.color !== undefined),
  );
  if (!free) return lower;
  const label = `Let the engine choose the hue of "${free.source}"`;
  if (free.config.hue) return { label, patches: [{ path: ["palettes", free.source, "hue"], value: spread() }] };
  // A color shorthand becomes rules that keep its chroma and lightness.
  const { color: _, ...rest } = free.config;
  const { c, l } = solids.get(free.name)!;
  return { label, patches: [{ path: ["palettes", free.source], value: { ...rest, hue: spread(), chroma: fix(c), lightness: fix(l) } }] };
}

/** The label of a fix that lowers limits, from its patches: each limit by its category and target. */
function lowerLabel(patches: readonly Patch[], categories: Categories): string {
  const part = (p: Patch) => {
    const limit = categories[p.path[1]!]?.limits?.[Number(p.path[3])];
    return `"${p.path[1]}" against ${limit?.against === "page" ? "the page" : targetName(limit?.against)} to ${p.value}`;
  };
  return patches.length === 1 ? `Lower the limit of ${part(patches[0]!)}` : `Lower the limits of ${patches.map(part).join(", ")}`;
}

function removalLabel(steps: readonly number[]): string {
  const sorted = [...steps].sort((a, b) => a - b);
  const list = sorted.length === 1 ? `${sorted[0]}` : `${sorted.slice(0, -1).join(", ")} and ${sorted.at(-1)}`;
  return `Remove the ${sorted.length === 1 ? "override of step" : "overrides of steps"} ${list}`;
}

/** Checks whether a fix with these patch values still removes its diagnostic. */
type Check = (values: readonly number[]) => boolean;

/**
 * When several fixes set the same number (a limit or the minimum distance), each takes the smallest of them,
 * so a fix applied later does not raise a value that an earlier fix lowered. A fix keeps its own value
 * when the shared one does not remove its diagnostic.
 */
function shareValues(diagnostics: Diagnostic[], checks: Map<Diagnostic, Check>, categories: Categories): Diagnostic[] {
  const smallest = new Map<string, number>();
  for (const d of diagnostics) {
    for (const p of d.fix.patches) {
      if (typeof p.value !== "number") continue;
      const key = p.path.join("/");
      smallest.set(key, Math.min(smallest.get(key) ?? Infinity, p.value));
    }
  }
  return diagnostics.map((d) => {
    if (!d.fix.patches.some((p) => typeof p.value === "number")) return d;
    const shared = d.fix.patches.map((p) => (typeof p.value === "number" ? { ...p, value: smallest.get(p.path.join("/"))! } : p));
    const changed = shared.some((p, k) => p.value !== d.fix.patches[k]!.value);
    const check = checks.get(d);
    const numbers = shared.filter((p) => typeof p.value === "number").map((p) => p.value as number);
    const patches = changed && check && !check(numbers) ? d.fix.patches : shared;
    const numeric = patches.filter((p) => typeof p.value === "number");
    const removal = d.fix.label.startsWith("Remove the override") ? [d.fix.label.split(";")[0]!] : [];
    const label =
      d.code === "distance" ? `Lower the minimum distance to ${patches[0]!.value}` : [...removal, lowerLabel(numeric, categories)].join("; ");
    return { ...d, fix: { label, patches } };
  });
}

/** A text color by its name, a category in quotes. */
const targetName = (against: string | undefined) => (against !== undefined && isTextTarget(against) ? against : `"${against}"`);

const describe = (limit: Limit) =>
  `${limit.model === "apca" ? "APCA Lc" : "WCAG"} ${limit.min} against ${limit.against === "page" ? "the page background" : targetName(limit.against)}`;

type Measured = {
  readonly limits: readonly Limit[];
  readonly achieved: readonly number[];
  /** The category that has each limit; default: the category of the finding. */
  readonly owners?: readonly string[];
  readonly category?: string;
};

/** The union of the limits of several findings, with the smallest contrast for each. */
function union(findings: readonly Measured[]): Measured {
  const smallest = new Map<Limit, { achieved: number; owner: string | undefined }>();
  for (const f of findings) {
    f.limits.forEach((limit, k) => {
      const known = smallest.get(limit);
      if (!known || f.achieved[k]! < known.achieved) smallest.set(limit, { achieved: f.achieved[k]!, owner: f.owners?.[k] ?? f.category });
    });
  }
  const values = [...smallest.values()];
  const owners = values.every((v) => v.owner !== undefined) ? { owners: values.map((v) => v.owner!) } : {};
  return { limits: [...smallest.keys()], achieved: values.map((v) => v.achieved), ...owners };
}

/**
 * Turns the findings of one palette in one mode into diagnostics: one for each finding over both gamuts.
 * Steps that moved because another step moved are folded into the diagnostic of that step.
 */
/** Runs the scales of one palette in one mode again: with other categories, the solid step free, or one override removed. */
type Rerun = (categories: Categories, adjust?: boolean, without?: readonly number[]) => { issue: ScaleIssue; gamut: Gamut }[];

const withoutKeys = <T>(record: Readonly<Record<string, T>>, keys: readonly string[]) =>
  Object.fromEntries(Object.entries(record).filter(([k]) => !keys.includes(k)));
const keyOf = (issue: ScaleIssue) =>
  `${issue.code} ${issue.code === "contrast" ? issue.reason : issue.code === "adjusted" ? issue.cause : "order"} ${issue.step}`;

function diagnoseMode(
  found: readonly { issue: ScaleIssue; gamut: Gamut }[],
  member: Member,
  mode: Mode,
  categories: Categories,
  strict: boolean,
  rerun: Rerun,
): { diagnostics: Diagnostic[]; checks: Map<Diagnostic, Check> } {
  const groups = new Map<string, { issues: ScaleIssue[]; gamuts: Set<Gamut> }>();
  for (const { issue, gamut } of found) {
    const key = keyOf(issue);
    const group = groups.get(key) ?? { issues: [], gamuts: new Set<Gamut>() };
    group.issues.push(issue);
    group.gamuts.add(gamut);
    groups.set(key, group);
  }
  const overridePath = (step: number) => ["palettes", member.source, "overrides", mode, String(step)];
  const checks = new Map<Diagnostic, Check>();
  /**
   * Lowers the limits so that this finding goes away; each limit belongs to its owner category. The values come
   * from the measured contrast; a run with the lowered limits checks them, and lowers them again if the finding
   * stays (at last to 0). Returns the fix and a check for other values.
   */
  const removeOverride = (step: number): Patch => ({ path: overridePath(step), value: undefined });
  const lower = (key: string, measured: Measured, owner: string, without: readonly number[] = []): { fix: Fix; check: Check } => {
    const step = Number(key.split(" ").at(-1));
    const code = key.split(" ")[0];
    // The limits to lower, each with its owner category and its index there. Limits of other steps that still
    // hold the step after a try join the list.
    const entries = measured.limits.map((limit, k) => {
      const name = measured.owners?.[k] ?? owner;
      return { owner: name, index: categories[name]!.limits!.indexOf(limit), min: Math.floor(measured.achieved[k]! * 100) / 100 };
    });
    const withMins = (values: readonly number[]): Categories => {
      const next: Record<string, Category> = { ...categories };
      entries.forEach(({ owner: name, index }, k) => {
        const current = next[name]!;
        next[name] = { ...current, limits: current.limits!.map((limit, n) => (n === index ? { ...limit, min: values[k]! } : limit)) };
      });
      return next;
    };
    const ledBy = (issue: ScaleIssue) =>
      issue.code === "adjusted" && (issue.cause === "order" || issue.cause === "solid") && !without.includes(issue.by)
        ? member.config.overrides?.[mode]?.[String(issue.by)] !== undefined
          ? issue.by
          : undefined
        : undefined;
    // The same finding: the same code on the same step, whatever its cause. A step that only follows another
    // folds into that step's diagnostic, unless an override leads it.
    const left = (using: Categories) =>
      rerun(using, undefined, without).filter(
        ({ issue }) =>
          issue.code === code &&
          issue.step === step &&
          !(issue.code === "adjusted" && (issue.cause === "order" || issue.cause === "solid") && ledBy(issue) === undefined),
      );
    // A few tries with measured values; then 0 for every limit, again with the limits that still hold the step.
    const ATTEMPTS = 6;
    const FALLBACK = 3;
    let again: ReturnType<typeof left> = [];
    for (let attempt = 0; attempt < ATTEMPTS + FALLBACK; attempt++) {
      if (attempt >= ATTEMPTS - 1) entries.forEach((e) => (e.min = 0));
      const values = entries.map((e) => e.min);
      const using = withMins(values);
      again = left(using);
      if (again.length === 0) break;
      // Findings without limits (a step that moved to keep the order) only make the values go lower.
      const remaining = union(again.flatMap(({ issue }) => ("limits" in issue ? [issue as unknown as Measured] : [])));
      if (remaining.limits.length === 0) entries.forEach((e) => (e.min = Math.max(0, e.min - 0.01)));
      remaining.limits.forEach((limit, k) => {
        const achieved = Math.floor(remaining.achieved[k]! * 100) / 100;
        const at = entries.findIndex((e) => using[e.owner]!.limits![e.index] === limit);
        if (at >= 0) entries[at]!.min = Math.max(0, Math.min(entries[at]!.min - 0.01, achieved));
        else {
          const name = remaining.owners?.[k] ?? again[0]!.issue.category;
          entries.push({ owner: name, index: using[name]!.limits!.indexOf(limit), min: attempt >= ATTEMPTS - 1 ? 0 : achieved });
        }
      });
    }
    // Overrides that lead the step: remove them too, and lower what still holds the step without them.
    const leader = again.map(({ issue }) => ledBy(issue)).find((by) => by !== undefined);
    if (leader !== undefined) return lower(key, { limits: [], achieved: [] }, owner, [...without, leader]);
    const patches: Patch[] = [
      ...without.map(removeOverride),
      ...entries.map((e) => ({ path: ["categories", e.owner, "limits", String(e.index), "min"], value: e.min })),
    ];
    const label = [
      ...(without.length ? [removalLabel(without)] : []),
      ...(entries.length ? [lowerLabel(patches.filter((p) => typeof p.value === "number"), categories)] : []),
    ].join("; ");
    return { fix: { label, patches }, check: (values) => left(withMins(values)).length === 0 };
  };
  const push = (diagnostic: Diagnostic, check?: Check) => {
    diagnostics.push(diagnostic);
    if (check) checks.set(diagnostic, check);
  };
  // Moves caused by another step, in each gamut: by the step number of the cause. A step with its own finding
  // in that gamut is not listed; its own diagnostic covers it there.
  const ownFinding = new Set(
    found.flatMap(({ issue, gamut }) =>
      issue.code === "adjusted" && (issue.cause === "contrast" || issue.cause === "held") ? [`${issue.step} ${gamut}`] : [],
    ),
  );
  const followers = new Map<number, Set<number>>();
  const folded = new Set<string>();
  for (const { issue, gamut } of found) {
    if (issue.code !== "adjusted" || (issue.cause !== "order" && issue.cause !== "solid")) continue;
    if (ownFinding.has(`${issue.step} ${gamut}`) || member.config.overrides?.[mode]?.[String(issue.by)] !== undefined) continue;
    followers.set(issue.by, (followers.get(issue.by) ?? new Set()).add(issue.step));
    folded.add(`${issue.step} ${gamut}`);
  }
  const diagnostics: Diagnostic[] = [];
  for (const [key, { issues, gamuts }] of groups) {
    const first = issues[0]!;
    const where = { palettes: [member.name], mode, gamuts: [...gamuts], step: first.step };
    const at = `"${member.name}" step ${first.step} (${first.category}, ${mode})`;
    const moved = [...(followers.get(first.step) ?? [])];
    const along = moved.length ? ` ${moved.length === 1 ? "Step" : "Steps"} ${moved.join(", ")} moved with it.` : "";
    const withMoved = moved.length ? { moved } : {};
    if (first.code === "adjusted" && (first.cause === "order" || first.cause === "solid")) {
      // Folded into the diagnostic of its cause, or covered by its own finding, unless an override leads it.
      if ([...gamuts].every((g) => folded.has(`${first.step} ${g}`) || ownFinding.has(`${first.step} ${g}`))) continue;
      const { fix, check } = lower(key, { limits: [], achieved: [] }, first.category, [first.by]);
      const message = `${at} moved from ${first.from} to keep the order after the override of step ${first.by}.`;
      push({ severity: "warning", code: "adjusted", message, ...where, fix }, check);
      continue;
    }
    const measured = union(issues as unknown as Measured[]);
    const limits = measured.limits
      .map((limit, k) => (measured.owners && measured.owners[k] !== first.category ? `${describe(limit)} (of "${measured.owners[k]}")` : describe(limit)))
      .join(" and ");
    if (first.code === "adjusted") {
      const { fix, check } = lower(key, measured, first.category);
      const message =
        first.cause === "held"
          ? `${at} moved from ${first.from}: other steps need it there for ${limits}.${along}`
          : `${at} moved from ${first.from} to reach ${limits}.${along}`;
      push({ severity: "warning", code: "adjusted", message, ...where, ...withMoved, limits: measured.limits, fix }, check);
      continue;
    }
    if (first.code === "order") {
      const { fix, check } = lower(key, measured, first.category);
      const message = `${at} stays nearer to the background than step ${first.after}, because its limits do not pass there.`;
      push({ severity: "warning", code: "order", message, ...where, limits: measured.limits, fix }, check);
      continue;
    }
    // Letting the engine adjust the solid step helps only when a lightness reaches the limits.
    const adjustable =
      first.reason === "input" &&
      !rerun(categories, true).some(({ issue }) => issue.code === "contrast" && issue.step === first.step);
    // Removing an override helps only when the step without it meets its limits.
    const removable =
      first.reason === "override" &&
      !rerun(categories, undefined, [first.step]).some(({ issue }) => issue.code === "contrast" && issue.step === first.step);
    const lowered = !adjustable && !removable ? lower(key, measured, first.category) : undefined;
    const fix: Fix = adjustable
      ? { label: `Let the engine adjust the solid step of "${member.source}"`, patches: [{ path: ["palettes", member.source, "adjust"], value: true }] }
      : removable
        ? { label: "Remove the override", patches: [{ path: overridePath(first.step), value: undefined }] }
        : lowered!.fix;
    const why = { input: "the input color stays", override: "the step is a manual override", unreachable: "no lightness reaches it" }[first.reason];
    const values = measured.limits.map((limit, k) => `${measured.achieved[k]!.toFixed(2)} for ${describe(limit)}`).join(", ");
    push(
      { severity: strict ? "error" : "warning", code: "contrast", message: `${at} has ${values}: ${why}.`, ...where, limits: measured.limits, fix },
      lowered?.check,
    );
  }
  return { diagnostics, checks };
}

/**
 * Applies one patch to a config and returns the new config; the input stays as it is.
 * A patch into the categories starts from the default Radix categories when the config has none.
 */
export function applyPatch(config: Config, patch: Patch): Config {
  const start = patch.path[0] === "categories" && config.categories === undefined ? { ...config, categories: radixCategories } : config;
  const set = (node: unknown, path: readonly string[]): unknown => {
    const [key, ...rest] = path;
    if (key === undefined) return patch.value;
    const copy: Record<string, unknown> | unknown[] = Array.isArray(node) ? [...node] : { ...(node as object | undefined) };
    if (rest.length === 0 && patch.value === undefined) {
      if (Array.isArray(copy)) copy.splice(Number(key), 1);
      else delete copy[key];
      return copy;
    }
    (copy as Record<string, unknown>)[key] = set((copy as Record<string, unknown>)[key], rest);
    return copy;
  };
  return set(start, patch.path) as Config;
}

/** Applies all patches of a fix. */
export const applyFix = (config: Config, fix: Fix): Config => fix.patches.reduce(applyPatch, config);
