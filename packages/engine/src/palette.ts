import { radixBase } from "@color/base-radix";
import Color from "colorjs.io";
import type { Mode, ReferenceBase, ScaleKind } from "./base.ts";
import { fitBase, inverseDistance, type FittedBase } from "./fit.ts";
import { fromLch, hueDifference, toLch } from "./lch.ts";
import { deficiencies, simulate } from "./perception.ts";
import { createScale, type Gamut, type ScaleIssue, type Step } from "./scale.ts";
import { radix12, radixCategories, validateCategories, type Categories, type Limit, type Shape } from "./shape.ts";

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

/** Free inside a range. The engine places it as far as possible from the other palettes. */
export interface SpreadRule {
  readonly rule: "spread";
  /**
   * Default: the full hue circle, chroma 0.05 to 0.25, lightness 0.45 to 0.85.
   * A hue range can wrap past 360, for example [330, 30].
   */
  readonly range?: readonly [number, number];
}

export type Rule = FixRule | RelateRule | SpreadRule;

export const fix = (value: number): FixRule => ({ rule: "fix", value });
export const relate = (palette: string, options: { offset?: number; factor?: number } = {}): RelateRule => ({
  rule: "relate",
  palette,
  ...options,
});
export const spread = (range?: readonly [number, number]): SpreadRule => (range ? { rule: "spread", range } : { rule: "spread" });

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
  readonly fix: Fix;
}

export interface PaletteResult {
  readonly palettes: Palette[];
  readonly diagnostics: Diagnostic[];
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
}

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
    }
    const count = config.count ?? 1;
    if (!Number.isInteger(count) || count < 1) throw new Error(`The count of palette "${name}" must be a whole number of 1 or more`);
    for (const [mode, steps] of Object.entries(config.overrides ?? {})) {
      if (mode !== "light" && mode !== "dark") throw new Error(`Palette "${name}" has overrides for an unknown mode "${mode}"`);
      for (const [step, color] of Object.entries(steps ?? {})) {
        if (!/^[1-9][0-9]*$/.test(step)) throw new Error(`Override "${step}" of palette "${name}" must be a step number`);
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
    properties.flatMap((property) => {
      const rule = member.config[property];
      if (rule?.rule !== "spread") return [];
      const [from, given] = rule.range ?? defaultRanges[property];
      const to = property === "hue" && given < from ? given + 360 : given;
      return [{ key: key(member.name, property), member, from, to, circle: property === "hue" && to - from >= 360 }];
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

/** Natural OKLCH chroma and lightness of the solid step at a hue: the inverse-distance mean of the reference solids by hue. */
function naturalSolids(fit: FittedBase) {
  const solids = (fit.modes.light ?? fit.modes.dark)!.scales.map((scale) => ({
    kind: scale.kind,
    ...toLch(fromLch(scale.solid, fit.space, fit.white), "oklch", 1),
  }));
  const byKind = { color: solids.filter((s) => s.kind === "color"), gray: solids.filter((s) => s.kind === "gray") };
  return (hue: number, kind: ScaleKind, property: "l" | "c") => {
    const scales = byKind[kind];
    const weights = inverseDistance(scales.map((s) => hueDifference(s.h, hue) ** 2));
    const total = weights.reduce((a, b) => a + b, 0);
    return scales.reduce((sum, s, i) => sum + s[property] * weights[i]!, 0) / total;
  };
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

  const solve = (values: readonly number[]) => {
    const cache = new Map<string, { value: number; moving: boolean }>();
    const visiting = new Set<string>();

    const get = (member: Member, property: Property): { value: number; moving: boolean } => {
      const k = key(member.name, property);
      const cached = cache.get(k);
      if (cached) return cached;
      if (visiting.has(k)) throw new Error(`The relate rules of "${member.source}" form a cycle`);
      visiting.add(k);
      const result = compute(member, property);
      visiting.delete(k);
      cache.set(k, result);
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
      if (rule.rule === "spread") return { value: normalize(property, values[variableIndex.get(key(member.name, property))!]!), moving: true };
      const targets = bySource.get(rule.palette);
      if (!targets) throw new Error(`Palette "${member.source}" relates to an unknown palette "${rule.palette}"`);
      if (targets.length > 1) throw new Error(`Palette "${member.source}" relates to "${rule.palette}", which has a count`);
      const target = get(targets[0]!, property);
      return { value: normalize(property, target.value * (rule.factor ?? 1) + (rule.offset ?? 0)), moving: target.moving };
    };

    const solids = new Map<string, Solid>();
    const moving = new Set<string>();
    for (const m of members) {
      const [h, c, l] = properties.map((p) => get(m, p));
      solids.set(m.name, { l: l!.value, c: c!.value, h: h!.value });
      if (h!.moving || c!.moving || l!.moving) moving.add(m.name);
    }
    return { solids, moving };
  };
  return solve;
}

/** Hue goes into [0, 360); chroma is at least 0; lightness is in [0, 1]. */
function normalize(property: Property, value: number): number {
  if (property === "hue") return ((value % 360) + 360) % 360;
  if (property === "chroma") return Math.max(0, value);
  return Math.min(1, Math.max(0, value));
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
 * Places the spread values with a repeatable coordinate search. It raises the smallest
 * distance between a moving palette and any other palette, then the next smallest, and so on.
 */
function place(variables: readonly Variable[], solve: ReturnType<typeof solver>, withDeficiencies: boolean): number[] {
  const values = initialValues(variables);
  if (variables.length === 0) return values;
  const { moving } = solve(values);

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
  const score = (candidate: readonly number[]): number[] => {
    const seen = [...solve(candidate).solids].map(([name, s]) => ({ name, v: viewOf(s) }));
    const distances: number[] = [];
    for (let i = 0; i < seen.length; i++) {
      for (let j = i + 1; j < seen.length; j++) {
        if (moving.has(seen[i]!.name) || moving.has(seen[j]!.name)) distances.push(pairDistance(seen[i]!.v, seen[j]!.v));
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
    variables.forEach((v, i) => {
      const center = values[i]!;
      const span = (v.to - v.from) * width;
      for (let k = 0; k <= GRID; k++) {
        const raw = round === 0 ? v.from + ((v.to - v.from) * k) / GRID : center + span * (k / GRID - 0.5);
        const trial = values.slice();
        trial[i] = v.circle ? raw : Math.min(v.to, Math.max(v.from, raw));
        const s = score(trial);
        if (better(s, best)) {
          best = s;
          values[i] = trial[i]!;
          changed = true;
        }
      }
    });
    if (!changed && round > 0) break;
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
  const { solids } = solve(place(variables, solve, withDeficiencies));

  const minimum = config.distance?.minimum ?? 10;
  const diagnostics: Diagnostic[] = [];
  const byName = new Map(members.map((m) => [m.name, m]));
  const related = new Set(members.flatMap((m) => (m.config.hue?.rule === "relate" ? [m.config.hue.palette] : [])));
  const names = [...solids.keys()];
  const seen = new Map(names.map((name) => [name, views(solids.get(name)!, withDeficiencies)]));
  names.forEach((a, i) =>
    names.slice(i + 1).forEach((b) => {
      const d = distance(seen.get(a)!, seen.get(b)!);
      if (d >= minimum) return;
      diagnostics.push({
        severity: "warning",
        code: "distance",
        message: `"${a}" and "${b}" are hard to tell apart: distance ${d.toFixed(1)}, minimum ${minimum}.`,
        palettes: [a, b],
        fix: distanceFix([byName.get(b)!, byName.get(a)!], solids, related, d),
      });
    }),
  );

  const categories = config.categories ?? radixCategories;
  validateCategories(categories);
  const modes = (["light", "dark"] as const).filter((mode) => fit.modes[mode]);
  const palettes = members.map((member): Palette => {
    const solid = solids.get(member.name)!;
    const kind: ScaleKind = solid.c < GRAY_CHROMA ? "gray" : "color";
    const css = new Color("oklch", [solid.l, solid.c, solid.h]).toString({ precision: 17 });
    const scales: Partial<Record<Mode, Record<Gamut, Step[]>>> = {};
    for (const mode of modes) {
      const background = config.contexts?.[mode] ?? base.background[mode]!;
      const overrides = member.config.overrides?.[mode];
      const run = (gamut: Gamut, using: Categories) =>
        createScale(fit, {
          solid: css,
          kind,
          shape: member.config.shape ?? config.shape ?? radix12,
          categories: using,
          context: { mode, background, gamut },
          adjustSolid: member.config.adjust ?? false,
          ...(overrides ? { overrides } : {}),
        });
      const found: { issue: ScaleIssue; gamut: Gamut }[] = [];
      const make = (gamut: Gamut) => {
        const { steps, issues } = run(gamut, categories);
        found.push(...issues.map((issue) => ({ issue, gamut })));
        return steps;
      };
      scales[mode] = { srgb: make("srgb"), p3: make("p3") };
      // Runs the scales of this palette again with other categories, to check a fix.
      const rerun = (using: Categories) =>
        (["srgb", "p3"] as const).flatMap((gamut) => run(gamut, using).issues.map((issue) => ({ issue, gamut })));
      diagnostics.push(...diagnoseMode(found, member, mode, categories, config.strict ?? false, rerun));
    }
    return { name: member.name, source: member.source, kind, solid, scales };
  });
  return { palettes, diagnostics: shareValues(diagnostics) };
}

/** The one-step fix for two near palettes: free the hue of one that has a fixed hue and that no palette follows. */
function distanceFix(pair: readonly Member[], solids: Map<string, Solid>, related: Set<string>, d: number): Fix {
  const lower = { label: `Lower the minimum distance to ${Math.floor(d)}`, patches: [{ path: ["distance", "minimum"], value: Math.floor(d) }] };
  // The distance to a gray hardly depends on hue, so a hue change only helps two color palettes.
  if (pair.some((m) => solids.get(m.name)!.c < GRAY_CHROMA)) return lower;
  const free = pair.find(
    (m) =>
      m.count === 1 &&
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

/**
 * When several fixes set the same number (a limit or the minimum distance), each takes the smallest of them,
 * so a fix applied later does not raise a value that an earlier fix lowered.
 */
function shareValues(diagnostics: Diagnostic[]): Diagnostic[] {
  const smallest = new Map<string, number>();
  for (const d of diagnostics) {
    for (const p of d.fix.patches) {
      if (typeof p.value !== "number") continue;
      const key = p.path.join("/");
      smallest.set(key, Math.min(smallest.get(key) ?? Infinity, p.value));
    }
  }
  return diagnostics.map((d) => {
    const patches = d.fix.patches.map((p) => (typeof p.value === "number" ? { ...p, value: smallest.get(p.path.join("/"))! } : p));
    const values = patches.map((p) => p.value).join(" and ");
    // Labels of fixes that set numbers show the shared values.
    const label = patches.length === 0
      ? d.fix.label
      : d.fix.label.startsWith("Lower the limit of")
      ? `Lower the limit of "${patches[0]!.path[1]}" to ${values}`
      : d.fix.label.startsWith("Lower the minimum distance")
        ? `Lower the minimum distance to ${values}`
        : d.fix.label;
    return { ...d, fix: { label, patches } };
  });
}

const describe = (limit: Limit) =>
  `${limit.model === "apca" ? "APCA Lc" : "WCAG"} ${limit.min} against ${limit.against === "background" ? "the background" : `"${limit.against}"`}`;

type Measured = { readonly limits: readonly Limit[]; readonly achieved: readonly number[] };

/** The union of the limits of several findings, with the smallest contrast for each. */
function union(findings: readonly Measured[]): Measured {
  const smallest = new Map<Limit, number>();
  for (const f of findings) f.limits.forEach((limit, k) => smallest.set(limit, Math.min(smallest.get(limit) ?? Infinity, f.achieved[k]!)));
  return { limits: [...smallest.keys()], achieved: [...smallest.values()] };
}

/**
 * Turns the findings of one palette in one mode into diagnostics: one for each finding over both gamuts.
 * Steps that moved because another step moved are folded into the diagnostic of that step.
 */
type Rerun = (categories: Categories) => { issue: ScaleIssue; gamut: Gamut }[];
const keyOf = (issue: ScaleIssue) =>
  `${issue.code} ${issue.code === "contrast" ? issue.reason : issue.code === "adjusted" ? issue.cause : "order"} ${issue.step}`;

function diagnoseMode(
  found: readonly { issue: ScaleIssue; gamut: Gamut }[],
  member: Member,
  mode: Mode,
  categories: Categories,
  strict: boolean,
  rerun: Rerun,
): Diagnostic[] {
  const groups = new Map<string, { issues: ScaleIssue[]; gamuts: Set<Gamut> }>();
  for (const { issue, gamut } of found) {
    const key = keyOf(issue);
    const group = groups.get(key) ?? { issues: [], gamuts: new Set<Gamut>() };
    group.issues.push(issue);
    group.gamuts.add(gamut);
    groups.set(key, group);
  }
  const overridePath = (step: number) => ["palettes", member.source, "overrides", mode, String(step)];
  /**
   * Lowers the failing limits so that this finding goes away. The values come from the measured contrast;
   * a run with the lowered limits checks them, and lowers them again if the finding stays (at last to 0).
   */
  const lower = (key: string, category: string, measured: Measured): Fix => {
    const indexes = measured.limits.map((limit) => categories[category]!.limits!.indexOf(limit));
    let mins = measured.achieved.map((a) => Math.floor(a * 100) / 100);
    const withMins = (values: readonly number[]): Categories => {
      const current = categories[category]!;
      const limits = (current.limits ?? []).map((limit, k) => {
        const at = indexes.indexOf(k);
        return at < 0 ? limit : { ...limit, min: values[at]! };
      });
      return { ...categories, [category]: { ...current, limits } };
    };
    for (let attempt = 0; attempt < 3; attempt++) {
      const using = withMins(mins);
      const again = rerun(using).filter(({ issue }) => keyOf(issue) === key);
      if (again.length === 0) break;
      const left = union(again.map(({ issue }) => issue as unknown as Measured));
      const next = mins.map((min, k) => {
        const limit = using[category]!.limits![indexes[k]!]!;
        const at = left.limits.indexOf(limit);
        return at < 0 ? min : Math.min(min - 0.01, Math.floor(left.achieved[at]! * 100) / 100);
      });
      mins = attempt === 2 ? mins.map(() => 0) : next.map((v) => Math.max(0, v));
    }
    return {
      label: `Lower the limit of "${category}" to ${mins.join(" and ")}`,
      patches: indexes.map((index, k) => ({ path: ["categories", category, "limits", String(index), "min"], value: mins[k] })),
    };
  };
  // Moves caused by another step: by the step number of the cause.
  const followers = new Map<number, Set<number>>();
  for (const { issues } of groups.values()) {
    const issue = issues[0]!;
    if (issue.code === "adjusted" && (issue.cause === "order" || issue.cause === "solid")) {
      followers.set(issue.by, (followers.get(issue.by) ?? new Set()).add(issue.step));
    }
  }
  const diagnostics: Diagnostic[] = [];
  for (const [key, { issues, gamuts }] of groups) {
    const first = issues[0]!;
    const where = { palettes: [member.name], mode, gamuts: [...gamuts], step: first.step };
    const at = `"${member.name}" step ${first.step} (${first.category}, ${mode})`;
    const moved = [...(followers.get(first.step) ?? [])];
    const along = moved.length ? ` Steps ${moved.join(", ")} moved with it.` : "";
    const withMoved = moved.length ? { moved } : {};
    if (first.code === "adjusted" && first.cause === "held") {
      const measured = union(issues as unknown as Measured[]);
      const message = `${at} moved from ${first.from}: step ${first.by} (${first.byCategory}) needs it there for ${measured.limits.map(describe).join(" and ")}.${along}`;
      diagnostics.push({
        severity: "warning",
        code: "adjusted",
        message,
        ...where,
        ...withMoved,
        limits: measured.limits,
        fix: lower(key, first.byCategory, measured),
      });
      continue;
    }
    if (first.code === "adjusted" && first.cause !== "contrast") {
      // Folded into the diagnostic of its cause, unless the cause is an override.
      if (member.config.overrides?.[mode]?.[String(first.by)] === undefined) continue;
      const fix = { label: `Remove the override of step ${first.by}`, patches: [{ path: overridePath(first.by), value: undefined }] };
      const message = `${at} moved from ${first.from} to keep the order after the override of step ${first.by}.`;
      diagnostics.push({ severity: "warning", code: "adjusted", message, ...where, fix });
      continue;
    }
    const measured = union(issues as Measured[]);
    if (first.code === "adjusted") {
      const message = `${at} moved from ${first.from} to reach ${measured.limits.map(describe).join(" and ")}.${along}`;
      diagnostics.push({
        severity: "warning",
        code: "adjusted",
        message,
        ...where,
        ...withMoved,
        limits: measured.limits,
        fix: lower(key, first.category, measured),
      });
      continue;
    }
    if (first.code === "order") {
      const message = `${at} stays nearer to the background than step ${first.after}, because its limits do not pass there.`;
      diagnostics.push({ severity: "warning", code: "order", message, ...where, limits: measured.limits, fix: lower(key, first.category, measured) });
      continue;
    }
    const fix: Fix =
      first.reason === "input"
        ? { label: `Let the engine adjust the solid step of "${member.source}"`, patches: [{ path: ["palettes", member.source, "adjust"], value: true }] }
        : first.reason === "override"
          ? { label: "Remove the override", patches: [{ path: overridePath(first.step), value: undefined }] }
          : lower(key, first.category, measured);
    const why = { input: "the input color stays", override: "the step is a manual override", unreachable: "no lightness reaches it" }[first.reason];
    const values = measured.limits.map((limit, k) => `${measured.achieved[k]!.toFixed(2)} for ${describe(limit)}`).join(", ");
    diagnostics.push({
      severity: strict ? "error" : "warning",
      code: "contrast",
      message: `${at} has ${values}: ${why}.`,
      ...where,
      limits: measured.limits,
      fix,
    });
  }
  return diagnostics;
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
