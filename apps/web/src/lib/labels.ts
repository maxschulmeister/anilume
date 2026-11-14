import { sampleShape, type Config, type PaletteConfig, type Rule, type ShapeStep } from "@color/engine";
import { categoriesOf, properties, shapeOf } from "./edits.ts";

// The words of a designer for the parts of the config.

/** How a property gets its value: exact (fix), follow (relate), or auto (spread, or the natural value). */
export type RuleChoice = "exact" | "follow" | "auto";

export const ruleChoice = (rule: Rule | undefined): RuleChoice => (rule?.rule === "fix" ? "exact" : rule?.rule === "relate" ? "follow" : "auto");

/** Where the color of a row comes from, for its color control. */
export type ColorSource = { readonly kind: "exact" } | { readonly kind: "follow"; readonly palette: string } | { readonly kind: "auto" };

export function colorSource(palette: PaletteConfig): ColorSource {
  if (palette.color !== undefined || properties.every((property) => palette[property]?.rule === "fix")) return { kind: "exact" };
  const followed = properties.map((property) => palette[property]).find((rule) => rule?.rule === "relate");
  return followed?.rule === "relate" ? { kind: "follow", palette: followed.palette } : { kind: "auto" };
}

/** How the app selects a color that is not exact, for the tooltip of its color control. Undefined for an exact color. */
export function sourceHint(palette: PaletteConfig): string | undefined {
  const source = colorSource(palette);
  if (source.kind === "exact") return undefined;
  if (source.kind === "follow") return `The app makes it from ${source.palette}.`;
  if (palette.hue?.rule !== "spread") return "The app selects the steps of this color.";
  return palette.count === undefined ? "The app selects a hue that is far from your other colors." : "The app selects hues that are far from each other.";
}

/** "3", "3 and 4", "3, 4 and 5". */
export const list = (items: readonly (string | number)[]): string =>
  items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;

const groupLabels: Record<string, string> = {
  background: "Backgrounds",
  component: "Components",
  border: "Borders",
  solid: "Solid",
  text: "Text",
};

/** The name of a group of steps (a category). A custom group keeps its own name. */
export const groupLabel = (category: string): string => groupLabels[category] ?? category;

export interface LegendPart {
  readonly category: string;
  readonly label: string;
  /** The number of neighbor steps in this group. */
  readonly steps: number;
}

/** The steps of the shared shape, in step order. A group without steps or without a category has none. */
export function sharedSteps(config: Config): ShapeStep[] {
  const categories = categoriesOf(config);
  const shape = Object.fromEntries(Object.entries(shapeOf(config)).filter(([name, count]) => categories[name] && count > 0));
  return Object.keys(shape).length === 0 ? [] : sampleShape(shape, categories);
}

/** The groups of the shared steps in step order. Neighbor steps of one group are one part. */
export function legend(config: Config): LegendPart[] {
  const parts: LegendPart[] = [];
  for (const { category } of sharedSteps(config)) {
    const last = parts.at(-1);
    if (last?.category === category) parts[parts.length - 1] = { ...last, steps: last.steps + 1 };
    else parts.push({ category, label: groupLabel(category), steps: 1 });
  }
  return parts;
}
