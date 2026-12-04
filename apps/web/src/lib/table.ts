import {
  contrast,
  isFixedTarget,
  isTextTarget,
  textColors,
  type Config,
  type Diagnostic,
  type Fix,
  type Gamut,
  type Limit,
  type Mode,
  type Palette,
  type PaletteResult,
  type Patch,
  type Step,
  type TextTarget,
} from "@color/engine";
import Color from "colorjs.io";
import { categoriesOf, shapeOf } from "./edits.ts";
import { roundSolid } from "./oklch.ts";
import { hasLightText, pickStep } from "./roles.ts";

// The main screen is a table: a column for each category, a line for each color.
// These functions make the table from the config and the result of the engine.

export interface Column {
  readonly name: string;
  readonly range: readonly [number, number];
  readonly main: number;
  /** The width of the column, in cells of the ladder: the length of its range. */
  readonly cells: number;
  /** The shared number of steps. */
  readonly count: number;
  readonly limits: readonly Limit[];
}

/** The categories as columns, from light to dark: in the order of the start of their range. */
export function columnsOf(config: Config): Column[] {
  const shape = shapeOf(config);
  return Object.entries(categoriesOf(config))
    .map(([name, category]) => ({
      name,
      range: category.range,
      main: category.main,
      cells: Math.max(category.range[1] - category.range[0] + 1, 0.5),
      count: shape[name] ?? 0,
      limits: category.limits ?? [],
    }))
    .sort((a, b) => a.range[0] - b.range[0] || a.range[1] - b.range[1]);
}

export interface Cell {
  /** The step number in the shape of the palette, 1-based. */
  readonly number: number;
  /** The color in the gamut of the screen. */
  readonly color: string;
  readonly hex: string;
  /** The contrast with the target of the category: the page, or the text color on the step. */
  readonly label?: string;
  /** What the label measures the step on. */
  readonly on?: "page" | TextTarget;
  /** Light text on a dark step, dark text on a light step. On a text color: the side of that color. */
  readonly ink: "light" | "dark";
  /** On a text color: the label is drawn in that color. */
  readonly labelColor?: string;
}

export interface Line {
  /** The name of the palette in the result: the color name, or the name and a number for a count. */
  readonly name: string;
  /** The color in the config. */
  readonly source: string;
  /** The first line of its color: it shows the name. */
  readonly isFirst: boolean;
  /** The color that the user gave. */
  readonly isExact: boolean;
  /** The solid color in sRGB. Undefined before the first result. */
  readonly hex: string | undefined;
  /** For each column: its slots. A slot has a step, or is empty. */
  readonly slots: readonly (readonly (Cell | null)[])[];
}

const positionsOf = (column: Column, count: number) =>
  count === 1 ? [column.main] : Array.from({ length: count }, (_, i) => column.range[0] + ((column.range[1] - column.range[0]) * i) / (count - 1));

/** The first target of a column on the page or on a text color: the target that its labels show. */
const labelTarget = (column: Column) => column.limits.find((l) => isFixedTarget(l.against));

/** The text colors, parsed once. */
const texts = Object.fromEntries(Object.entries(textColors).map(([name, color]) => [name, new Color(color)])) as Record<TextTarget, Color>;

/**
 * The contrast of a step for a limit on the page or a text color, in the model of the limit: on a text color, the contrast
 * of text in that color on the step, as the engine measures it; on the page, the contrast of the step.
 */
const valueOf = (step: Step, limit: Limit) =>
  isTextTarget(limit.against)
    ? contrast(texts[limit.against], new Color(step.color), limit.model ?? "wcag")
    : limit.model === "apca"
      ? Math.abs(step.contrast.apca)
      : step.contrast.wcag;

/** A WCAG ratio rounded down to tenths, as a problem shows it: 4.47 is "4.4". */
const tenths = (value: number) => (Math.floor(value * 10) / 10).toFixed(1);

/** The label of the contrast with the target of the column (the page or a text color), in the model of that target, rounded down. */
export function labelOf(column: Column, step: Step): string | undefined {
  const limit = labelTarget(column);
  if (!limit) return undefined;
  const value = valueOf(step, limit);
  return limit.model === "apca" ? `Lc ${Math.floor(value)}` : tenths(value);
}

/**
 * The slots of one column. A palette with fewer steps than the shared number keeps the width of a normal step:
 * each step goes to the slot of the shared step that is nearest to it. A palette with more steps divides the column.
 */
function slotsOf(column: Column, steps: readonly (Step & { number: number; hex: string })[]): (Cell | null)[] {
  const own = steps.filter((s) => s.category === column.name);
  const target = labelTarget(column)?.against;
  const text = target !== undefined && isTextTarget(target) ? target : undefined;
  const cell = (s: (typeof own)[number]): Cell => {
    const label = labelOf(column, s);
    return {
      number: s.number,
      color: s.color,
      hex: s.hex,
      ...(label !== undefined ? { label, on: text ?? "page" } : {}),
      ...(text ? { ink: text === "light text" ? "light" : "dark", labelColor: textColors[text] } : { ink: hasLightText(s.hex, "#000000") ? "light" : "dark" }),
    };
  };
  if (own.length >= column.count) return own.map(cell);
  const shared = positionsOf(column, column.count);
  const slots: (Cell | null)[] = shared.map(() => null);
  for (const step of own) {
    const free = shared.map((p, i) => [Math.abs(p - step.position), i] as const).filter(([, i]) => slots[i] === null);
    const [, at] = free.reduce((best, item) => (item[0] < best[0] ? item : best));
    slots[at] = cell(step);
  }
  return slots;
}

/** Each palette in its shortest form: the step numbers of each category, and the steps in light and dark mode as sRGB hex. */
export const paletteSummaries = (result: PaletteResult) =>
  result.palettes.map((palette) => {
    const light = palette.scales.light?.srgb ?? [];
    // A Map, because a category can have the name of an Object property, for example "constructor".
    const categories = new Map<string, number[]>();
    light.forEach((step, i) => categories.set(step.category, [...(categories.get(step.category) ?? []), i + 1]));
    return {
      name: palette.name,
      categories: Object.fromEntries(categories),
      light: light.map((step) => step.color),
      dark: (palette.scales.dark?.srgb ?? []).map((step) => step.color),
    };
  });

/**
 * Each palette in a short form for the API: the summary, and the contrast of each step whose category has a target
 * on the page or on a text color, with the label of the table.
 */
export function palettesOf(config: Config, result: PaletteResult) {
  const columns = new Map(columnsOf(config).map((column) => [column.name, column]));
  const contrastOf = (steps: readonly Step[]) =>
    Object.fromEntries(
      steps.flatMap((step, i) => {
        const column = columns.get(step.category);
        const label = column && labelOf(column, step);
        return label === undefined ? [] : [[String(i + 1), label]];
      }),
    );
  const summaries = paletteSummaries(result);
  return result.palettes.map((palette, i) => {
    const { name, ...summary } = summaries[i]!;
    return {
      name,
      source: palette.source,
      // OKLCH of the main step (light mode): to change one value of a color, use these as fix rules.
      solid: roundSolid(palette.solid),
      ...summary,
      contrast: { light: contrastOf(palette.scales.light?.srgb ?? []), dark: contrastOf(palette.scales.dark?.srgb ?? []) },
    };
  });
}

/** The solid step of a palette in sRGB, in one mode. Undefined when the palette has no steps. */
export const hexOf = (palette: Palette, mode: Mode) => {
  const steps = palette.scales[mode]?.srgb ?? [];
  return steps.length > 0 ? pickStep(steps, "solid", "first").color : undefined;
};

/**
 * The lines of the table, in the order of the config. A color whose result is not there yet
 * (before the first result, or a new color) has one line with empty slots.
 */
export function linesOf(config: Config, result: PaletteResult | null, mode: Mode, gamut: Gamut): Line[] {
  const columns = columnsOf(config);
  return Object.entries(config.palettes).flatMap(([source, palette]): Line[] => {
    const members = result?.palettes.filter((p) => p.source === source) ?? [];
    const isExact = palette.color !== undefined;
    if (members.length === 0) {
      const shape = palette.shape ?? shapeOf(config);
      const slots = columns.map((c) => Array.from({ length: Math.max(c.count, shape[c.name] ?? 0) }, () => null));
      return [{ name: source, source, isFirst: true, isExact, hex: palette.color, slots }];
    }
    return members.map((member, index) => {
      const shown = member.scales[mode]?.[gamut] ?? [];
      const srgb = member.scales[mode]?.srgb ?? [];
      const steps = shown.map((step, i) => ({ ...step, number: i + 1, hex: srgb[i]?.color ?? step.color }));
      return {
        name: member.name,
        source,
        isFirst: index === 0,
        isExact,
        hex: isExact ? palette.color : hexOf(member, mode),
        slots: columns.map((column) => slotsOf(column, steps)),
      };
    });
  });
}

// Problems

export interface Problem {
  readonly key: string;
  readonly message: string;
  /** The step to mark in the shown mode. */
  readonly step?: number;
  readonly fixes: readonly { readonly label: string; readonly fix: Fix }[];
}

const modeName: Record<Mode, string> = { light: "Light mode", dark: "Dark mode" };
const isLower = (patch: Patch) => patch.path[0] === "categories" && patch.path.at(-1) === "min";
const ratio = (value: number) => `${tenths(value)}:1`;

/** A contrast value in the model of its limit: "3.2:1" or "Lc 59". */
const contrastLabel = (limit: Limit | undefined, value: number) => (limit?.model === "apca" ? `Lc ${Math.floor(value)}` : ratio(value));

/** The label of a fix, in the words of the owner. A lower target shows the value that the fix sets. */
function fixLabel(fix: Fix, config: Config): string {
  const categories = categoriesOf(config);
  const lowers = fix.patches.filter(isLower);
  const accept = lowers.map((p) => contrastLabel(categories[p.path[1]!]?.limits?.[Number(p.path[3])], p.value as number)).join(" and ");
  const paths = fix.patches.filter((p) => !isLower(p)).map((p) => p.path);
  if (paths.length === 0) return lowers.length > 0 ? `Accept ${accept}` : fix.label;
  const action = paths.some((p) => p[0] === "palettes" && p[2] === "overrides")
    ? "Adjust step"
    : paths.every((p) => p[0] === "distance")
      ? "Accept the difference"
      : paths.every((p) => p[0] === "palettes")
        ? "Adjust color"
        : undefined;
  if (action === undefined) return fix.label;
  return lowers.length > 0 ? `${action} and accept ${accept}` : action;
}

/** The contrast of a step with the page or a text color in a model: the smallest over the gamuts of the finding. */
function reached(palette: Palette | undefined, diagnostic: Diagnostic, limit: Limit): number | undefined {
  if (!palette || !diagnostic.mode || diagnostic.step === undefined || !isFixedTarget(limit.against)) return undefined;
  const steps = (diagnostic.gamuts ?? ["srgb"]).map((gamut) => palette.scales[diagnostic.mode!]?.[gamut]?.[diagnostic.step! - 1]);
  if (steps.some((s) => s === undefined)) return undefined;
  return Math.min(...steps.map((s) => valueOf(s!, limit)));
}

/**
 * The problems of each line, by line name. Notes that need nothing from the user (a step that the engine moved
 * to reach its target) are not problems. A problem in both modes shows once; a problem of the other mode says its mode.
 * A contrast problem also gets the Accept fix, which lowers the target to the contrast that the step has.
 */
export function problemsOf(config: Config, result: PaletteResult, mode: Mode): Record<string, Problem[]> {
  const order = result.palettes.map((p) => p.name);
  const byName = new Map(result.palettes.map((p) => [p.name, p]));
  const categories = categoriesOf(config);
  const out: Record<string, Problem[]> = {};
  const seen = new Map<string, Diagnostic>();
  for (const d of result.diagnostics) {
    if (d.code === "adjusted") continue;
    const key = `${d.code} ${d.palettes.join(" ")} ${d.step ?? ""}`;
    const before = seen.get(key);
    // The finding of the shown mode goes first.
    if (!before || (before.mode !== mode && d.mode === mode)) seen.set(key, d);
  }
  for (const [key, d] of seen) {
    const both = result.diagnostics.some((o) => o !== d && o.code === d.code && o.step === d.step && o.palettes.join() === d.palettes.join() && o.mode !== d.mode);
    const isOther = d.mode !== undefined && d.mode !== mode && !both;
    const where = isOther ? `${modeName[d.mode!]}, step` : "Step";
    let problem: { -readonly [K in keyof Problem]: Problem[K] } & { line: string };
    if (d.code === "distance") {
      const [first, second] = [...d.palettes].sort((a, b) => order.indexOf(a) - order.indexOf(b));
      const palette = byName.get(second!);
      const solid = palette?.scales[mode]?.srgb.reduce<[number, number]>(
        (best, step, i) => {
          const far = Math.hypot(step.oklch[0] - palette.solid.l, step.oklch[1] - palette.solid.c);
          return far < best[0] ? [far, i] : best;
        },
        [Infinity, -1],
      )[1];
      problem = {
        line: second!,
        key,
        message: `Looks like ${first}.`,
        ...(solid !== undefined && solid >= 0 ? { step: solid + 1 } : {}),
        fixes: [{ label: fixLabel(d.fix, config), fix: d.fix }],
      };
      if (!d.fix.patches.every((p) => p.path[0] === "distance") && d.distance !== undefined) {
        const accept: Fix = { label: "Accept the difference", patches: [{ path: ["distance", "minimum"], value: Math.floor(d.distance) }] };
        problem.fixes = [...problem.fixes, { label: fixLabel(accept, config), fix: accept }];
      }
    } else {
      const line = d.palettes[0]!;
      const palette = byName.get(line);
      const limits = d.limits ?? [];
      // The Accept fix lowers the target to the smallest contrast in both modes, because a target is the same in both.
      const group = result.diagnostics.filter((o) => o.code === d.code && o.step === d.step && o.palettes.join() === d.palettes.join());
      const shownValues = limits.map((limit) => reached(palette, d, limit));
      const values = limits.map((limit) => {
        const each = group.map((o) => reached(palette, o, limit));
        return each.some((v) => v === undefined) ? undefined : Math.min(...(each as number[]));
      });
      const category = palette?.scales[d.mode ?? mode]?.srgb[(d.step ?? 1) - 1]?.category;
      const known = values.every((v) => v !== undefined) && shownValues.every((v) => v !== undefined) && limits.length > 0 && category !== undefined;
      // One value for each limit, in the model of that limit.
      const need = limits.map((l) => `${l.model === "apca" ? `Lc ${l.min}` : `${l.min}:1`}${isTextTarget(l.against) ? ` on ${l.against}` : ""}`).join(" and ");
      const has = known ? `${limits.map((l, k) => contrastLabel(l, shownValues[k]!)).join(" and ")}, ` : "";
      const message =
        d.code === "order"
          ? `${where} ${d.step}: it cannot stay in order and reach ${need}`
          : `${where} ${d.step}: ${has}needs ${need}${limits.some((l) => !isFixedTarget(l.against)) ? " on its other steps" : ""}`;
      const fixes: { label: string; fix: Fix }[] = [{ label: fixLabel(d.fix, config), fix: d.fix }];
      if (known && !d.fix.patches.every(isLower)) {
        const own = categories[category!]?.limits ?? [];
        const patches = limits.flatMap((limit, k) => {
          const index = own.findIndex((l) => l.against === limit.against && (l.model ?? "wcag") === (limit.model ?? "wcag") && l.min === limit.min);
          return index < 0 ? [] : [{ path: ["categories", category!, "limits", String(index), "min"], value: Math.floor(values[k]! * 100) / 100 }];
        });
        if (patches.length === limits.length) {
          const label = fixLabel({ label: "", patches }, config);
          fixes.push({ label, fix: { label, patches } });
        }
      }
      problem = { line, key, message, ...(d.step !== undefined && !isOther ? { step: d.step } : {}), fixes };
    }
    const { line, ...rest } = problem;
    (out[line] ??= []).push(rest);
  }
  return out;
}
