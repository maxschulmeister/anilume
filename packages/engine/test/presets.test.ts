import { expect, test } from "vitest";
import { categorical, definePalette, fix, neutral, semantics, type PaletteResult } from "../src/index.ts";

const brand = { hue: fix(264), chroma: fix(0.2), lightness: fix(0.55) };
const solid = (result: PaletteResult, name: string) => result.palettes.find((p) => p.name === name)!.solid;

test("a pure neutral has no chroma", () => {
  const result = definePalette({ palettes: { brand, neutral: neutral.pure() } });
  expect(solid(result, "neutral").c).toBe(0);
  expect(result.palettes[1]!.kind).toBe("gray");
});

test("a tinted neutral has a small fixed chroma in the hue of a palette", () => {
  const result = definePalette({ palettes: { brand, neutral: neutral.tinted("brand") } });
  expect(solid(result, "neutral")).toMatchObject({ h: 264, c: 0.012 });
});

test("a harmonic neutral has a tint that grows with the chroma of a palette", () => {
  const result = definePalette({ palettes: { brand, neutral: neutral.harmonic("brand") } });
  expect(solid(result, "neutral").h).toBe(264);
  expect(solid(result, "neutral").c).toBeCloseTo(0.02, 9);
});

test("classic semantics give red, amber, green and blue that are easy to tell apart", () => {
  const result = definePalette({ palettes: { brand, ...semantics.classic() } });
  const hues = Object.fromEntries(result.palettes.map((p) => [p.name, p.solid.h]));
  expect(hues.negative).toBeGreaterThanOrEqual(15);
  expect(hues.negative).toBeLessThanOrEqual(35);
  expect(hues.positive).toBeGreaterThanOrEqual(135);
  expect(hues.positive).toBeLessThanOrEqual(165);
  expect(result.warnings).toEqual([]);
});

test("semantics without red and green are easy to tell apart with color vision deficiencies too", () => {
  const result = definePalette({ spread: { deficiencies: true }, palettes: semantics.withoutRedGreen() });
  expect(result.palettes.map((p) => p.name)).toEqual(["negative", "warning", "positive", "info"]);
  expect(result.warnings).toEqual([]);
});

test("a categorical set makes the given number of chart colors with a solid and a text step", () => {
  const result = definePalette({ palettes: { series: categorical(10) } });
  expect(result.palettes).toHaveLength(10);
  expect(result.palettes[0]!.scales.light.srgb.map((step) => step.category)).toEqual(["solid", "text"]);
  expect(result.warnings).toEqual([]);
});
