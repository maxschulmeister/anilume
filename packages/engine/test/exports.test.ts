import { expect, test } from "vitest";
import { definePalette, fix, neutral, parseConfig, relate, semantics, toCss, toJson, toShadcn, toTailwind, type Config } from "../src/index.ts";

const config: Config = {
  palettes: {
    brand: { hue: fix(264), chroma: fix(0.19), lightness: fix(0.55) },
    neutral: neutral.tinted("brand"),
    negative: { hue: fix(25), chroma: relate("brand"), lightness: fix(0.6) },
  },
};
const result = definePalette(config);

test("CSS variables: Radix names, light and dark, sRGB with P3 for wide-gamut screens", async () => {
  const css = toCss(result);
  for (const n of [1, 9, 12]) {
    expect(css).toContain(`--brand-${n}: #`);
    expect(css).toContain(`--brand-a${n}: #`);
  }
  expect(css).toContain(":root, .light, .light-theme {");
  expect(css).toContain(".dark, .dark-theme {");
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
  const light = css.slice(0, css.indexOf(".dark, .dark-theme {"));
  const step = (palette: string, n: number) => result.palettes.find((p) => p.name === palette)!.scales.light!.srgb[n - 1]!.color;
  expect(light).toContain(`--background: ${step("neutral", 1)};`);
  expect(light).toContain(`--foreground: ${step("neutral", 12)};`);
  expect(light).toContain(`--primary: ${step("brand", 9)};`);
  expect(light).toContain(`--destructive: ${step("negative", 9)};`);
  expect(light).toContain(`--border: ${step("neutral", 6)};`);
  expect(css).toContain("--color-primary: var(--primary);");
  await expect(css).toMatchFileSnapshot("__snapshots__/shadcn.css");
});

test("shadcn/ui needs the roles it cannot find", () => {
  const plain = definePalette({ palettes: { brand: { color: "#3d63dd" } } });
  expect(() => toShadcn(plain)).toThrow("The shadcn theme needs a destructive palette; name one in the roles");
  expect(() => toShadcn(plain, { destructive: "brand", primary: "brand", neutral: "gray" })).toThrow('there is no palette "gray"');
});

test("a config that is exported as JSON and loaded again gives the same result", () => {
  const full: Config = { ...config, palettes: { ...config.palettes, ...semantics.classic(), series: { count: 3, hue: { rule: "spread" } } } };
  const loaded = parseConfig(JSON.parse(toJson(full)));
  expect(loaded).toEqual(full);
  expect(definePalette(loaded)).toEqual(definePalette(full));
});
