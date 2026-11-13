import Color from "colorjs.io";
import type { Mode, ScaleKind } from "./base.ts";
import { weightedSteps, type FittedBase } from "./fit.ts";
import { fromLch, toLch, type Lch } from "./lch.ts";
import { contrast } from "./contrast.ts";
import { sampleShape, type Categories, type Limit, type Shape } from "./shape.ts";

export type Gamut = "srgb" | "p3";

export interface Context {
  readonly mode: Mode;
  /** The page background. Any CSS color. */
  readonly background: string;
  readonly gamut: Gamut;
}

export interface ScaleOptions {
  /** The color of the solid step. Any CSS color. */
  readonly solid: string;
  readonly kind: ScaleKind;
  readonly shape: Shape;
  readonly categories: Categories;
  readonly context: Context;
  /** Let the corrections move the solid step, the input color. Default: false, the input stays. */
  readonly adjustSolid?: boolean;
  /** Colors for single steps, by step number in the shape (1-based). They stay as given. */
  readonly overrides?: Readonly<Record<string, string>>;
}

export interface Step {
  readonly category: string;
  /** Position on the ladder, 1-based. */
  readonly position: number;
  /** The color in the gamut of the context: a hex value for sRGB, a display-p3 color for P3. */
  readonly color: string;
  /** A color with alpha that gives `color` over the background. */
  readonly alpha: string;
  /** OKLCH coordinates of `color`: lightness, chroma, hue. */
  readonly oklch: readonly [number, number, number];
  /** Contrast of `color` on the background, in both models. */
  readonly contrast: { readonly wcag: number; readonly apca: number };
  /** Where the color comes from: the ladder, a correction, or a manual override. */
  readonly source: "ladder" | "adjusted" | "override";
}

/** A finding on one step. The palette level turns it into a diagnostic with a fix. */
export type ScaleIssue =
  | {
      /** A limit fails. The reason tells why the step was not corrected. */
      readonly code: "contrast";
      readonly reason: "input" | "override" | "unreachable";
      readonly step: number;
      readonly category: string;
      readonly limit: Limit;
      readonly achieved: number;
    }
  | {
      /** A correction moved the step away from the ladder: for a limit, or to keep the order of the steps. */
      readonly code: "adjusted";
      readonly cause: "contrast" | "order";
      readonly step: number;
      readonly category: string;
      /** The ladder color before the correction. */
      readonly from: string;
      /** For a contrast correction: the limit, and the contrast of the ladder color. */
      readonly limit?: Limit;
      readonly achieved?: number;
    };

export interface ScaleResult {
  readonly steps: Step[];
  readonly issues: ScaleIssue[];
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Steps of each channel in the output: 8 bits for hex, 4 decimals for display-p3. */
const PRECISION: Record<Gamut, number> = { srgb: 255, p3: 1e4 };

/** Gamut coordinates of a color, mapped into the gamut with the CSS method and rounded to the output precision. */
function toGamut(color: Color, gamut: Gamut): [number, number, number] {
  const precision = PRECISION[gamut];
  return color
    .to(gamut)
    .toGamut({ method: "css" })
    .coords.map((v) => Math.round(Math.min(1, Math.max(0, v ?? 0)) * precision) / precision) as [number, number, number];
}

function format(rgb: readonly number[], gamut: Gamut, alpha?: number): string {
  if (gamut === "srgb") {
    const hex = (v: number) => Math.round(v * 255).toString(16).padStart(2, "0");
    return `#${rgb.map(hex).join("")}${alpha === undefined ? "" : hex(alpha)}`;
  }
  const round = (v: number) => +v.toFixed(4);
  return `color(display-p3 ${rgb.map(round).join(" ")}${alpha === undefined ? "" : ` / ${round(alpha)}`})`;
}

/**
 * The smallest alpha, and the color for it, that gives `target` over `background`.
 * Both are in the encoded RGB of the gamut, where browsers blend.
 */
function toAlpha(target: readonly number[], background: readonly number[], gamut: Gamut): string {
  const needed = Math.max(
    0,
    ...target.map((t, i) => {
      const b = background[i]!;
      return t > b ? (t - b) / (1 - b) : t < b ? (b - t) / b : 0;
    }),
  );
  // Round the alpha up to the output precision, so the color stays in the gamut.
  const precision = PRECISION[gamut];
  const alpha = Math.min(1, Math.ceil(needed * precision - 1e-9) / precision);
  if (alpha === 0) return format(target, gamut, 0);
  const rgb = target.map((t, i) => Math.min(1, Math.max(0, background[i]! + (t - background[i]!) / alpha)));
  return format(rgb, gamut, alpha);
}

/**
 * Moves the ladder steps toward a background that differs from the reference background.
 * The lightness map is piecewise linear through anchors: the reference background moves to
 * the background, and the far end of the ladder stays. The solid step stays too, when it is
 * between the background and the far end before and after the move. Light solid colors
 * (Radix sky, yellow) sit off the ladder; they lose the anchor when the background passes them.
 * The map keeps the order of the steps. The solid step and the steps that follow it do not move.
 */
function shiftToBackground(steps: Lch[], fit: FittedBase, background: Lch, mode: Mode): Lch[] {
  const reference = fit.modes[mode]!.background.l;
  const solid = steps[fit.solid.step]!.l;
  const far = steps.at(-1)!.l;
  const between = (x: number, a: number, b: number) => (x - a) * (x - b) < 0;
  const anchors: [number, number][] = [
    [reference, background.l],
    [far, far],
  ];
  if (between(solid, reference, far) && between(solid, background.l, far)) anchors.push([solid, solid]);
  anchors.sort((a, b) => a[0] - b[0]);

  const map = (l: number) => {
    // The segment that holds l; the end segments also take the values beyond them.
    let i = 0;
    while (i < anchors.length - 2 && l > anchors[i + 1]![0]) i++;
    const [x0, y0] = anchors[i]!;
    const [x1, y1] = anchors[i + 1]!;
    return y0 + ((l - x0) * (y1 - y0)) / (x1 - x0);
  };
  return steps.map((step, k) =>
    k === fit.solid.step || fit.solid.follow.includes(k) ? step : { ...step, l: map(step.l) },
  );
}

function interpolate(steps: readonly Lch[], position: number): Lch {
  const index = position - 1;
  const lo = Math.floor(index);
  const t = index - lo;
  const a = steps[lo]!;
  if (t === 0) return a;
  const b = steps[lo + 1]!;
  // Interpolate chroma and hue as a point on the chroma plane, so a step without chroma has no hue to add.
  const rad = Math.PI / 180;
  const x = lerp(a.c * Math.cos(a.h * rad), b.c * Math.cos(b.h * rad), t);
  const y = lerp(a.c * Math.sin(a.h * rad), b.c * Math.sin(b.h * rad), t);
  const c = Math.hypot(x, y);
  return { l: lerp(a.l, b.l, t), c, h: c > 0 ? Math.atan2(y, x) / rad : a.h, achromatic: a.achromatic && b.achromatic };
}

/** A rendered color: its gamut coordinates, CSS strings and OKLCH value. */
interface Rendered {
  readonly rgb: readonly number[];
  readonly color: string;
  readonly alpha: string;
  readonly oklch: readonly [number, number, number];
  readonly parsed: Color;
}

function render(color: Color, gamut: Gamut, background: readonly number[]): Rendered {
  const rgb = toGamut(color, gamut);
  const parsed = new Color(gamut, rgb as [number, number, number]);
  const { l, c, h } = toLch(parsed, "oklch", 1);
  return { rgb, color: format(rgb, gamut), alpha: toAlpha(rgb, background, gamut), oklch: [l, c, h], parsed };
}

const limitContrast = (step: Color, against: Color, limit: Limit) => contrast(step, against, limit.model ?? "wcag");

/** Binary search steps for a lightness correction; 2^-24 of the lightness range is far below one output unit. */
const SEARCH = 24;

/**
 * Makes the steps of a shape from a solid color, for one mode, background and gamut.
 * Corrections run in a fixed priority: contrast limits first, then the order of the steps;
 * each correction is the smallest lightness change, so the steps stay as near the ladder as they can.
 */
export function createScale(fit: FittedBase, options: ScaleOptions): ScaleResult {
  const { solid, kind, shape, categories, context } = options;
  const background = new Color(context.background);
  if (background.alpha !== 1) throw new Error(`The background ${context.background} must be opaque`);
  // weightedSteps checks that the base has the mode, so shiftToBackground can read it.
  const ladder = shiftToBackground(
    weightedSteps(fit, { solid, kind, mode: context.mode }),
    fit,
    toLch(background, fit.space, fit.white),
    context.mode,
  );
  const under = toGamut(background, context.gamut);
  // Contrast is measured against the background as the browser shows it: mapped into the gamut, not rounded.
  const backdrop = background.to(context.gamut).toGamut({ method: "css" });
  const renderLch = (lch: Lch) => render(fromLch(lch, fit.space, fit.white), context.gamut, under);

  const sampled = sampleShape(shape, categories);
  const steps = sampled.map(({ category, position }, i) => {
    if (!(position >= 1 && position <= fit.steps)) {
      throw new Error(`Position ${position} of category "${category}" is outside the ladder of ${fit.steps} steps`);
    }
    const lch = interpolate(ladder, position);
    const override = options.overrides?.[String(i + 1)];
    if (override !== undefined) {
      const color = new Color(override);
      if (color.alpha !== 1) throw new Error(`The override of step ${i + 1} must be opaque`);
      return { category, position, lch, ladder: lch, source: "override" as Step["source"], rendered: render(color, context.gamut, under) };
    }
    return { category, position, lch, ladder: lch, source: "ladder" as Step["source"], rendered: renderLch(lch) };
  });
  const issues: ScaleIssue[] = [];
  const solidPosition = fit.solid.step + 1;
  const fixed = (i: number) =>
    steps[i]!.source === "override" || (steps[i]!.position === solidPosition && !options.adjustSolid);
  const targets = (limit: Limit) =>
    limit.against === "background" ? [backdrop] : steps.filter((s) => s.category === limit.against).map((s) => s.rendered.parsed);
  const worst = (color: Color, limit: Limit) => Math.min(...targets(limit).map((t) => limitContrast(color, t, limit)));
  const limitsOf = (i: number) => categories[steps[i]!.category]?.limits ?? [];
  for (const [name, category] of Object.entries(categories)) {
    for (const limit of category.limits ?? []) {
      if (limit.against !== "background" && !categories[limit.against]) {
        throw new Error(`A limit of category "${name}" is against an unknown category "${limit.against}"`);
      }
    }
  }

  // 1. Contrast limits: limits against the background first, then limits against other categories.
  const lighter = context.mode === "dark";
  const correct = (i: number) => {
    const step = steps[i]!;
    const failing = limitsOf(i).filter((limit) => worst(step.rendered.parsed, limit) < limit.min);
    if (failing.length === 0 || fixed(i)) return;
    const passes = (l: number) => {
      const r = renderLch({ ...step.lch, l });
      return limitsOf(i).every((limit) => worst(r.parsed, limit) >= limit.min) ? r : undefined;
    };
    // Move away from the background: darker in light mode, lighter in dark mode.
    const end = lighter ? 1 : 0;
    if (!passes(end)) return;
    let near = step.lch.l;
    let far = end;
    for (let k = 0; k < SEARCH; k++) {
      const mid = (near + far) / 2;
      if (passes(mid)) far = mid;
      else near = mid;
    }
    const before = step.rendered;
    step.lch = { ...step.lch, l: far };
    step.rendered = passes(far)!;
    step.source = "adjusted";
    issues.push({
      code: "adjusted",
      cause: "contrast",
      step: i + 1,
      category: step.category,
      from: before.color,
      limit: failing[0]!,
      achieved: worst(before.parsed, failing[0]!),
    });
  };
  const byAgainst = (background: boolean) =>
    steps.forEach((_, i) => {
      if (limitsOf(i).some((limit) => (limit.against === "background") === background)) correct(i);
    });
  byAgainst(true);
  byAgainst(false);

  // 2. Order: outside the solid category, a step must not be nearer to the background than the step before it.
  const solidCategory = steps.find((s) => s.position === solidPosition)?.category;
  let previous: number | undefined;
  steps.forEach((step, i) => {
    if (step.category === solidCategory) return;
    if (previous !== undefined && step.source !== "override") {
      const before = steps[previous]!.lch.l;
      if (lighter ? step.lch.l < before : step.lch.l > before) {
        issues.push({ code: "adjusted", cause: "order", step: i + 1, category: step.category, from: step.rendered.color });
        step.lch = { ...step.lch, l: before };
        step.rendered = renderLch(step.lch);
        step.source = "adjusted";
      }
    }
    previous = i;
  });

  // Limits that still fail.
  steps.forEach((step, i) => {
    for (const limit of limitsOf(i)) {
      const achieved = worst(step.rendered.parsed, limit);
      if (achieved >= limit.min) continue;
      const reason = step.source === "override" ? "override" : fixed(i) ? "input" : "unreachable";
      issues.push({ code: "contrast", reason, step: i + 1, category: step.category, limit, achieved });
    }
  });

  return {
    steps: steps.map(({ category, position, source, rendered }) => ({
      category,
      position,
      color: rendered.color,
      alpha: rendered.alpha,
      oklch: rendered.oklch,
      contrast: { wcag: contrast(rendered.parsed, backdrop, "wcag"), apca: contrast(rendered.parsed, backdrop, "apca") },
      source,
    })),
    issues: issues.sort((a, b) => a.step - b.step),
  };
}
