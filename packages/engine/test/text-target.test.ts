import Color from "colorjs.io";
import { expect, test } from "vitest";
import { applyFix, contrast, definePalette, radixCategories, textColors, toShadcn, type Config, type Limit, type PaletteResult } from "../src/index.ts";
import { diagnosticsOf as of } from "./helpers.ts";

// A contrast target "on light text" or "on dark text": the steps of the category are backgrounds for text of that color.

const withSolid = (limit: Limit, palettes: Config["palettes"]): Config => ({
  categories: { ...radixCategories, solid: { ...radixCategories.solid!, limits: [limit] } },
  palettes,
});
const onText = (text: string, step: string) => contrast(new Color(text), new Color(step), "wcag");
const solids = (config: Config, name: string) => {
  const palette = definePalette(config).palettes.find((p) => p.name === name)!;
  return (["light", "dark"] as const).flatMap((mode) => (["srgb", "p3"] as const).flatMap((gamut) => palette.scales[mode]![gamut].filter((s) => s.category === "solid")));
};

test("the text colors: white, and a near-black that is the same in both modes", () => {
  expect(textColors).toEqual({ "light text": "#ffffff", "dark text": "#202020" });
});

test("a solid category on light text: the engine moves the solid steps until white text passes, in both modes and gamuts", () => {
  // Radix orange: white text on it is about 2.9:1.
  const config = withSolid({ against: "light text", min: 4.5 }, { orange: { color: "#f76b15", adjust: true } });
  const steps = solids(config, "orange");
  expect(onText("#ffffff", "#f76b15")).toBeLessThan(3);
  expect(steps).toHaveLength(8);
  for (const step of steps) expect(onText("#ffffff", step.color)).toBeGreaterThanOrEqual(4.5);
  expect(of(definePalette(config), "contrast")).toEqual([]);
});

test("a solid category on dark text: the engine moves a dark solid lighter until the dark text passes", () => {
  const config = withSolid({ against: "dark text", min: 4.5 }, { blue: { color: "#3d63dd", adjust: true } });
  expect(onText("#202020", "#3d63dd")).toBeLessThan(4.5);
  for (const step of solids(config, "blue")) expect(onText("#202020", step.color)).toBeGreaterThanOrEqual(4.5);
});

test("an APCA target on light text measures the text on the step", () => {
  const config = withSolid({ against: "light text", min: 75, model: "apca" }, { orange: { color: "#f76b15", adjust: true } });
  for (const step of solids(config, "orange")) {
    expect(contrast(new Color("#ffffff"), new Color(step.color), "apca")).toBeGreaterThanOrEqual(75);
  }
});

test("the input color stays: a problem with the fix that lets the engine adjust the solid step", () => {
  const config = withSolid({ against: "light text", min: 4.5 }, { orange: { color: "#f76b15" } });
  const result = definePalette(config);
  expect(result.palettes[0]!.scales.light!.srgb[8]!.color).toBe("#f76b15");
  const [failed] = of(result, "contrast", "orange").filter((d) => d.mode === "light" && d.step === 9);
  expect(failed).toMatchObject({
    message: expect.stringContaining("for WCAG 4.5 against light text: the input color stays."),
    limits: [{ against: "light text", min: 4.5 }],
    fix: { patches: [{ path: ["palettes", "orange", "adjust"], value: true }] },
  });
  // The second solid step is not the input: it moves.
  expect(onText("#ffffff", result.palettes[0]!.scales.light!.srgb[9]!.color)).toBeGreaterThanOrEqual(4.5);
  expect(of(definePalette(applyFix(config, failed!.fix)), "contrast")).toEqual([]);
});

test("a target that no lightness reaches gets a fix that lowers it, with words for the text", () => {
  const config = withSolid({ against: "dark text", min: 30 }, { blue: { color: "#3d63dd", adjust: true } });
  const [failed] = of(definePalette(config), "contrast", "blue");
  expect(failed!.fix.label).toMatch(/^Lower the limit of "solid" against dark text to \d/);
  expect(failed!.fix.patches).toEqual([{ path: ["categories", "solid", "limits", "0", "min"], value: expect.any(Number) }]);
});

test("no category can have the name of a target that is not a category", () => {
  for (const name of ["page", "light text", "dark text"]) {
    const config: Config = { categories: { ...radixCategories, [name]: { range: [1, 2], main: 1 } }, palettes: { a: { color: "#3d63dd" } } };
    expect(() => definePalette(config)).toThrow(
      `Use a different name for the category "${name}". The names "page", "light text" and "dark text" are for limits.`,
    );
  }
});

// The shadcn/ui theme: the foreground of primary follows a target of the solid category on a text color.
// Only brand and neutral: copies of brand fill the destructive and chart roles that the theme needs.
const shadcnPalettes: Config["palettes"] = {
  brand: { color: "#f76b15", adjust: true },
  neutral: { hue: { rule: "fix", value: 0 }, chroma: { rule: "fix", value: 0 } },
};
const shadcnOf = (result: PaletteResult) => {
  const brand = result.palettes[0]!;
  const copies = ["negative", "chart-1", "chart-2", "chart-3", "chart-4", "chart-5"].map((name) => ({ ...brand, name, source: name }));
  return toShadcn({ ...result, palettes: [...result.palettes, ...copies] });
};
const foregrounds = (css: string) => [...css.matchAll(/--(?:sidebar-)?primary-foreground: ([^;]+);/g)].map((m) => m[1]);

test("shadcn/ui: with a solid target on light text, the foreground of primary is the light text in both modes and gamuts", () => {
  // A low target keeps the amber light: the automatic choice would be the dark text.
  const palettes = { ...shadcnPalettes, brand: { color: "#ffc53d" } };
  const css = shadcnOf(definePalette(withSolid({ against: "light text", min: 1 }, palettes)));
  expect(foregrounds(css)).toEqual([...Array(4).fill("#ffffff"), ...Array(4).fill("color(display-p3 1 1 1)")]);
});

test("shadcn/ui: with a solid target on dark text, the foreground of primary is the dark text, also where white has more contrast", () => {
  const palettes = { ...shadcnPalettes, brand: { color: "#3d63dd", adjust: true } };
  const result = definePalette(withSolid({ against: "dark text", min: 3 }, palettes));
  const css = shadcnOf(result);
  const solid = result.palettes[0]!.scales.dark!.srgb[8]!.color;
  expect(onText("#ffffff", solid)).toBeGreaterThan(onText("#202020", solid));
  expect(foregrounds(css)).toEqual([...Array(4).fill("#202020"), ...Array(4).fill("color(display-p3 0.1255 0.1255 0.1255)")]);
});

test("shadcn/ui: without a target on a text color, the foreground is the automatic choice", () => {
  // White on this orange is below the darkest neutral text, so the automatic choice is the dark text of the neutral palette.
  const result = definePalette(withSolid({ against: "page", min: 1 }, shadcnPalettes));
  const ink = result.palettes.find((p) => p.name === "neutral")!.scales.light!.srgb[11]!.color;
  expect(foregrounds(shadcnOf(result)).slice(0, 4)).toEqual(Array(4).fill(ink));
});
