export type Mode = "light" | "dark";

export type ScaleKind = "color" | "gray";

/** One reference scale. Steps are CSS color strings, ordered from step 1. */
export interface ReferenceScale {
  readonly name: string;
  readonly kind: ScaleKind;
  readonly light: readonly string[];
  readonly dark: readonly string[];
}

/** A set of reference scales that the engine fits. */
export interface ReferenceBase {
  readonly name: string;
  readonly scales: readonly ReferenceScale[];
}
