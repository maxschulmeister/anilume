import Color from "colorjs.io";
import { expect, test } from "vitest";
import { createScale, fitBase, type ReferenceBase } from "../src/index.ts";

// One color scale with 3 steps; step 2 is the solid step.
const base: ReferenceBase = {
  name: "test",
  solid: { step: 1, follow: [] },
  background: { light: "#ffffff", dark: "#111111" },
  scales: [
    {
      name: "a",
      kind: "color",
      light: ["oklch(0.9 0.02 20)", "oklch(0.6 0.1 20)", "oklch(0.3 0.05 20)"],
      dark: ["oklch(0.2 0.02 20)", "oklch(0.6 0.1 20)", "oklch(0.9 0.05 20)"],
    },
  ],
};
const fit = fitBase(base);
const categories = { all: { range: [1, 3], main: 2 } } as const;
const light = { mode: "light", background: "#ffffff", gamut: "p3" } as const;

// Lightness and chroma to 4 decimals. Hue to 1 decimal: the 4-decimal P3 output moves a low-chroma hue a little.
const oklch = ({ oklch: [l, c, h] }: { oklch: readonly number[] }) => [
  Math.round(l! * 1e4) / 1e4,
  Math.round(c! * 1e4) / 1e4,
  Math.round(h! * 10) / 10,
];

test("each step has its category, position, color, alpha color and OKLCH value", () => {
  const scale = createScale(fit, { solid: "oklch(0.6 0.1 20)", kind: "color", shape: { all: 3 }, categories, context: light });
  expect(scale.map(({ category, position }) => [category, position])).toEqual([["all", 1], ["all", 2], ["all", 3]]);
  expect(scale.map(oklch)).toEqual([
    [0.9, 0.02, 20],
    [0.6, 0.1, 20],
    [0.3, 0.05, 20],
  ]);
  expect(scale[0]!.color).toMatch(/^color\(display-p3 [\d.]+ [\d.]+ [\d.]+\)$/);
  expect(scale[0]!.alpha).toMatch(/^color\(display-p3 [\d.]+ [\d.]+ [\d.]+ \/ [\d.]+\)$/);
});

test("a fractional position is interpolated between the two nearest steps", () => {
  const scale = createScale(fit, { solid: "oklch(0.6 0.1 20)", kind: "color", shape: { all: 5 }, categories, context: light });
  expect(oklch(scale[1]!)).toEqual([0.75, 0.06, 20]);
});

test("another background moves the steps near it and keeps the solid step", () => {
  const context = { mode: "light", background: "oklch(0.9 0 0)", gamut: "p3" } as const;
  const scale = createScale(fit, { solid: "oklch(0.6 0.1 20)", kind: "color", shape: { all: 3 }, categories, context });
  // The background is 0.1 darker than the reference white. Step 1 moves fully, the last step not at all.
  expect(scale.map((step) => oklch(step)[0])).toEqual([0.8, 0.6, 0.3]);
});

test("in the sRGB gamut, colors are hex values inside sRGB", () => {
  const context = { ...light, gamut: "srgb" } as const;
  const scale = createScale(fit, { solid: "oklch(0.6 0.3 145)", kind: "color", shape: { all: 3 }, categories, context });
  for (const step of scale) {
    expect(step.color).toMatch(/^#[0-9a-f]{6}$/);
    expect(step.alpha).toMatch(/^#[0-9a-f]{8}$/);
    expect(new Color("oklch", [...step.oklch]).inGamut("srgb", { epsilon: 1e-4 })).toBe(true);
  }
});

test("the alpha color over the background gives the color", () => {
  for (const gamut of ["srgb", "p3"] as const) {
    for (const mode of ["light", "dark"] as const) {
      const background = mode === "light" ? "#ffffff" : "#111111";
      const scale = createScale(fit, {
        solid: "oklch(0.6 0.1 20)", kind: "color", shape: { all: 3 }, categories, context: { mode, background, gamut },
      });
      for (const step of scale) {
        const alpha = new Color(step.alpha).to(gamut);
        const under = new Color(background).to(gamut).coords;
        const blended = alpha.coords.map((c, i) => under[i]! * (1 - alpha.alpha!) + c! * alpha.alpha!);
        const target = new Color(step.color).to(gamut).coords;
        blended.forEach((c, i) => expect(c).toBeCloseTo(target[i]!, 2));
      }
    }
  }
});

test("a position outside the ladder is an error", () => {
  expect(() =>
    createScale(fit, { solid: "red", kind: "color", shape: { all: 1 }, categories: { all: { range: [0, 4], main: 4 } }, context: light }),
  ).toThrow("Position 4 of category \"all\" is outside the ladder of 3 steps");
});
