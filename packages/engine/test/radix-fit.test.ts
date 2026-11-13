import { radixBase } from "@color/base-radix";
import Color from "colorjs.io";
import { expect, test } from "vitest";
import { fitBase, generateScale } from "../src/index.ts";

// The threshold for "done", set from the first fit result (worst scale: 0.60).
const THRESHOLD = 1;

const fit = fitBase(radixBase);
const cases = (["light", "dark"] as const).flatMap((mode) => radixBase.scales.map((scale) => ({ mode, scale })));

test.each(cases)("$scale.name in $mode mode comes back from its step 9 within the threshold", ({ mode, scale }) => {
  const official = scale[mode];
  const generated = generateScale(fit, { solid: official[8]!, kind: scale.kind, mode });
  const differences = official.map((step, i) =>
    new Color(step).deltaE2000(new Color(generated[i]!).toGamut({ space: "p3" })),
  );
  expect(differences.reduce((a, b) => a + b) / differences.length).toBeLessThanOrEqual(THRESHOLD);
});
