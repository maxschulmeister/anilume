import Color from "colorjs.io";
import type { Mode, ScaleKind } from "./base.ts";
import { weightedSteps, type FittedBase } from "./fit.ts";
import { fromLch, toLch, type Lch } from "./lch.ts";
import { contrast } from "./contrast.ts";
import { isFixedTarget, isTextTarget, sampleShape, textColors, type Categories, type Limit, type Shape, type TextTarget } from "./shape.ts";

export type Gamut = "srgb" | "p3";

/** Each text color as the browser shows it in each gamut. */
const textsIn = Object.fromEntries(
  (["srgb", "p3"] as const).map((gamut) => [
    gamut,
    Object.fromEntries(Object.entries(textColors).map(([name, color]) => [name, new Color(color).to(gamut).toGamut({ method: "css" })])),
  ]),
) as Record<Gamut, Record<TextTarget, Color>>;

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
      /** Limits fail. The reason tells why the step was not corrected. */
      readonly code: "contrast";
      readonly reason: "input" | "override" | "unreachable";
      readonly step: number;
      readonly category: string;
      /** The failing limits, and the contrast reached for each. */
      readonly limits: readonly Limit[];
      readonly achieved: readonly number[];
    }
  | {
      /** A correction moved the step away from the ladder to reach its limits. */
      readonly code: "adjusted";
      readonly cause: "contrast";
      readonly step: number;
      readonly category: string;
      /** The ladder color, before any correction. */
      readonly from: string;
      /** The limits that the ladder color failed, and its contrast for each. */
      readonly limits: readonly Limit[];
      readonly achieved: readonly number[];
    }
  | {
      /** The step moved because another step moved or is an override: to keep the order, or to follow the solid step. */
      readonly code: "adjusted";
      readonly cause: "order" | "solid";
      readonly step: number;
      readonly category: string;
      /** The ladder color, before any correction. */
      readonly from: string;
      /** The step whose correction or override caused the move. */
      readonly by: number;
    }
  | {
      /** The step stays away from the ladder because another step needs it there for its limits. */
      readonly code: "adjusted";
      readonly cause: "held";
      readonly step: number;
      readonly category: string;
      /** The ladder color, before any correction. */
      readonly from: string;
      /** The first step whose limits hold it. */
      readonly by: number;
      /** The limits that hold it, the category that has each, and the contrast each would have with the held steps on the ladder. */
      readonly limits: readonly Limit[];
      readonly owners: readonly string[];
      readonly achieved: readonly number[];
    }
  | {
      /** The step is nearer to the background than the step before it, because no ordered lightness meets its limits. */
      readonly code: "order";
      readonly step: number;
      readonly category: string;
      readonly after: number;
      /** The limits, and the contrast each would have at the ordered lightness. */
      readonly limits: readonly Limit[];
      readonly achieved: readonly number[];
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

/** A rendered color: its CSS strings, OKLCH value and the parsed gamut color. */
interface Rendered {
  readonly color: string;
  readonly alpha: string;
  readonly oklch: readonly [number, number, number];
  readonly parsed: Color;
}

/** The gamut color only, rounded as the output. Enough to measure contrast. */
const shown = (color: Color, gamut: Gamut) => new Color(gamut, toGamut(color, gamut));

function render(color: Color, gamut: Gamut, background: readonly number[]): Rendered {
  const rgb = toGamut(color, gamut);
  const parsed = new Color(gamut, rgb);
  const { l, c, h } = toLch(parsed, "oklch", 1);
  return { color: format(rgb, gamut), alpha: toAlpha(rgb, background, gamut), oklch: [l, c, h], parsed };
}

/** Lightness samples to find where limits pass, then binary search steps to refine the edge. */
const SAMPLES = 64;
const SEARCH = 20;

interface Working {
  readonly category: string;
  readonly position: number;
  lch: Lch;
  rendered: Rendered;
  source: Step["source"];
  /** The ladder color, before any correction. */
  readonly ladder: string;
  readonly ladderColor: Color;
  readonly ladderL: number;
  /** The step whose correction or override caused a move of this step. */
  root?: number;
}

/**
 * Makes the steps of a shape from a solid color, for one mode, background and gamut.
 * Corrections run in a fixed priority: contrast limits first, then the order of the steps;
 * each correction is the smallest lightness change, so the steps stay as near the ladder as they can.
 */
export function createScale(fit: FittedBase, options: ScaleOptions): ScaleResult {
  const { solid, kind, shape, categories, context } = options;
  const { gamut } = context;
  const background = new Color(context.background);
  if (background.alpha !== 1) throw new Error(`The background ${context.background} must be opaque`);
  // weightedSteps checks that the base has the mode, so shiftToBackground can read it.
  const ladder = shiftToBackground(
    weightedSteps(fit, { solid, kind, mode: context.mode }),
    fit,
    toLch(background, fit.space, fit.white),
    context.mode,
  );
  const under = toGamut(background, gamut);
  // Contrast is measured against the background as the browser shows it: mapped into the gamut, not rounded.
  const backdrop = background.to(gamut).toGamut({ method: "css" });
  const toColor = (lch: Lch) => fromLch(lch, fit.space, fit.white);

  const sampled = sampleShape(shape, categories);
  for (const key of Object.keys(options.overrides ?? {})) {
    const n = Number(key);
    if (!(Number.isInteger(n) && n >= 1 && n <= sampled.length)) {
      throw new Error(`Override "${key}" is not a step number from 1 to ${sampled.length}`);
    }
  }
  const steps: Working[] = sampled.map(({ category, position }, i) => {
    if (!(position >= 1 && position <= fit.steps)) {
      throw new Error(`Position ${position} of category "${category}" is outside the ladder of ${fit.steps} steps`);
    }
    const lch = interpolate(ladder, position);
    const rendered = render(toColor(lch), gamut, under);
    const override = options.overrides?.[String(i + 1)];
    if (override === undefined) {
      return { category, position, lch, rendered, source: "ladder", ladder: rendered.color, ladderColor: rendered.parsed, ladderL: lch.l };
    }
    const color = new Color(override);
    if (color.alpha !== 1) throw new Error(`The override of step ${i + 1} must be opaque`);
    // The steps after an override follow its lightness in the order pass.
    return {
      category,
      position,
      lch: toLch(color, fit.space, fit.white),
      rendered: render(color, gamut, under),
      source: "override",
      ladder: rendered.color,
      ladderColor: rendered.parsed,
      ladderL: lch.l,
      root: i,
    };
  });

  const solidPosition = fit.solid.step + 1;
  const solidIndex = steps.findIndex((s) => s.position === solidPosition);
  const solidCategory = steps[solidIndex]?.category;
  const lighter = context.mode === "dark";
  const fixed = (i: number) => steps[i]!.source === "override" || (i === solidIndex && !options.adjustSolid);
  const limitsOf = (i: number) => categories[steps[i]!.category]!.limits ?? [];
  const texts = textsIn[gamut];
  const targets = (limit: Limit) =>
    limit.against === "page"
      ? [backdrop]
      : isTextTarget(limit.against)
        ? [texts[limit.against]]
        : steps.filter((s) => s.category === limit.against).map((s) => s.rendered.parsed);
  // On a text color, the step is the background of the text; else the step is the foreground.
  const worst = (color: Color, limit: Limit, against: readonly Color[]) => {
    const model = limit.model ?? "wcag";
    const onText = isTextTarget(limit.against);
    return Math.min(...against.map((t) => (onText ? contrast(t, color, model) : contrast(color, t, model))));
  };
  const failingAt = (i: number, color: Color) =>
    limitsOf(i).flatMap((limit) => {
      const achieved = worst(color, limit, targets(limit));
      return achieved < limit.min ? [{ limit, achieved }] : [];
    });
  const move = (i: number, lch: Lch, root: number) => {
    const step = steps[i]!;
    step.lch = lch;
    step.rendered = render(toColor(lch), gamut, under);
    step.source = "adjusted";
    step.root = root;
  };
  /**
   * The lightness nearest to the current one where all limits of the step pass, among the allowed lightness values.
   * Samples find the passing regions, also inside the range; a binary search refines the edge.
   */
  const nearest = (i: number, allowed: (l: number) => boolean, extra: readonly number[] = [], from?: number) => {
    const step = steps[i]!;
    const limits = limitsOf(i);
    const against = limits.map(targets);
    const passes = (l: number) => {
      const color = shown(toColor({ ...step.lch, l }), gamut);
      return limits.every((limit, k) => worst(color, limit, against[k]!) >= limit.min);
    };
    const current = from ?? step.lch.l;
    // Test the samples from the nearest outward and stop at the first that passes.
    const candidates = [...Array.from({ length: SAMPLES + 1 }, (_, k) => k / SAMPLES), ...extra]
      .filter(allowed)
      .sort((a, b) => Math.abs(a - current) - Math.abs(b - current));
    const lastFailing: Record<string, number> = {};
    let best: number | undefined;
    for (const l of candidates) {
      if (passes(l)) {
        best = l;
        break;
      }
      lastFailing[l < current ? "below" : "above"] = l;
    }
    if (best === undefined) return undefined;
    // Refine toward the current lightness, up to the nearest tested value on that side that fails.
    // Without one, the current lightness is the failing edge.
    if (passes(current) && allowed(current)) return current;
    let near = lastFailing[best < current ? "below" : "above"] ?? current;
    let far = best;
    for (let k = 0; k < SEARCH; k++) {
      const mid = (near + far) / 2;
      if (allowed(mid) && passes(mid)) far = mid;
      else near = mid;
    }
    return far;
  };

  // Issues by step and kind; a step that moves again keeps its first ladder color and gains the new limits.
  const found = new Map<string, ScaleIssue>();
  const report = (issue: ScaleIssue) => {
    const key = `${issue.code} ${issue.code === "adjusted" ? issue.cause : ""} ${issue.step}`;
    const known = found.get(key);
    if (known?.code === "adjusted" && known.cause === "contrast" && issue.code === "adjusted" && issue.cause === "contrast") {
      const limits = [...known.limits];
      const achieved = [...known.achieved];
      issue.limits.forEach((limit, k) => {
        if (!limits.includes(limit)) {
          limits.push(limit);
          achieved.push(issue.achieved[k]!);
        }
      });
      found.set(key, { ...known, limits, achieved });
    } else if (!known) found.set(key, issue);
  };

  // 1. Contrast limits: the smallest lightness change that passes all limits of the step.
  // A step stays on the ladder side of the background. It first tries to stay on its own side of each category
  // it has a limit against, so a correction does not cross the steps it is measured against; contrast comes first,
  // so it crosses them only when nothing passes on its own side.
  const pageL = toLch(backdrop, fit.space, fit.white).l;
  const ladderSide = (x: number) => (lighter ? x >= pageL : x <= pageL);
  const sideOf = (i: number) => {
    const step = steps[i]!;
    const bounds = limitsOf(i).flatMap((limit) => {
      if (isFixedTarget(limit.against)) return [];
      const others = steps.filter((s) => s.category === limit.against);
      const before = others.filter((s) => s.position < step.position).map((s) => s.lch.l);
      const after = others.filter((s) => s.position > step.position).map((s) => s.lch.l);
      // Toward the far end of the ladder means darker in light mode and lighter in dark mode.
      const farther = (a: number, b: number) => (lighter ? a >= b : a <= b);
      return [
        ...before.map((l) => (x: number) => farther(x, l)),
        ...after.map((l) => (x: number) => farther(l, x)),
      ];
    });
    return (x: number) => ladderSide(x) && bounds.every((inside) => inside(x));
  };
  const correct = (i: number): boolean => {
    const step = steps[i]!;
    if (fixed(i)) return false;
    const failing = failingAt(i, step.rendered.parsed);
    if (failing.length === 0) return false;
    const l = nearest(i, sideOf(i)) ?? nearest(i, ladderSide);
    if (l === undefined) return false;
    move(i, { ...step.lch, l }, i);
    report({
      code: "adjusted",
      cause: "contrast",
      step: i + 1,
      category: step.category,
      from: step.ladder,
      limits: failing.map((f) => f.limit),
      achieved: failing.map((f) => f.achieved),
    });
    return true;
  };

  // The solid step first; the other solid steps keep their lightness gap to it, then meet their own limits.
  if (solidIndex >= 0) {
    const before = steps[solidIndex]!.lch.l;
    correct(solidIndex);
    const shift = steps[solidIndex]!.lch.l - before;
    if (shift !== 0) {
      steps.forEach((step, i) => {
        if (step.category !== solidCategory || i === solidIndex || step.source === "override") return;
        move(i, { ...step.lch, l: step.lch.l + shift }, solidIndex);
        report({ code: "adjusted", cause: "solid", step: i + 1, category: step.category, from: step.ladder, by: solidIndex + 1 });
      });
    }
  }

  // 2. Order: outside the solid category, a step must not be nearer to the background than the step before it.
  // A contrast limit comes first: the step moves only to a lightness where its limits still pass.
  const ordered = (before: number) => (l: number) => (lighter ? l >= before : l <= before);
  const order = (): boolean => {
    let changed = false;
    let previous: number | undefined;
    steps.forEach((step, i) => {
      if (step.category === solidCategory) return;
      if (previous !== undefined && step.source !== "override") {
        const before = steps[previous]!.lch.l;
        const allowed = ordered(before);
        if (!allowed(step.lch.l)) {
          const l = nearest(i, allowed, [before]);
          if (l !== undefined) {
            // The cause is the step before, if it moved or is an override; else this step's own correction.
            const root = steps[previous]!.root ?? step.root ?? previous;
            move(i, { ...step.lch, l }, root);
            report({ code: "adjusted", cause: "order", step: i + 1, category: step.category, from: step.ladder, by: root + 1 });
            changed = true;
          }
        }
      }
      previous = i;
    });
    return changed;
  };

  // Limits against the background or a text color, then limits against other categories, then the order; again until nothing moves,
  // because an order move can change the contrast of limits against the moved step.
  for (let round = 0; round < 4; round++) {
    let changed = false;
    for (const page of [true, false]) {
      steps.forEach((_, i) => {
        if (i !== solidIndex && limitsOf(i).some((limit) => isFixedTarget(limit.against) === page)) changed = correct(i) || changed;
      });
    }
    if (!order() && !changed) break;
  }
  // A last order pass, in case the rounds ran out; limits that it cannot keep show in the final checks.
  order();

  // 3. Nearness to the ladder: each moved step goes back toward its ladder lightness, as far as its limits,
  // the order of the steps and every limit that passes now allow. The solid steps stay together.
  const failures = () =>
    new Set(steps.flatMap((step, i) => failingAt(i, step.rendered.parsed).map((f) => `${i} ${limitsOf(i).indexOf(f.limit)}`)));
  const neighbors = (i: number) => {
    const others = steps.map((s, k) => ({ s, k })).filter(({ s }) => s.category !== solidCategory);
    const at = others.findIndex(({ k }) => k === i);
    return at < 0 ? [] : [others[at - 1]?.s.lch.l, others[at + 1]?.s.lch.l];
  };
  steps.forEach((step, i) => {
    if (step.source !== "adjusted" || step.lch.l === step.ladderL || step.category === solidCategory) return;
    const [before, after] = neighbors(i);
    const allowed = (x: number) =>
      ladderSide(x) && (before === undefined || ordered(before)(x)) && (after === undefined || ordered(x)(after));
    const l = nearest(i, allowed, [step.ladderL], step.ladderL);
    if (l === undefined || l === step.lch.l) return;
    const failed = failures();
    const saved = { lch: step.lch, rendered: step.rendered, source: step.source };
    step.lch = { ...step.lch, l };
    step.rendered = render(toColor(step.lch), gamut, under);
    if ([...failures()].some((f) => !failed.has(f))) Object.assign(step, saved);
    else if (l === step.ladderL) step.source = "ladder";
  });
  // Steps back on the ladder have no issue. A lowered limit needs the smaller contrast of the ladder color:
  // against the steps at the time of the correction, or against the final steps.
  const kept = [...found.values()].flatMap((issue): ScaleIssue[] => {
    if (issue.code === "adjusted" && steps[issue.step - 1]!.source === "ladder") return [];
    if (issue.code !== "adjusted" || issue.cause !== "contrast") return [issue];
    const ladderColor = steps[issue.step - 1]!.ladderColor;
    return [{ ...issue, achieved: issue.limits.map((limit, k) => Math.min(issue.achieved[k]!, worst(ladderColor, limit, targets(limit)))) }];
  });
  // A step that moved with another step, whose cause went back to the ladder, is held by the limits of other steps.
  // All such steps are measured together on their ladder colors, so their fixes share one value.
  const causes = new Set(kept.flatMap((issue) => (issue.code === "adjusted" && issue.cause === "contrast" ? [issue.step - 1] : [])));
  const loose = kept.filter(
    (issue) =>
      issue.code === "adjusted" &&
      (issue.cause === "order" || issue.cause === "solid") &&
      !causes.has(issue.by - 1) &&
      steps[issue.by - 1]!.source !== "override",
  );
  let holder: { by: number; limits: Limit[]; owners: string[]; achieved: number[] } | undefined;
  if (loose.length > 0) {
    const before = failures();
    const saved = loose.map((issue) => {
      const step = steps[issue.step - 1]!;
      const kept = { lch: step.lch, rendered: step.rendered };
      step.lch = { ...step.lch, l: step.ladderL };
      step.rendered = render(toColor(step.lch), gamut, under);
      return () => Object.assign(step, kept);
    });
    const blocking = [...failures()].filter((f) => !before.has(f)).map((f) => f.split(" ").map(Number) as [number, number]);
    if (blocking.length > 0) {
      // Every blocking limit, with the smallest contrast over the steps that have it.
      const smallest = new Map<Limit, { owner: string; achieved: number }>();
      for (const [k, n] of blocking) {
        const limit = limitsOf(k)[n]!;
        const achieved = worst(steps[k]!.rendered.parsed, limit, targets(limit));
        const known = smallest.get(limit);
        if (!known || achieved < known.achieved) smallest.set(limit, { owner: steps[k]!.category, achieved });
      }
      holder = {
        by: blocking[0]![0] + 1,
        limits: [...smallest.keys()],
        owners: [...smallest.values()].map((v) => v.owner),
        achieved: [...smallest.values()].map((v) => v.achieved),
      };
    }
    saved.forEach((restore) => restore());
  }
  const resolved = kept.map((issue): ScaleIssue => {
    if (!holder || !loose.includes(issue) || issue.code !== "adjusted") return issue;
    return {
      code: "adjusted",
      cause: "held",
      step: issue.step,
      category: issue.category,
      from: issue.from,
      by: holder.by,
      limits: holder.limits,
      owners: holder.owners,
      achieved: holder.achieved,
    };
  });

  // A step that keeps the order behind a step that is held or corrected folds into the nearest such step before it.
  const reported = new Set(
    resolved.flatMap((issue) =>
      issue.code === "adjusted" && (issue.cause === "contrast" || issue.cause === "held") ? [issue.step - 1] : [],
    ),
  );
  steps.forEach((step, i) => step.source === "override" && reported.add(i));
  const issues = resolved.map((issue): ScaleIssue => {
    if (issue.code !== "adjusted" || (issue.cause !== "order" && issue.cause !== "solid") || reported.has(issue.by - 1)) return issue;
    const earlier = [...reported].filter((k) => k < issue.step - 1).sort((a, b) => b - a)[0];
    return earlier === undefined ? issue : { ...issue, by: earlier + 1 };
  });

  // Order conflicts that stay: the limits of the step do not pass at the ordered lightness.
  let previous: number | undefined;
  steps.forEach((step, i) => {
    if (step.category === solidCategory) return;
    const failing =
      previous !== undefined && step.source !== "override" && !ordered(steps[previous]!.lch.l)(step.lch.l)
        ? failingAt(i, shown(toColor({ ...step.lch, l: steps[previous]!.lch.l }), gamut))
        : [];
    if (failing.length > 0) {
      issues.push({
        code: "order",
        step: i + 1,
        category: step.category,
        after: previous! + 1,
        limits: failing.map((f) => f.limit),
        achieved: failing.map((f) => f.achieved),
      });
    }
    previous = i;
  });

  // Limits that still fail.
  steps.forEach((step, i) => {
    const failing = failingAt(i, step.rendered.parsed);
    if (failing.length === 0) return;
    const reason = step.source === "override" ? "override" : fixed(i) ? "input" : "unreachable";
    issues.push({
      code: "contrast",
      reason,
      step: i + 1,
      category: step.category,
      limits: failing.map((f) => f.limit),
      achieved: failing.map((f) => f.achieved),
    });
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
