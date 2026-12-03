export type { Mode, ReferenceBase, ReferenceScale, ScaleKind } from "./base.ts";
export { fitBase, generateScale, type FitOptions, type FitSpace, type FittedBase, type ScaleInput } from "./fit.ts";
export {
  isFixedTarget,
  isTextTarget,
  radix12,
  radixCategories,
  sampleShape,
  textColors,
  validateCategories,
  type Categories,
  type Category,
  type Limit,
  type Shape,
  type ShapeStep,
  type TextTarget,
} from "./shape.ts";
export { createScale, type Context, type Gamut, type ScaleIssue, type ScaleOptions, type ScaleResult, type Step } from "./scale.ts";
export {
  applyFix,
  applyPatch,
  definePalette,
  fix,
  relate,
  spread,
  type Config,
  type Diagnostic,
  type Fix,
  type Patch,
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
export { contrast, type ContrastModel } from "./contrast.ts";
export { ConfigError, parseConfig } from "./config.ts";
export { configSchema } from "./schema.ts";
export { solidText, textColorIn, toCss, toJson, toShadcn, toTailwind, type ShadcnRoles } from "./exports.ts";
