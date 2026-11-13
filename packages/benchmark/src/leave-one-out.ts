import type { Mode, ReferenceBase, ScaleKind } from "@color/engine";
import Color from "colorjs.io";

export interface GeneratorInput {
  /** Step 9 of the held-out scale. */
  readonly solid: string;
  readonly kind: ScaleKind;
  readonly mode: Mode;
  readonly background: string;
  /** The reference base without the held-out scale. */
  readonly base: ReferenceBase;
}

export interface Generator {
  readonly name: string;
  /** Returns the 12 steps as CSS color strings. */
  generate(input: GeneratorInput): readonly string[];
}

export interface ScaleResult {
  readonly name: string;
  readonly kind: ScaleKind;
  /** Mean CIEDE2000 difference over the 12 steps. */
  readonly score: number;
  readonly steps: readonly number[];
}

export interface BenchmarkResult {
  readonly generator: string;
  readonly mode: Mode;
  /** Mean of the scale scores. */
  readonly score: number;
  readonly scales: readonly ScaleResult[];
}

export const backgrounds: Record<Mode, string> = { light: "#ffffff", dark: "#111111" };

const mean = (values: readonly number[]) => values.reduce((a, b) => a + b, 0) / values.length;

/** Generates each scale from its step 9 with the scale removed from the base, and measures the difference to the official scale. */
export function leaveOneOut(generator: Generator, base: ReferenceBase, mode: Mode): BenchmarkResult {
  const scales = base.scales.map((scale) => {
    const official = scale[mode];
    const generated = generator.generate({
      solid: official[8]!,
      kind: scale.kind,
      mode,
      background: backgrounds[mode],
      base: { ...base, scales: base.scales.filter((other) => other !== scale) },
    });
    const steps = official.map((step, i) => new Color(step).deltaE2000(new Color(generated[i]!)));
    return { name: scale.name, kind: scale.kind, score: mean(steps), steps };
  });
  return { generator: generator.name, mode, score: mean(scales.map((s) => s.score)), scales };
}
