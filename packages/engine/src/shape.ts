import type { ContrastModel } from "./contrast.ts";

/** A smallest contrast for the steps of a category. */
export interface Limit {
  /**
   * "page" for the page background, or the name of another category: each of its steps in the same palette.
   * When the shape has no steps of that category, the limit has nothing to check.
   */
  readonly against: string;
  readonly min: number;
  /** Default: wcag. */
  readonly model?: ContrastModel;
}

/** A named range of step positions on the ladder (1-based, can be fractional), with a main point and optional contrast limits. */
export interface Category {
  readonly range: readonly [number, number];
  readonly main: number;
  readonly limits?: readonly Limit[];
}

export type Categories = Readonly<Record<string, Category>>;

/** The number of steps for each category. */
export type Shape = Readonly<Record<string, number>>;

export interface ShapeStep {
  readonly category: string;
  readonly position: number;
}

/** The five Radix categories, on the Radix ladder. Text needs WCAG 4.5 against the background (level AA). */
export const radixCategories: Categories = {
  background: { range: [1, 2], main: 1 },
  component: { range: [3, 5], main: 3 },
  border: { range: [6, 8], main: 7 },
  solid: { range: [9, 10], main: 9 },
  text: { range: [11, 12], main: 11, limits: [{ against: "page", min: 4.5 }] },
};

/** The 12 Radix steps. */
export const radix12 = { background: 2, component: 3, border: 3, solid: 2, text: 2 } as const satisfies Shape;

/** Checks the ranges and contrast limits of the categories. */
export function validateCategories(categories: Categories) {
  for (const [name, category] of Object.entries(categories)) {
    const [from, to] = category.range;
    if (!(from <= category.main && category.main <= to)) {
      throw new Error(`Category "${name}" must have range start <= main <= range end`);
    }
    for (const limit of category.limits ?? []) {
      const what = `A limit of category "${name}"`;
      if (limit.against === name) throw new Error(`${what} is against its own category`);
      if (limit.against !== "page" && !categories[limit.against]) {
        throw new Error(`${what} is against an unknown category "${limit.against}"`);
      }
      if (limit.model !== undefined && limit.model !== "wcag" && limit.model !== "apca") {
        throw new Error(`${what} has an unknown model "${String(limit.model)}"`);
      }
      if (!(Number.isFinite(limit.min) && limit.min >= 0)) throw new Error(`${what} must have a min of 0 or more`);
    }
  }
}

/** Places the steps of a shape on the ladder, ordered by position. */
export function sampleShape(shape: Shape, categories: Categories): ShapeStep[] {
  validateCategories(categories);
  return Object.entries(shape)
    .flatMap(([name, count]) => {
      const category = categories[name];
      if (!category) throw new Error(`Unknown category "${name}"`);
      if (!Number.isInteger(count) || count < 0) {
        throw new Error(`The count of "${name}" must be a whole number of 0 or more`);
      }
      const [from, to] = category.range;
      if (count === 1) return [{ category: name, position: category.main }];
      // This form gives exactly `from` and `to` at the ends.
      return Array.from({ length: count }, (_, i) => {
        const t = i / (count - 1);
        return { category: name, position: from * (1 - t) + to * t };
      });
    })
    .sort((a, b) => a.position - b.position);
}
