import { categorical, definePalette, fix, neutral, radixCategories, semantics, toShadcn, toTailwind, type Config } from "@color/engine";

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
  // The app puts colored text on the page and on tinted surfaces (step 3 to 5), so text has a limit against both.
  categories: {
    ...radixCategories,
    text: {
      ...radixCategories.text!,
      limits: [
        { against: "page", min: 4.5 },
        { against: "component", min: 4.5 },
      ],
    },
  },
};

const HEADER = "/* Made by scripts/build-theme.ts from src/theme/app-config.ts. Do not edit. */";

/** The stylesheet of the app theme: the shadcn/ui variables, then the steps of each palette. */
export function buildAppTheme(): string {
  const result = definePalette(appConfig);
  // A step that moved to reach a limit is as intended. A limit that fails is not.
  const failed = result.diagnostics.filter((d) => d.code === "contrast");
  if (failed.length > 0) throw new Error(`The app theme fails its limits: ${failed.map((d) => d.message).join(" ")}`);
  // Both exports declare the dark variant. The app declares its own in app.css, for a light preview in a dark page.
  const withoutVariant = (css: string) => css.replace(/^@custom-variant[^\n]*\n\n/, "");
  return `${HEADER}\n\n${withoutVariant(toShadcn(result))}\n${withoutVariant(toTailwind(result))}`;
}
