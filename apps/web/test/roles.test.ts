import { categorical, definePalette, neutral, semantics, toShadcn, type PaletteResult } from "@color/engine";
import { expect, test } from "vitest";
import { defaultConfig } from "../src/lib/defaults.ts";
import { pickStep, previewRoles, themeTokens, wcagContrast } from "../src/lib/roles.ts";

const result = definePalette(defaultConfig);

/** The variables of the first block for a selector in an exported stylesheet. */
function exported(css: string, selector: string): Record<string, string> {
  const block = css.slice(css.indexOf(`${selector} {`)).split("}")[0]!;
  return Object.fromEntries([...block.matchAll(/(--[\w-]+): ([^;]+);/g)].map((m) => [m[1]!, m[2]!]));
}

test("the roles of the default config", () => {
  const roles = previewRoles(result)!;
  expect(roles.primary.name).toBe("brand");
  expect(roles.neutral.name).toBe("neutral");
  expect(Object.keys(roles.semantic)).toEqual(["negative", "warning", "positive", "info"]);
  expect(roles.charts.map((p) => p.name)).toEqual(["series-1", "series-2", "series-3", "series-4", "series-5"]);
});

test("the preview shows the same colors as the shadcn export", () => {
  const css = toShadcn(result);
  const roles = previewRoles(result)!;
  for (const [mode, selector] of [["light", ":root, .light, .light-theme"], ["dark", ".dark, .dark-theme"]] as const) {
    const tokens: Record<string, string> = themeTokens(roles, mode, "srgb");
    for (const [name, value] of Object.entries(exported(css, selector))) {
      if (name.startsWith("--chart") || name.startsWith("--sidebar-primary") || name === "--sidebar-ring") continue;
      expect(tokens[name], `${name} in ${mode}`).toBe(value);
    }
  }
});

test("each semantic role and chart color has its variables", () => {
  const tokens = themeTokens(previewRoles(result)!, "dark", "p3");
  expect(tokens["--pv-warning-solid"]).toMatch(/^color\(display-p3/);
  expect(tokens["--pv-negative-text"]).toBeDefined();
  expect(tokens["--pv-chart-5"]).toBeDefined();
  expect(tokens["--pv-chart-6"]).toBeUndefined();
});

test("one palette is enough for a preview", () => {
  const single = definePalette({ palettes: { brand: { color: "#3d63dd" } } });
  const roles = previewRoles(single)!;
  expect(roles).toMatchObject({ neutral: { name: "brand" }, primary: { name: "brand" }, semantic: {} });
  expect(roles.charts.map((p) => p.name)).toEqual(["brand"]);
  expect(themeTokens(roles, "light", "srgb")["--background"]).toMatch(/^#/);
});

test("without chart palettes, the other color palettes are the chart colors", () => {
  const some = definePalette({ palettes: { brand: { color: "#3d63dd" }, neutral: neutral.pure(), teal: { color: "#12a594" }, ...semantics.classic() } });
  expect(previewRoles(some)!.charts.map((p) => p.name)).toEqual(["teal"]);
});

test("no palette gives no roles", () => {
  expect(previewRoles({ palettes: [], diagnostics: [] } satisfies PaletteResult)).toBeNull();
});

test("a shape without a category uses the nearest step", () => {
  const charts = definePalette({ palettes: { series: categorical(2) } });
  const steps = charts.palettes[0]!.scales.light!.srgb;
  expect(pickStep(steps, "solid", "first").category).toBe("solid");
  expect(pickStep(steps, "solid", "second").category).toBe("solid");
  expect(pickStep(steps, "border", "last").category).toBe("solid");
  expect(pickStep(steps, "background", "first").category).toBe("solid");
  expect(pickStep(steps, "text", "last").category).toBe("text");
  expect(() => themeTokens(previewRoles(charts)!, "light", "srgb")).not.toThrow();
});

test("the WCAG contrast of black and white is 21", () => {
  expect(wcagContrast("#000000", "#ffffff")).toBeCloseTo(21);
  expect(wcagContrast("#ffffff", "#000000")).toBeCloseTo(21);
  expect(wcagContrast("#777777", "#777777")).toBe(1);
});
