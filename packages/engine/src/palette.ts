import { radixBase } from "@color/base-radix";
import Color from "colorjs.io";
import type { Mode, ReferenceBase, ScaleKind } from "./base.ts";
import { fitBase, type FittedBase } from "./fit.ts";
import { hueDifference } from "./lch.ts";
import { deficiencies, simulate } from "./perception.ts";
import { createScale, type Gamut, type Step } from "./scale.ts";
import { radix12, radixCategories, type Categories, type Shape } from "./shape.ts";

export type Property = "hue" | "chroma" | "lightness";

/** A given value. */
export interface FixRule {
  readonly rule: "fix";
  readonly value: number;
}

/** Follows the same property of another palette: value * factor + offset. */
export interface RelateRule {
  readonly rule: "relate";
  readonly palette: string;
  readonly offset?: number;
  readonly factor?: number;
}

/** Free inside a range. The engine places it as far as possible from the other palettes. */
export interface SpreadRule {
  readonly rule: "spread";
  /** Default: the full hue circle, chroma 0.05 to 0.25, lightness 0.45 to 0.85. A hue range can wrap, for example [330, 30]. */
  readonly range?: readonly [number, number];
  /** Makes this many palettes, named "name-1" to "name-n". */
  readonly count?: number;
}

export type Rule = FixRule | RelateRule | SpreadRule;

export const fix = (value: number): FixRule => ({ rule: "fix", value });
export const relate = (palette: string, options: { offset?: number; factor?: number } = {}): RelateRule => ({
  rule: "relate",
  palette,
  ...options,
});
export const spread = (options: { range?: readonly [number, number]; count?: number } = {}): SpreadRule => ({
  rule: "spread",
  ...options,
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
  /** Default: the shape of the config. */
  readonly shape?: Shape;
}

export interface Config {
  readonly palettes: Readonly<Record<string, PaletteConfig>>;
  /** The page background for each mode. Default: the backgrounds of the base. */
  readonly contexts?: Partial<Record<Mode, string>>;
  /** Default: radix-12. */
  readonly shape?: Shape;
  /** Default: the Radix categories. */
  readonly categories?: Categories;
  readonly spread?: {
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
  readonly scales: Record<Mode, Record<Gamut, Step[]>>;
}

export interface DistanceWarning {
  readonly type: "distance";
  readonly palettes: readonly [string, string];
  /** CIEDE2000 between the solid steps, the smallest over the measured color visions. */
  readonly distance: number;
  readonly minimum: number;
  readonly message: string;
}

export interface PaletteResult {
  readonly palettes: Palette[];
  readonly warnings: DistanceWarning[];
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
const ROUNDS = 4;

interface Member {
  readonly name: string;
  readonly source: string;
  readonly config: PaletteConfig;
  readonly index: number;
}

interface Variable {
  readonly member: string;
  readonly property: Property;
  readonly from: number;
  /** Larger than `from`. A hue range that wraps ends above 360. */
  readonly to: number;
  readonly circle: boolean;
}

function expand(palettes: Config["palettes"]): Member[] {
  return Object.entries(palettes).flatMap(([name, config]) => {
    if (config.color !== undefined && properties.some((p) => config[p] !== undefined)) {
      throw new Error(`Palette "${name}" has a color and rules. Use one of them`);
    }
    if (config.color === undefined && config.hue === undefined) {
      throw new Error(`Palette "${name}" needs a hue rule or a color`);
    }
    const counts = new Set(properties.flatMap((p) => (config[p]?.rule === "spread" ? [config[p].count ?? 1] : [])));
    if (counts.size > 1) throw new Error(`The spread rules of palette "${name}" have different counts`);
    const [count = 1] = counts;
    if (!Number.isInteger(count) || count < 1) throw new Error(`The count of palette "${name}" must be a whole number of 1 or more`);
    const isCount = properties.some((p) => config[p]?.rule === "spread" && config[p].count !== undefined);
    return Array.from({ length: count }, (_, index) => ({
      name: isCount ? `${name}-${index + 1}` : name,
      source: name,
      config,
      index,
    }));
  });
}

function variablesOf(members: readonly Member[]): Variable[] {
  return members.flatMap((member) =>
    properties.flatMap((property) => {
      const rule = member.config[property];
      if (rule?.rule !== "spread") return [];
      const [from, to] = rule.range ?? defaultRanges[property];
      const circle = property === "hue" && rule.range === undefined;
      return [{ member: member.name, property, from, to: property === "hue" && to < from ? to + 360 : to, circle }];
    }),
  );
}

/** Starting values: palettes of a count are spaced evenly in their range; others start in the middle. */
function initialValues(variables: readonly Variable[], members: readonly Member[]): number[] {
  return variables.map((v) => {
    const member = members.find((m) => m.name === v.member)!;
    const count = members.filter((m) => m.source === member.source).length;
    const span = v.to - v.from;
    if (count === 1) return v.circle ? v.from : v.from + span / 2;
    return v.circle ? v.from + (member.index * span) / count : v.from + (member.index * span) / (count - 1);
  });
}

/** Natural chroma and lightness of the solid step at a hue: the inverse-distance mean of the reference solids. */
function naturalSolids(base: ReferenceBase) {
  const solids = base.scales.map((scale) => {
    const [l, c, h] = new Color(scale.light[base.solid.step]!).to("oklch").coords;
    return { kind: scale.kind, l: l ?? 0, c: c ?? 0, h: Number.isFinite(h) ? h! : 0 };
  });
  return (hue: number, kind: ScaleKind, property: "l" | "c") => {
    const scales = solids.filter((s) => s.kind === kind);
    const weights = scales.map((s) => Math.abs(hueDifference(s.h, hue)) ** -3);
    const exact = weights.findIndex((w) => !Number.isFinite(w));
    if (exact >= 0) return scales[exact]![property];
    const total = weights.reduce((a, b) => a + b, 0);
    return scales.reduce((sum, s, i) => sum + s[property] * weights[i]!, 0) / total;
  };
}

/** Computes the solid of each palette from the rules and the current spread values. */
function solver(members: readonly Member[], variables: readonly Variable[], base: ReferenceBase) {
  const bySource = new Map<string, Member[]>();
  for (const m of members) bySource.set(m.source, [...(bySource.get(m.source) ?? []), m]);
  const natural = naturalSolids(base);

  return (values: readonly number[]): Map<string, Solid> => {
    const cache = new Map<string, number>();
    const visiting = new Set<string>();

    const value = (member: Member, property: Property): number => {
      const key = `${member.name} ${property}`;
      const cached = cache.get(key);
      if (cached !== undefined) return cached;
      if (visiting.has(key)) throw new Error(`The relate rules of "${member.source}" form a cycle`);
      visiting.add(key);
      const result = compute(member, property);
      visiting.delete(key);
      cache.set(key, result);
      return result;
    };

    const compute = (member: Member, property: Property): number => {
      const { config } = member;
      if (config.color !== undefined) {
        const [l, c, h] = new Color(config.color).to("oklch").coords;
        return property === "lightness" ? (l ?? 0) : property === "chroma" ? (c ?? 0) : Number.isFinite(h) ? h! : 0;
      }
      const rule = config[property];
      if (rule === undefined) {
        const hue = value(member, "hue");
        if (property === "chroma") return natural(hue, "color", "c");
        return natural(hue, value(member, "chroma") < GRAY_CHROMA ? "gray" : "color", "l");
      }
      if (rule.rule === "fix") return rule.value;
      if (rule.rule === "spread") {
        const i = variables.findIndex((v) => v.member === member.name && v.property === property);
        return values[i]!;
      }
      const targets = bySource.get(rule.palette);
      if (!targets) throw new Error(`Palette "${member.source}" relates to an unknown palette "${rule.palette}"`);
      if (targets.length > 1) throw new Error(`Palette "${member.source}" relates to "${rule.palette}", which has a count`);
      return value(targets[0]!, property) * (rule.factor ?? 1) + (rule.offset ?? 0);
    };

    return new Map(
      members.map((m) => {
        const h = value(m, "hue");
        return [m.name, { l: value(m, "lightness"), c: Math.max(0, value(m, "chroma")), h: ((h % 360) + 360) % 360 }];
      }),
    );
  };
}

/** The colors to compare for one solid: as shown in sRGB, and optionally as seen with each deficiency. */
function views(solid: Solid, withDeficiencies: boolean): Color[] {
  const shown = new Color("oklch", [solid.l, solid.c, solid.h]).to("srgb").toGamut({ method: "css" });
  const all = withDeficiencies ? [shown, ...deficiencies.map((d) => simulate(shown, d))] : [shown];
  return all.map((color) => color.to("lab"));
}

const distance = (a: readonly Color[], b: readonly Color[]) => Math.min(...a.map((x, i) => x.deltaE2000(b[i]!)));

/** Places the spread values: coordinate search that raises the smallest distance, then the mean distance. Repeatable. */
function place(
  variables: readonly Variable[],
  members: readonly Member[],
  solve: (values: readonly number[]) => Map<string, Solid>,
  withDeficiencies: boolean,
): number[] {
  const values = initialValues(variables, members);
  if (variables.length === 0) return values;
  const spreading = new Set(variables.map((v) => v.member));
  const viewCache = new Map<string, Color[]>();
  const viewOf = (s: Solid) => {
    const key = `${s.l} ${s.c} ${s.h}`;
    let v = viewCache.get(key);
    if (!v) viewCache.set(key, (v = views(s, withDeficiencies)));
    return v;
  };
  const score = (candidate: readonly number[]): [number, number] => {
    const solids = [...solve(candidate)].map(([name, s]) => ({ name, v: viewOf(s) }));
    let min = Infinity;
    let sum = 0;
    let n = 0;
    for (let i = 0; i < solids.length; i++) {
      for (let j = i + 1; j < solids.length; j++) {
        if (!spreading.has(solids[i]!.name) && !spreading.has(solids[j]!.name)) continue;
        const d = distance(solids[i]!.v, solids[j]!.v);
        min = Math.min(min, d);
        sum += d;
        n++;
      }
    }
    return [min, n ? sum / n : 0];
  };
  const better = (a: [number, number], b: [number, number]) => a[0] > b[0] + 1e-9 || (Math.abs(a[0] - b[0]) <= 1e-9 && a[1] > b[1] + 1e-9);

  let best = score(values);
  for (let round = 0; round < ROUNDS; round++) {
    // Each round searches a finer grid around the current values.
    const width = 1 / GRID ** round;
    let changed = false;
    variables.forEach((v, i) => {
      const span = (v.to - v.from) * width;
      for (let k = 0; k <= GRID; k++) {
        const raw = round === 0 ? v.from + ((v.to - v.from) * k) / GRID : values[i]! + span * (k / GRID - 0.5);
        const candidate = v.circle ? raw : Math.min(v.to, Math.max(v.from, raw));
        const trial = values.slice();
        trial[i] = candidate;
        const s = score(trial);
        if (better(s, best)) {
          best = s;
          values[i] = candidate;
          changed = true;
        }
      }
    });
    if (!changed && round > 0) break;
  }
  return values;
}

// The default base is fitted once.
let defaultFit: FittedBase | undefined;

/** Resolves the rules of each palette into a solid color, then makes its steps in each mode and gamut. */
export function definePalette(config: Config, options: { base?: ReferenceBase } = {}): PaletteResult {
  const base = options.base ?? radixBase;
  const fit = options.base ? fitBase(base) : (defaultFit ??= fitBase(base));
  const members = expand(config.palettes);
  const variables = variablesOf(members);
  const solve = solver(members, variables, base);
  const withDeficiencies = config.spread?.deficiencies ?? false;
  const solids = solve(place(variables, members, solve, withDeficiencies));

  const minimum = config.spread?.minimum ?? 10;
  const warnings: DistanceWarning[] = [];
  const names = [...solids.keys()];
  const seen = new Map(names.map((name) => [name, views(solids.get(name)!, withDeficiencies)]));
  names.forEach((a, i) =>
    names.slice(i + 1).forEach((b) => {
      const d = distance(seen.get(a)!, seen.get(b)!);
      if (d < minimum) {
        warnings.push({
          type: "distance",
          palettes: [a, b],
          distance: d,
          minimum,
          message: `"${a}" and "${b}" are hard to tell apart: distance ${d.toFixed(1)}, minimum ${minimum}.`,
        });
      }
    }),
  );

  const modes = (["light", "dark"] as const).filter((mode) => fit.modes[mode]);
  const palettes = members.map((member): Palette => {
    const solid = solids.get(member.name)!;
    const kind: ScaleKind = solid.c < GRAY_CHROMA ? "gray" : "color";
    const css = new Color("oklch", [solid.l, solid.c, solid.h]).toString({ precision: 17 });
    const scales = Object.fromEntries(
      modes.map((mode) => {
        const background = config.contexts?.[mode] ?? base.background[mode]!;
        const make = (gamut: Gamut) =>
          createScale(fit, {
            solid: css,
            kind,
            shape: member.config.shape ?? config.shape ?? radix12,
            categories: config.categories ?? radixCategories,
            context: { mode, background, gamut },
          });
        return [mode, { srgb: make("srgb"), p3: make("p3") }];
      }),
    ) as Record<Mode, Record<Gamut, Step[]>>;
    return { name: member.name, source: member.source, kind, solid, scales };
  });
  return { palettes, warnings };
}
