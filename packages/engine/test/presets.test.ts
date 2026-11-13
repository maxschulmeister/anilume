import { expect, test } from "vitest";
import type { PaletteResult as Result } from "../src/index.ts";

/** The distance diagnostics of a result. */
const near = (result: Result) => result.diagnostics.filter((d) => d.code === "distance");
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

const hues = (result: PaletteResult) => Object.fromEntries(result.palettes.map((p) => [p.name, p.solid.h]));
const inside = (h: number, [from, to]: readonly [number, number]) => h >= from - 1e-9 && h <= to + 1e-9;

test("classic semantics give red, amber, green and blue that are easy to tell apart", () => {
  const result = definePalette({ palettes: { brand, ...semantics.classic() } });
  const h = hues(result);
  expect(inside(h.negative!, [15, 35]) && inside(h.warning!, [65, 95]) && inside(h.positive!, [135, 165]) && inside(h.info!, [230, 265])).toBe(true);
  expect(near(result)).toEqual([]);
});

test("a semantic hue moves away from a brand hue inside its range", () => {
  const result = definePalette({ palettes: { brand: { hue: fix(25), chroma: fix(0.2), lightness: fix(0.6) }, ...semantics.classic() } });
  expect(Math.abs(hues(result).negative! - 25)).toBeGreaterThanOrEqual(9);
});

test("semantics without red and green are orange, yellow, blue and purple, apart with color vision deficiencies too", () => {
  const result = definePalette({ distance: { deficiencies: true }, palettes: semantics.withoutRedGreen() });
  const h = hues(result);
  expect(inside(h.negative!, [35, 55]) && inside(h.warning!, [90, 110]) && inside(h.positive!, [235, 265]) && inside(h.info!, [290, 330])).toBe(true);
  expect(near(result)).toEqual([]);
});

test("a categorical set makes the given number of chart colors with a solid and a text step", () => {
  const result = definePalette({ palettes: { series: categorical(10) } });
  expect(result.palettes).toHaveLength(10);
  expect(result.palettes[0]!.scales.light!.srgb.map((step) => step.category)).toEqual(["solid", "text"]);
  expect(near(result)).toEqual([]);
});

test("10 chart colors stay apart with color vision deficiencies too", () => {
  expect(near(definePalette({ distance: { deficiencies: true }, palettes: { series: categorical(10) } }))).toEqual([]);
});
