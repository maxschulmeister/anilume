import { deficiencyMatrices, type Deficiency } from "@color/engine";

export type Simulation = "none" | Deficiency | "achromatopsia" | "contrast";

/** An SVG feColorMatrix: its 20 values and the color space it works in. */
export interface SimulationFilter {
  readonly matrix: readonly number[];
  readonly space: "linearRGB" | "sRGB";
}

/** The 20 values of an SVG feColorMatrix: 3 rows of a color matrix, each with no alpha and no offset, and alpha as is. */
const colorMatrix = (rows: readonly (readonly number[])[]) => [...rows.flatMap((row) => [row[0]!, row[1]!, row[2]!, 0, 0]), 0, 0, 0, 1, 0];

// The luminance of WCAG: a gray with it keeps the contrast of the color.
const luminance = [0.2126, 0.7152, 0.0722];

/**
 * How the page can look with a color vision deficiency or less contrast, as in the menus of the browser dev tools.
 * Protan, deutan and tritan use the matrices of the engine.
 */
export const simulations: readonly { id: Simulation; label: string; filter?: SimulationFilter }[] = [
  { id: "none", label: "None" },
  { id: "protan", label: "Protanopia (no red)", filter: { matrix: colorMatrix(deficiencyMatrices.protan), space: "linearRGB" } },
  { id: "deutan", label: "Deuteranopia (no green)", filter: { matrix: colorMatrix(deficiencyMatrices.deutan), space: "linearRGB" } },
  { id: "tritan", label: "Tritanopia (no blue)", filter: { matrix: colorMatrix(deficiencyMatrices.tritan), space: "linearRGB" } },
  { id: "achromatopsia", label: "Achromatopsia (no color)", filter: { matrix: colorMatrix([luminance, luminance, luminance]), space: "linearRGB" } },
  // Half the contrast around the middle gray: as the CSS filter contrast(50%).
  { id: "contrast", label: "Contrast loss", filter: { matrix: [0.5, 0, 0, 0, 0.25, 0, 0.5, 0, 0, 0.25, 0, 0, 0.5, 0, 0.25, 0, 0, 0, 1, 0], space: "sRGB" } },
];
