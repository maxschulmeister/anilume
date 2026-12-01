import Color from "colorjs.io";
import { expect, test } from "vitest";
import { fitBase, generateScale, type ReferenceBase } from "../src/index.ts";

const oklch = (css: string) => new Color(css).to("oklch").coords.map((v) => v ?? Number.NaN);

function expectSteps(actual: readonly string[], expected: number[][]) {
  expect(actual).toHaveLength(expected.length);
  actual.forEach((css, i) => {
    const [l, c, h] = oklch(css);
    expect([i, l]).toEqual([i, expect.closeTo(expected[i]![0]!, 4)]);
    expect([i, c]).toEqual([i, expect.closeTo(expected[i]![1]!, 4)]);
    expect([i, h]).toEqual([i, expect.closeTo(expected[i]![2]!, 2)]);
  });
}

// Two color scales with 3 steps. Step 2 is the solid step. Their solid hues are 60 degrees apart.
const base: ReferenceBase = {
  name: "test",
  solid: { step: 1, follow: [] },
  background: { light: "#ffffff", dark: "#111111" },
  scales: [
    { name: "a", kind: "color", light: ["oklch(0.9 0.02 20)", "oklch(0.6 0.2 20)", "oklch(0.3 0.1 20)"] },
    { name: "b", kind: "color", light: ["oklch(0.95 0.04 80)", "oklch(0.6 0.1 80)", "oklch(0.2 0.05 80)"] },
  ],
};

test("a solid halfway between two scales takes the mean of their ladder and chroma curve", () => {
  const scale = generateScale(fitBase(base), { solid: "oklch(0.6 0.15 50)", kind: "color", mode: "light" });
  // Lightness: mean of the two ladders. Chroma: mean ratio to the solid chroma (0.1 and 0.4, then 0.5 and 0.5), times 0.15.
  expectSteps(scale, [
    [0.925, 0.0375, 50],
    [0.6, 0.15, 50],
    [0.25, 0.075, 50],
  ]);
});

test("the hue drift of the reference scales carries over", () => {
  const drifting: ReferenceBase = {
    ...base,
    scales: [
      { name: "a", kind: "color", light: ["oklch(0.9 0.02 30)", "oklch(0.6 0.2 20)", "oklch(0.3 0.1 0)"] },
      { name: "b", kind: "color", light: ["oklch(0.9 0.02 90)", "oklch(0.6 0.2 80)", "oklch(0.3 0.1 60)"] },
    ],
  };
  const scale = generateScale(fitBase(drifting), { solid: "oklch(0.6 0.2 50)", kind: "color", mode: "light" });
  expect(scale.map((css) => oklch(css)[2])).toEqual([expect.closeTo(60, 2), expect.closeTo(50, 2), expect.closeTo(30, 2)]);
});

test("a step that follows the solid step keeps its lightness offset", () => {
  const following: ReferenceBase = { ...base, solid: { step: 1, follow: [2] } };
  const scale = generateScale(fitBase(following), { solid: "oklch(0.7 0.15 50)", kind: "color", mode: "light" });
  // Offsets are -0.3 and -0.4. The input is off the reference lightness, so the weights are still equal.
  expect(oklch(scale[2]!)[0]).toBeCloseTo(0.35, 4);
});

test("the solid step of a reference scale gives that scale back", () => {
  const scale = generateScale(fitBase(base), { solid: "oklch(0.6 0.1 80)", kind: "color", mode: "light" });
  expectSteps(scale, [
    [0.95, 0.04, 80],
    [0.6, 0.1, 80],
    [0.2, 0.05, 80],
  ]);
});

test("a gray solid uses only the gray scales, in the requested mode", () => {
  const mixed: ReferenceBase = {
    ...base,
    scales: [
      ...base.scales.map((scale) => ({ ...scale, dark: scale.light })),
      {
        name: "g",
        kind: "gray",
        light: ["oklch(0.99 0 0)", "oklch(0.6 0.01 250)", "oklch(0.2 0.005 250)"],
        dark: ["oklch(0.2 0.002 250)", "oklch(0.6 0.01 250)", "oklch(0.95 0.002 250)"],
      },
    ],
  };
  const scale = generateScale(fitBase(mixed), { solid: "oklch(0.6 0.02 250)", kind: "gray", mode: "dark" });
  expectSteps(scale, [
    [0.2, 0.004, 250],
    [0.6, 0.02, 250],
    [0.95, 0.004, 250],
  ]);
});

test("a mode or kind that the base does not have is an error", () => {
  expect(() => generateScale(fitBase(base), { solid: "red", kind: "color", mode: "dark" })).toThrow(
    "The base has no color scales in dark mode",
  );
});

test("gray scales keep the hue of the solid step, because their hue drift is noise", () => {
  const grays: ReferenceBase = {
    ...base,
    scales: [{ name: "g", kind: "gray", light: ["oklch(0.99 0.002 200)", "oklch(0.6 0.01 250)", "oklch(0.2 0.005 300)"] }],
  };
  const scale = generateScale(fitBase(grays), { solid: "oklch(0.6 0.02 100)", kind: "gray", mode: "light" });
  expect(scale.map((css) => oklch(css)[2])).toEqual([expect.closeTo(100, 2), expect.closeTo(100, 2), expect.closeTo(100, 2)]);
});

test("a base with a solid step outside the scales is an error", () => {
  expect(() => fitBase({ ...base, solid: { step: 3, follow: [] } })).toThrow("The solid step 3 is outside the 3 steps");
  expect(() => fitBase({ ...base, solid: { step: 1, follow: [1] } })).toThrow("The follow step 1 is outside the 3 steps or is the solid step");
});

test("a base with scales of different lengths is an error", () => {
  const uneven: ReferenceBase = {
    ...base,
    scales: [...base.scales, { name: "c", kind: "color", light: ["red", "green"] }],
  };
  expect(() => fitBase(uneven)).toThrow("Scale c has 2 light steps, not 3");
});

test("a base where only some scales have a dark mode is an error", () => {
  const halfDark: ReferenceBase = { ...base, scales: [base.scales[0]!, { ...base.scales[1]!, dark: base.scales[1]!.light }] };
  expect(() => fitBase(halfDark)).toThrow("Scale a has no dark mode, but other scales have one");
});
