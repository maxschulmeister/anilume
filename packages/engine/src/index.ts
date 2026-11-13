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
