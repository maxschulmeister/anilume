export type { Mode, ReferenceBase, ReferenceScale, ScaleKind } from "./base.ts";
export { fitBase, generateScale, type FitOptions, type FitSpace, type FittedBase, type ScaleInput } from "./fit.ts";
export {
  radix12,
  radixCategories,
  sampleShape,
  type Categories,
  type Category,
  type Shape,
  type ShapeStep,
} from "./shape.ts";
export { createScale, type Context, type Gamut, type ScaleOptions, type Step } from "./scale.ts";
export {
  definePalette,
  fix,
  relate,
  spread,
  type Config,
  type DistanceWarning,
  type FixRule,
  type Palette,
  type PaletteConfig,
  type PaletteResult,
  type Property,
  type RelateRule,
  type Rule,
  type Solid,
  type SpreadRule,
} from "./palette.ts";
export { deficiencies, simulate, type Deficiency } from "./perception.ts";
export { categorical, neutral, semantics } from "./presets.ts";
