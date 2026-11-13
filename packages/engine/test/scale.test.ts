import Color from "colorjs.io";
import { expect, test } from "vitest";
import { createScale as create, fitBase, type ReferenceBase } from "../src/index.ts";

const createScale = (...args: Parameters<typeof create>) => create(...args).steps;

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

// Five gray steps; step 3 is the solid step.
const ladder: ReferenceBase = {
  name: "ladder",
  solid: { step: 2, follow: [] },
  background: { light: "oklch(1 0 0)", dark: "oklch(0.2 0 0)" },
  scales: [
    {
      name: "g",
      kind: "gray",
      light: ["oklch(0.95 0 0)", "oklch(0.85 0 0)", "oklch(0.6 0 0)", "oklch(0.4 0 0)", "oklch(0.2 0 0)"],
      dark: ["oklch(0.25 0 0)", "oklch(0.35 0 0)", "oklch(0.6 0 0)", "oklch(0.8 0 0)", "oklch(0.95 0 0)"],
    },
  ],
};

test.each([
  // The reference white moves to 0.9; the solid (0.6) and the far end (0.2) stay.
  // Steps between the solid and the background scale linearly: 0.6 + (l - 0.6) * 0.3 / 0.4.
  { mode: "light", background: "oklch(0.9 0 0)", expected: [0.8625, 0.7875, 0.6, 0.4, 0.2] },
  // The reference 0.2 moves to 0.3: 0.3 + (l - 0.2) * 0.3 / 0.4. Steps past the solid stay.
  { mode: "dark", background: "oklch(0.3 0 0)", expected: [0.3375, 0.4125, 0.6, 0.8, 0.95] },
] as const)("another background in $mode mode moves the steps near it and keeps the solid step", ({ mode, background, expected }) => {
  const scale = createScale(fitBase(ladder), {
    solid: "oklch(0.6 0 0)", kind: "gray", shape: { all: 5 }, categories: { all: { range: [1, 5], main: 3 } },
    context: { mode, background, gamut: "p3" },
  });
  scale.forEach((step, i) => expect(step.oklch[0]).toBeCloseTo(expected[i]!, 3));
});

test("a step equal to the background has a fully transparent alpha color", () => {
  // Step 1 of the dark ladder is the background itself.
  const base: ReferenceBase = { ...ladder, background: { light: "#ffffff", dark: "oklch(0.25 0 0)" } };
  const scale = createScale(fitBase(base), {
    solid: "oklch(0.6 0 0)", kind: "gray", shape: { all: 1 }, categories: { all: { range: [1, 1], main: 1 } },
    context: { mode: "dark", background: "oklch(0.25 0 0)", gamut: "srgb" },
  });
  expect(scale[0]!.alpha).toMatch(/00$/);
});

test("a background that is not opaque is an error", () => {
  expect(() =>
    createScale(fit, { solid: "red", kind: "color", shape: { all: 1 }, categories, context: { ...light, background: "transparent" } }),
  ).toThrow("The background transparent must be opaque");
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
        // Within half an output unit: 1/255 for hex, 1e-4 for display-p3.
        const unit = gamut === "srgb" ? 1 / 255 : 1e-4;
        blended.forEach((c, i) => expect(Math.abs(c - target[i]!)).toBeLessThanOrEqual(unit / 2 + 1e-9));
      }
    }
  }
});

test("a position outside the ladder is an error", () => {
  expect(() =>
    createScale(fit, { solid: "red", kind: "color", shape: { all: 1 }, categories: { all: { range: [0, 4], main: 4 } }, context: light }),
  ).toThrow("Position 4 of category \"all\" is outside the ladder of 3 steps");
});

test("between a step without chroma and a colored step, the hue is the hue of the colored step", () => {
  const base: ReferenceBase = {
    ...ladder,
    solid: { step: 1, follow: [] },
    scales: [{ name: "c", kind: "color", light: ["oklch(1 0 0)", "oklch(0.6 0.1 120)", "oklch(0.3 0.05 120)"] }],
  };
  const [, middle] = createScale(fitBase({ ...base, background: { light: "oklch(1 0 0)" } }), {
    solid: "oklch(0.6 0.1 120)", kind: "color", shape: { all: 5 }, categories: { all: { range: [1, 3], main: 2 } }, context: light,
  });
  expect(middle!.oklch[2]).toBeCloseTo(120, 0);
});

test("a solid color that is not opaque is an error", () => {
  expect(() =>
    createScale(fit, { solid: "transparent", kind: "color", shape: { all: 1 }, categories, context: light }),
  ).toThrow("The solid color transparent must be opaque");
});
