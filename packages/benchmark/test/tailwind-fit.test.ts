import { fitBase, generateScale } from "@color/engine";
import Color from "colorjs.io";
import { expect, test } from "vitest";
import { tailwindBase } from "../src/tailwind-base.ts";

const fit = fitBase(tailwindBase);

test.each(tailwindBase.scales)("the fit gives the Tailwind $name scale back from shade 500", (scale) => {
  const generated = generateScale(fit, { solid: scale.light[5]!, kind: scale.kind, mode: "light" });
  const differences = scale.light.map((step, i) =>
    new Color(step).deltaE2000(new Color(generated[i]!).toGamut({ space: "p3" })),
  );
  expect(generated).toHaveLength(11);
  expect(differences.reduce((a, b) => a + b) / differences.length).toBeLessThanOrEqual(1);
});
