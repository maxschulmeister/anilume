import type { Mode, ReferenceBase, ScaleKind } from "@color/engine";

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
