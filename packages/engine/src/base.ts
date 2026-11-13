export type Mode = "light" | "dark";

export type ScaleKind = "color" | "gray";

/** One reference scale. Steps are CSS color strings, ordered from the lightest step in light mode. */
export interface ReferenceScale {
  readonly name: string;
  readonly kind: ScaleKind;
  readonly light: readonly string[];
  /** Absent when the base has no dark mode. */
  readonly dark?: readonly string[];
}

/** A set of reference scales that the engine fits. All scales have the same number of steps. */
export interface ReferenceBase {
  readonly name: string;
  readonly solid: {
    /** Index of the solid step, the step that a user color sets. */
    readonly step: number;
    /** Indexes of steps whose lightness follows the solid step, for example its hover step. */
    readonly follow: readonly number[];
  };
  /** The background that the scales were made for, in each mode. */
  readonly background: { readonly light: string; readonly dark?: string };
  readonly scales: readonly ReferenceScale[];
}
