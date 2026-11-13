import type { ReferenceBase } from "@color/engine";
import colors from "tailwindcss/colors";

const grays = ["slate", "gray", "zinc", "neutral", "stone", "mauve", "olive", "mist", "taupe"];
const notScales = ["inherit", "current", "transparent", "black", "white"];

/**
 * The Tailwind CSS v4.3 palette (MIT License). Used only to show that the fit works on another base.
 * Tailwind has no dark mode. Shade 500 is the solid step.
 */
export const tailwindBase: ReferenceBase = {
  name: "tailwind",
  solid: { step: 5, follow: [] },
  background: { light: "#ffffff" },
  scales: Object.entries(colors)
    .filter(([name]) => !notScales.includes(name))
    .map(([name, shades]) => ({
      name,
      kind: grays.includes(name) ? "gray" : "color",
      light: Object.values(shades as Record<string, string>),
    })),
};
