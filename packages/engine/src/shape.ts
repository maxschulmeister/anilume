import type { ContrastModel } from "./contrast.ts";

/**
 * The text colors that a limit can measure on: the steps of the category are then the background of the text.
 * They are the same in both modes. The dark text is a near-black, so it does not depend on a palette of the config.
 */
export const textColors = { "light text": "#ffffff", "dark text": "#202020" } as const;

export type TextTarget = keyof typeof textColors;

export const isTextTarget = (against: string): against is TextTarget => Object.hasOwn(textColors, against);

/** The targets of a limit that are not categories: the page and the text colors. A category cannot have these names. */
const fixedTargets: readonly string[] = ["page", ...Object.keys(textColors)];

/** True for a target that does not depend on other steps: the page, or a text color. */
export const isFixedTarget = (against: string) => against === "page" || isTextTarget(against);

/** The names of the fixed targets in quotes, as a list in a sentence: "page", "light text" and "dark text". */
export const fixedTargetList = (word: "and" | "or") => {
  const names = fixedTargets.map((name) => `"${name}"`);
  return `${names.slice(0, -1).join(", ")} ${word} ${names.at(-1)}`;
};

/** A smallest contrast for the steps of a category. */
export interface Limit {
  /**
   * "page" for the page background, "light text" or "dark text" for text on the steps (see `textColors`),
   * or the name of another category: each of its steps in the same palette.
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
    if (isFixedTarget(name)) throw new Error(`Use a different name for the category "${name}". The names ${fixedTargetList("and")} are for limits.`);
    const [from, to] = category.range;
    if (!(from <= category.main && category.main <= to)) {
      throw new Error(`Category "${name}" must have range start <= main <= range end`);
    }
    for (const limit of category.limits ?? []) {
      const what = `A limit of category "${name}"`;
      if (limit.against === name) throw new Error(`${what} is against its own category`);
      if (!isFixedTarget(limit.against) && !categories[limit.against]) {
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
