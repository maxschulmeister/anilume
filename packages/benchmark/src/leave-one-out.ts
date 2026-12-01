import type { Mode, ReferenceBase, ScaleKind } from "@color/engine";
import Color from "colorjs.io";
import type { Generator } from "./generator.ts";

export interface ScaleResult {
  readonly name: string;
  readonly kind: ScaleKind;
  /** Mean CIEDE2000 difference over the steps, after P3 gamut mapping. */
  readonly score: number;
}

export interface BenchmarkResult {
  readonly generator: string;
  readonly mode: Mode;
  /** Mean of the scale scores. */
  readonly score: number;
  readonly scales: readonly ScaleResult[];
}

/** The threshold for "done": the largest mean CIEDE2000 of a scale rebuilt from its own solid step (PLAN.md). */
export const THRESHOLD = 1;

const mean = (values: readonly number[]) => values.reduce((a, b) => a + b, 0) / values.length;

/** Mean CIEDE2000 difference between official and generated steps. Generated colors are first mapped into P3, as a browser shows them. */
export function scaleScore(official: readonly string[], generated: readonly string[]): number {
  if (generated.length !== official.length) {
    throw new Error(`Expected ${official.length} generated steps, got ${generated.length}`);
  }
  return mean(official.map((step, i) => new Color(step).deltaE2000(new Color(generated[i]!).toGamut({ space: "p3" }))));
}

/** Generates each scale from its step 9 with the scale removed from the base, and measures the difference to the official scale. */
export function leaveOneOut(generator: Generator, base: ReferenceBase, mode: Mode): BenchmarkResult {
  const scales = base.scales.map((scale) => {
    const official = scale[mode];
    if (!official) throw new Error(`Scale ${scale.name} has no ${mode} mode`);
    const generated = generator.generate({
      solid: official[base.solid.step]!,
      kind: scale.kind,
      mode,
      base: { ...base, scales: base.scales.filter((other) => other !== scale) },
    });
    return { name: scale.name, kind: scale.kind, score: scaleScore(official, generated) };
  });
  return { generator: generator.name, mode, score: mean(scales.map((s) => s.score)), scales };
}
