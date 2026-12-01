import Color from "colorjs.io";
import type { Mode, ReferenceBase, ReferenceScale, ScaleKind } from "./base.ts";
import { fromLch, hueDifference, toLch, whiteLightness, type FitSpace, type Lch } from "./lch.ts";

export type { FitSpace };

export interface FitOptions {
  /** The color space of the fit. Default: oklch, which gave the best benchmark score. */
  readonly space?: FitSpace;
}

/** One reference step, relative to the solid step of its scale. */
interface FittedStep {
  /** Lightness, divided by the lightness of white. */
  readonly l: number;
  /** Chroma, divided by the chroma of the solid step. */
  readonly ratio: number;
  /** Hue difference to the solid step, in degrees. */
  readonly drift: number;
}

export interface FittedScale {
  readonly kind: ScaleKind;
  readonly solid: Lch;
  readonly steps: readonly FittedStep[];
}

interface FittedMode {
  readonly scales: readonly FittedScale[];
  /** The background that the scales were made for. */
  readonly background: Lch;
}

export interface FittedBase {
  readonly space: FitSpace;
  /** Lightness of white in the fit space. */
  readonly white: number;
  /** The number of steps of each reference scale. */
  readonly steps: number;
  readonly solid: ReferenceBase["solid"];
  /** Absent for a mode that the base does not have. */
  readonly modes: Partial<Record<Mode, FittedMode>>;
}

export interface ScaleInput {
  /** The color of the solid step. Any CSS color. */
  readonly solid: string;
  readonly kind: ScaleKind;
  readonly mode: Mode;
}

// Weights of the reference scales: inverse distance to the input, with this power,
// in units of HUE_UNIT degrees and LIGHTNESS_UNIT of the lightness of white.
// The values gave the best leave-one-out score on the Radix base.
const HUE_UNIT = 25;
const LIGHTNESS_UNIT = 0.07;
const POWER = 3;

const DEGREES = Math.PI / 180;

function fitScale(steps: readonly string[], kind: ScaleKind, solidStep: number, space: FitSpace, white: number): FittedScale {
  const lch = steps.map((step) => toLch(step, space, white));
  const solid = lch[solidStep]!;
  return {
    kind,
    solid,
    steps: lch.map((step) => ({
      l: step.l,
      ratio: solid.achromatic ? 0 : step.c / solid.c,
      // The hue of a gray scale is noise, so gray scales keep the solid hue.
      drift: solid.achromatic || kind === "gray" ? 0 : hueDifference(step.h, solid.h),
    })),
  };
}

// Fitted scales by reference scale object, so a base that reuses its scales is not fitted again.
const cache = new WeakMap<ReferenceScale, Map<string, FittedScale>>();

/** Checks the base and returns its step count. */
function validate(base: ReferenceBase): number {
  const count = base.scales[0]?.light.length ?? 0;
  const { step, follow } = base.solid;
  if (!(step >= 0 && step < count)) throw new Error(`The solid step ${step} is outside the ${count} steps`);
  for (const index of follow) {
    if (!(index >= 0 && index < count) || index === step) {
      throw new Error(`The follow step ${index} is outside the ${count} steps or is the solid step`);
    }
  }
  const dark = base.scales.some((scale) => scale.dark);
  if (dark && !base.background.dark) throw new Error("The base has dark scales but no dark background");
  for (const scale of base.scales) {
    if (dark && !scale.dark) throw new Error(`Scale ${scale.name} has no dark mode, but other scales have one`);
    for (const mode of ["light", "dark"] as const) {
      const length = scale[mode]?.length ?? count;
      if (length !== count) throw new Error(`Scale ${scale.name} has ${length} ${mode} steps, not ${count}`);
    }
  }
  return count;
}

/** Fits each reference scale into a ladder, a chroma curve and a hue drift, relative to its solid step. */
export function fitBase(base: ReferenceBase, options: FitOptions = {}): FittedBase {
  const steps = validate(base);
  const space = options.space ?? "oklch";
  const white = whiteLightness(space);
  const fitMode = (mode: Mode): FittedMode | undefined => {
    const background = base.background[mode];
    if (!background || !base.scales.some((scale) => scale[mode])) return undefined;
    const scales = base.scales.flatMap((scale) => {
      const steps = scale[mode];
      if (!steps) return [];
      const key = `${space} ${mode} ${base.solid.step}`;
      let fitted = cache.get(scale);
      if (!fitted) cache.set(scale, (fitted = new Map()));
      let result = fitted.get(key);
      if (!result) fitted.set(key, (result = fitScale(steps, scale.kind, base.solid.step, space, white)));
      return [result];
    });
    return { scales, background: toLch(background, space, white) };
  };
  const modes: Partial<Record<Mode, FittedMode>> = {};
  for (const mode of ["light", "dark"] as const) {
    const fitted = fitMode(mode);
    if (fitted) modes[mode] = fitted;
  }
  return { space, white, steps, solid: base.solid, modes };
}

/** Inverse-distance weights from squared distances. A distance of 0 gives all weight to that point. */
export function inverseDistance(squared: readonly number[]): number[] {
  if (squared.includes(0)) return squared.map((d) => (d === 0 ? 1 : 0));
  return squared.map((d) => d ** (-POWER / 2));
}

function weights(scales: readonly FittedScale[], input: Lch): number[] {
  return inverseDistance(
    scales.map(({ solid }) => {
      const dh = hueDifference(solid.h, input.h) / HUE_UNIT;
      const dl = (solid.l - input.l) / LIGHTNESS_UNIT;
      return dh * dh + dl * dl;
    }),
  );
}

/** The weighted steps of a scale, in the fit space. */
export function weightedSteps(fit: FittedBase, input: ScaleInput): Lch[] {
  const scales = fit.modes[input.mode]?.scales.filter((scale) => scale.kind === input.kind) ?? [];
  if (scales.length === 0) throw new Error(`The base has no ${input.kind} scales in ${input.mode} mode`);

  const color = new Color(input.solid);
  if (color.alpha !== 1) throw new Error(`The solid color ${input.solid} must be opaque`);
  const solid = toLch(color, fit.space, fit.white);
  const w = weights(scales, solid);
  const total = w.reduce((a, b) => a + b, 0);
  const mean = (value: (scale: FittedScale, step: FittedStep) => number, k: number) =>
    scales.reduce((sum, scale, i) => sum + value(scale, scale.steps[k]!) * w[i]!, 0) / total;

  return scales[0]!.steps.map((_, k) => {
    if (k === fit.solid.step) return solid;
    const l = fit.solid.follow.includes(k)
      ? solid.l + mean((scale, step) => step.l - scale.solid.l, k)
      : mean((_, step) => step.l, k);
    // Circular mean, so drifts across the 180 degree wrap do not cancel.
    const x = mean((_, step) => Math.cos(step.drift * DEGREES), k);
    const y = mean((_, step) => Math.sin(step.drift * DEGREES), k);
    return {
      l,
      c: solid.c * mean((_, step) => step.ratio, k),
      h: solid.h + Math.atan2(y, x) / DEGREES,
      achromatic: solid.achromatic,
    };
  });
}

/** Generates all steps of a scale from its solid color. Returns OKLCH CSS strings. */
export function generateScale(fit: FittedBase, input: ScaleInput): string[] {
  return weightedSteps(fit, input).map((lch) =>
    fromLch(lch, fit.space, fit.white).to("oklch").toString({ precision: 17 }),
  );
}
