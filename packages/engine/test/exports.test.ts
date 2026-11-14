import { expect, test } from "vitest";
import Color from "colorjs.io";
import {
  applyFix,
  categorical,
  contrast,
  definePalette,
  fix,
  neutral,
  parseConfig,
  radixCategories,
  relate,
  semantics,
  toCss,
  toJson,
  toShadcn,
  toTailwind,
  type Config,
} from "../src/index.ts";

const config: Config = {
  palettes: {
    brand: { hue: fix(264), chroma: fix(0.19), lightness: fix(0.55) },
    neutral: neutral.tinted("brand"),
    negative: { hue: fix(25), chroma: relate("brand"), lightness: fix(0.6) },
    chart: categorical(5),
  },
};
const result = definePalette(config);

test("CSS variables: Radix names, light and dark, sRGB with P3 for wide-gamut screens", async () => {
  const css = toCss(result);
  for (const n of [1, 9, 12]) {
    expect(css).toContain(`--brand-${n}: #`);
    expect(css).toContain(`--brand-a${n}: #`);
  }
  expect(css).toContain(":root, .light {");
  expect(css).toContain(".dark {");
  expect(css).toContain("@media (color-gamut: p3)");
  expect(css).toMatch(/--brand-9: color\(display-p3 [\d.]+ [\d.]+ [\d.]+\);/);
  await expect(css).toMatchFileSnapshot("__snapshots__/palette.css");
});

test("Tailwind v4: the variables, a class-based dark variant and theme colors", async () => {
  const css = toTailwind(result);
  expect(css).toContain("@custom-variant dark (&:where(.dark, .dark *));");
  expect(css).toContain("--color-brand-9: var(--brand-9);");
  expect(css).toContain("--color-neutral-a3: var(--neutral-a3);");
  await expect(css).toMatchFileSnapshot("__snapshots__/tailwind.css");
});

test("shadcn/ui: the theme variables from the roles", async () => {
  const css = toShadcn(result);
  const light = css.slice(0, css.indexOf(".dark {"));
  const step = (palette: string, n: number) => result.palettes.find((p) => p.name === palette)!.scales.light!.srgb[n - 1]!.color;
  // The page is the background that the limits are measured against.
  expect(light).toContain("--background: #ffffff;");
  expect(light).toContain(`--ring: ${step("brand", 9)};`);
  expect(light).toContain(`--foreground: ${step("neutral", 12)};`);
  expect(light).toContain(`--primary: ${step("brand", 9)};`);
  expect(light).toContain(`--destructive: ${step("negative", 9)};`);
  expect(light).toContain(`--border: ${step("neutral", 6)};`);
  expect(css).toContain("--color-primary: var(--primary);");
  await expect(css).toMatchFileSnapshot("__snapshots__/shadcn.css");
});

test("shadcn/ui needs the roles it cannot find", () => {
  const plain = definePalette({ palettes: { brand: { color: "#3d63dd" } } });
  expect(() => toShadcn(plain)).toThrow("The shadcn theme needs a destructive palette: add a palette named destructive, negative, danger, error, or name one in the roles");
  expect(() => toShadcn(plain, { destructive: "brand", primary: "brand", neutral: "gray" })).toThrow('names "gray", but there is no such palette');
  expect(() => toShadcn(result, { charts: ["brand", "brand", "brand", "brand", "brand"] })).toThrow("must be 5 different palettes");
  const fewCharts = definePalette({ palettes: { brand: { color: "#3d63dd" }, neutral: neutral.pure(), negative: { color: "#e5484d" } } });
  expect(() => toShadcn(fewCharts)).toThrow("The shadcn theme needs 5 chart palettes and has 0");
});

test("text on a light primary is the dark neutral text in both modes", () => {
  const amber = definePalette({ palettes: { ...config.palettes, brand: { color: "#ffc53d" } } });
  const css = toShadcn(amber);
  const ink = amber.palettes.find((p) => p.name === "neutral")!.scales.light!.srgb[11]!.color;
  const blocks = [css.slice(css.indexOf(":root"), css.indexOf(".dark {")), css.slice(css.indexOf(".dark {"), css.indexOf("@supports"))];
  for (const block of blocks) {
    expect(block).toContain(`--primary-foreground: ${ink};`);
    const solid = /--primary: (#[0-9a-f]{6});/.exec(block)![1]!;
    expect(contrast(new Color(ink), new Color(solid), "wcag")).toBeGreaterThan(contrast(new Color("#ffffff"), new Color(solid), "wcag"));
  }
});

test("a config that is fixed, exported as JSON and loaded again gives the same result", () => {
  const start: Config = {
    categories: { ...radixCategories, solid: { range: [9, 10], main: 9, limits: [{ against: "page", min: 3 }] } },
    palettes: { ...config.palettes, ...semantics.classic(), amber: { color: "#ffc53d" }, orange: { color: "#f76a15" } },
  };
  const { diagnostics } = definePalette(start);
  expect(diagnostics.length).toBeGreaterThan(0);
  const fixed = diagnostics.reduce((c, d) => applyFix(c, d.fix), start);
  const loaded = parseConfig(JSON.parse(toJson(fixed)));
  expect(loaded).toEqual(fixed);
  expect(definePalette(loaded)).toEqual(definePalette(fixed));
});

test("the shadcn charts default to the palettes of a count", () => {
  // Semantics come first in the config, so only the count rule puts the chart palettes first.
  const { chart, ...others } = config.palettes;
  const withSemantics = definePalette({ palettes: { ...semantics.classic(), ...others, chart: chart! } });
  const css = toShadcn(withSemantics);
  const light = css.slice(0, css.indexOf(".dark {"));
  const chart1 = withSemantics.palettes.find((p) => p.name === "chart-1")!;
  expect(light).toContain(`--chart-1: ${chart1.scales.light!.srgb[0]!.color};`);
});
