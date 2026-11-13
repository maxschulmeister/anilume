import { radixBase } from "@color/base-radix";
import { expect, test } from "vitest";
import { fitGenerator } from "../src/fit-generator.ts";
import { leaveOneOut } from "../src/leave-one-out.ts";
import { radixGenerator } from "../src/radix-generator.ts";

test.each(["light", "dark"] as const)("the fit scores better than the Radix generator in %s mode", { timeout: 30_000 }, (mode) => {
  const fit = leaveOneOut(fitGenerator(), radixBase, mode);
  const radix = leaveOneOut(radixGenerator, radixBase, mode);
  expect(fit.score).toBeLessThan(radix.score);
  // Guard set from the first fit result (1.472 light, 1.476 dark).
  expect(fit.score).toBeLessThanOrEqual(1.5);
});
