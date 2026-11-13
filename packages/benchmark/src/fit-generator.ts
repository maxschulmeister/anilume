import { fitBase, generateScale, type FitSpace } from "@color/engine";
import type { Generator } from "./generator.ts";

/** The engine fit, fitted on the base without the held-out scale. */
export function fitGenerator(space: FitSpace = "oklch"): Generator {
  return {
    name: space === "oklch" ? "fit" : `fit ${space}`,
    generate: ({ solid, kind, mode, base }) => generateScale(fitBase(base, { space }), { solid, kind, mode }),
  };
}
