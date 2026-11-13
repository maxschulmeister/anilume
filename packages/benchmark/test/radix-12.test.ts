import { radixBase } from "@color/base-radix";
import { createScale, fitBase, radix12, radixCategories } from "@color/engine";
import { expect, test } from "vitest";
import { scaleScore } from "../src/leave-one-out.ts";

// The threshold for "done" (PLAN.md, facts from phase 2).
const THRESHOLD = 1;

const fit = fitBase(radixBase);
const cases = (["light", "dark"] as const).flatMap((mode) => radixBase.scales.map((scale) => ({ mode, scale })));

test.each(cases)("radix-12 gives $scale.name back from step 9 in $mode mode", ({ mode, scale }) => {
  const official = scale[mode];
  const steps = createScale(fit, {
    solid: official[8]!,
    kind: scale.kind,
    shape: radix12,
    categories: radixCategories,
    context: { mode, background: radixBase.background[mode], gamut: "p3" },
  });
  expect(steps.map((step) => step.category)).toEqual(Object.entries(radix12).flatMap(([name, n]) => Array(n).fill(name)));
  expect(scaleScore(official, steps.map((step) => step.color))).toBeLessThanOrEqual(THRESHOLD);
});
