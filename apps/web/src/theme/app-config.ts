import { categorical, definePalette, fix, neutral, semantics, toShadcn, toTailwind, type Config } from "@color/engine";

/**
 * The colors of the app itself. The app is a user of the engine:
 * this config goes in, and `theme.generated.css` comes out.
 */
export const appConfig: Config = {
  palettes: {
    brand: { hue: fix(295) },
    neutral: neutral.tinted("brand", 0.008),
    ...semantics.classic(),
    series: categorical(5),
  },
};

const HEADER = "/* Made by scripts/build-theme.ts from src/theme/app-config.ts. Do not edit. */";

/** The stylesheet of the app theme: the shadcn/ui variables, then the steps of each palette. */
export function buildAppTheme(): string {
  const result = definePalette(appConfig);
  if (result.diagnostics.length > 0) {
    throw new Error(`The app theme has warnings: ${result.diagnostics.map((d) => d.message).join(" ")}`);
  }
  // Both exports declare the dark variant. One declaration is enough.
  const steps = toTailwind(result).replace(/^@custom-variant[^\n]*\n\n/, "");
  return `${HEADER}\n\n${toShadcn(result)}\n${steps}`;
}
