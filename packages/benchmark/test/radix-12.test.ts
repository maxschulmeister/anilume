import { radixBase } from "@color/base-radix";
import { createScale, fitBase, radix12, radixCategories } from "@color/engine";
import Color from "colorjs.io";
import { expect, test } from "vitest";
import { scaleScore, THRESHOLD } from "../src/leave-one-out.ts";

const fit = fitBase(radixBase);
const cases = (["light", "dark"] as const).flatMap((mode) => radixBase.scales.map((scale) => ({ mode, scale })));

test.each(cases)("radix-12 gives $scale.name back from step 9 in $mode mode", ({ mode, scale }) => {
  const official = scale[mode];
  const steps = createScale(fit, {
    solid: official[radixBase.solid.step]!,
    kind: scale.kind,
    shape: radix12,
    categories: radixCategories,
    context: { mode, background: radixBase.background[mode], gamut: "p3" },
  }).steps;
  expect(scaleScore(official, steps.map((step) => step.color))).toBeLessThanOrEqual(THRESHOLD);
});

const backgrounds = [
  ...["#ffffff", "#f4f4f5", "#e0e0e0"].map((background) => ({ mode: "light" as const, background })),
  ...["#000000", "#18181b", "#2a2a2a", "#444444"].map((background) => ({ mode: "dark" as const, background })),
];

const lightness = (colors: readonly string[]) => colors.map((color) => new Color(color).to("oklch").coords[0]!);
const isOrdered = (values: readonly number[], mode: "light" | "dark") =>
  values.every((l, i) => i === 0 || (mode === "light" ? l < values[i - 1]! : l > values[i - 1]!));

test.each(backgrounds)("on $background in $mode mode, the steps keep the order of the official scale", ({ mode, background }) => {
  for (const scale of radixBase.scales) {
    const steps = createScale(fit, {
      solid: scale[mode][radixBase.solid.step]!,
      kind: scale.kind,
      shape: radix12,
      categories: radixCategories,
      context: { mode, background, gamut: "p3" },
    }).steps;
    // Steps 1 to 8 always; steps 1 to 10 when the official solid step is on the ladder.
    const count = isOrdered(lightness(scale[mode].slice(0, 10)), mode) ? 10 : 8;
    const ordered = isOrdered(steps.slice(0, count).map((step) => step.oklch[0]), mode);
    expect([scale.name, count, ordered]).toEqual([scale.name, count, true]);
  }
});
