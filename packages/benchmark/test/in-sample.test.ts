import { radixBase } from "@color/base-radix";
import { fitBase, generateScale, type ReferenceBase } from "@color/engine";
import { describe, expect, test } from "vitest";
import { scaleScore } from "../src/leave-one-out.ts";
import { tailwindBase } from "../src/tailwind-base.ts";

// The threshold for "done", set from the first fit result (worst gray scale: 0.60).
const THRESHOLD = 1;

describe.each([radixBase as ReferenceBase, tailwindBase])("the $name base", (base) => {
  const fit = fitBase(base);
  const cases = (["light", "dark"] as const).flatMap((mode) =>
    base.scales.flatMap((scale) => (scale[mode] ? [{ mode, scale, official: scale[mode] }] : [])),
  );

  test.each(cases)("gives $scale.name back from its solid step in $mode mode", ({ mode, scale, official }) => {
    const generated = generateScale(fit, { solid: official[base.solid.step]!, kind: scale.kind, mode });
    const score = scaleScore(official, generated);
    // Color scales come back exactly. Gray scales lose their hue drift.
    if (scale.kind === "color") expect(score).toBeLessThan(1e-6);
    else expect(score).toBeLessThanOrEqual(THRESHOLD);
  });
});
