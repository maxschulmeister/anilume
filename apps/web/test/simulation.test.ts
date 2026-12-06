import { deficiencies, simulate } from "@color/engine";
import Color from "colorjs.io";
import { expect, test } from "vitest";
import { clamp } from "../src/lib/hue.ts";
import { simulations, type Simulation } from "../src/lib/simulation.ts";

const colors = ["#ff0000", "#008000", "#3d63dd", "#e5484d", "#ffc53d", "#777777"];

/** What the SVG filter of a simulation makes of a color: its matrix, in the color space of the filter. */
function filtered(id: Simulation, hex: string): Color {
  const { matrix, space } = simulations.find((s) => s.id === id)!.filter!;
  const rgb = new Color(hex).to(space === "linearRGB" ? "srgb-linear" : "srgb").coords.map((v) => v ?? 0);
  const out = [0, 1, 2].map((row) => {
    const r = matrix.slice(row * 5, row * 5 + 5);
    return clamp(r[0]! * rgb[0]! + r[1]! * rgb[1]! + r[2]! * rgb[2]! + r[4]!, 0, 1);
  });
  return new Color(space === "linearRGB" ? "srgb-linear" : "srgb", out as [number, number, number]);
}

test("the menu has the simulations of the browsers, None first", () => {
  expect(simulations.map((s) => s.label)).toEqual([
    "None",
    "Protanopia (no red)",
    "Deuteranopia (no green)",
    "Tritanopia (no blue)",
    "Achromatopsia (no color)",
    "Contrast loss",
  ]);
  expect(simulations[0]!.filter).toBeUndefined();
});

test.each(deficiencies)("the %s filter shows the colors as the engine measures them", (deficiency) => {
  for (const hex of colors) {
    expect(filtered(deficiency, hex).deltaE2000(simulate(new Color(hex), deficiency))).toBeLessThan(0.5);
  }
});

test("achromatopsia shows grays with the same luminance, so the contrast stays", () => {
  for (const hex of colors) {
    const gray = filtered("achromatopsia", hex);
    expect(gray.to("oklch").c).toBeLessThan(0.001);
    expect(gray.luminance).toBeCloseTo(new Color(hex).luminance, 3);
  }
});

test("contrast loss moves white and black toward the middle", () => {
  expect(filtered("contrast", "#ffffff").to("srgb").toString({ format: "hex" })).toBe("#bfbfbf");
  expect(filtered("contrast", "#000000").to("srgb").toString({ format: "hex" })).toBe("#404040");
});
