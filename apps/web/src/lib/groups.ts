import type { Config, Palette, PaletteConfig, PaletteResult } from "@color/engine";
import { statusNames } from "./status.ts";

// The colors of the main screen in four groups. Each palette of the config is in one group.

/** One row of the main screen: a palette of the config, and the palettes that the engine made from it. */
export interface ColorRow {
  readonly name: string;
  readonly config: PaletteConfig;
  /** One palette, or one for each member of a count. Empty before the first result. */
  readonly palettes: readonly Palette[];
}

export type GroupName = "colors" | "gray" | "status" | "charts";

export interface ColorGroups {
  readonly colors: readonly ColorRow[];
  readonly gray: readonly ColorRow[];
  readonly status: readonly ColorRow[];
  readonly charts: readonly ColorRow[];
}

/** The chroma below which the engine makes a gray. The same value as in the engine. */
const GRAY_CHROMA = 0.04;
/** A chroma that follows another color with this factor or less gives a gray. */
const GRAY_FACTOR = 0.25;

/** Without a result: a gray by its chroma rule. */
function looksGray(palette: PaletteConfig): boolean {
  const chroma = palette.chroma;
  if (chroma?.rule === "fix") return chroma.value < GRAY_CHROMA;
  if (chroma?.rule === "relate") return (chroma.factor ?? 1) <= GRAY_FACTOR && (chroma.offset ?? 0) < GRAY_CHROMA;
  return false;
}

/**
 * Sorts the palettes into groups. Chart colors: each palette with a count. Status: the names that the status roles know.
 * Gray: a palette without an exact value that the engine makes gray. Colors: the others, with "brand" first.
 * `pinned`: rows that stay in a group, for example while the color picker of the row is open.
 */
export function groupColors(config: Config, result: PaletteResult | null, pinned: Readonly<Partial<Record<string, GroupName>>> = {}): ColorGroups {
  const groups: Record<GroupName, ColorRow[]> = { colors: [], gray: [], status: [], charts: [] };
  for (const [name, palette] of Object.entries(config.palettes)) {
    const palettes = result?.palettes.filter((p) => p.source === name) ?? [];
    const isGray = palette.color === undefined && (palettes[0] ? palettes[0].kind === "gray" : looksGray(palette));
    const group: GroupName =
      pinned[name] ?? (palette.count !== undefined ? "charts" : statusNames.includes(name) ? "status" : isGray ? "gray" : "colors");
    groups[group].push({ name, config: palette, palettes });
  }
  groups.colors.sort((a, b) => Number(b.name === "brand") - Number(a.name === "brand"));
  return groups;
}
