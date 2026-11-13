import { radixBase } from "@color/base-radix";
import { createScale, fitBase, radix12, radixCategories } from "@color/engine";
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
  });
  expect(scaleScore(official, steps.map((step) => step.color))).toBeLessThanOrEqual(THRESHOLD);
});

const backgrounds = [
  ...["#ffffff", "#f4f4f5", "#e0e0e0"].map((background) => ({ mode: "light" as const, background })),
  ...["#000000", "#18181b", "#2a2a2a"].map((background) => ({ mode: "dark" as const, background })),
];

test.each(backgrounds)("on $background in $mode mode, steps 1 to 8 keep their order for each scale", ({ mode, background }) => {
  for (const scale of radixBase.scales) {
    const steps = createScale(fit, {
      solid: scale[mode][radixBase.solid.step]!,
      kind: scale.kind,
      shape: radix12,
      categories: radixCategories,
      context: { mode, background, gamut: "p3" },
    });
    const lightness = steps.slice(0, 8).map((step) => step.oklch[0]);
    const ordered = lightness.every((l, i) => i === 0 || (mode === "light" ? l < lightness[i - 1]! : l > lightness[i - 1]!));
    expect([scale.name, ordered]).toEqual([scale.name, true]);
  }
});
