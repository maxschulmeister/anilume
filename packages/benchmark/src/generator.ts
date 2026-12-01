import type { Mode, ReferenceBase, ScaleKind } from "@color/engine";

export interface GeneratorInput {
  /** The solid step of the held-out scale. */
  readonly solid: string;
  readonly kind: ScaleKind;
  readonly mode: Mode;
  /** The reference base without the held-out scale. Its background for the mode is the page background. */
  readonly base: ReferenceBase;
}

export interface Generator {
  readonly name: string;
  /** Returns all steps of the scale as CSS color strings. */
  generate(input: GeneratorInput): readonly string[];
}
