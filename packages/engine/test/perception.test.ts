import Color from "colorjs.io";
import { expect, test } from "vitest";
import { deficiencies, simulate } from "../src/index.ts";

test.each(deficiencies)("%s vision keeps white and grays", (deficiency) => {
  for (const gray of ["#ffffff", "#777777", "#000000"]) {
    expect(simulate(new Color(gray), deficiency).deltaE2000(new Color(gray))).toBeLessThan(0.5);
  }
});

test.each([
  { deficiency: "protan", a: "#ff0000", b: "#008000" },
  { deficiency: "deutan", a: "#d00000", b: "#5a7f00" },
] as const)("$a and $b, far apart in normal and tritan vision, look alike with $deficiency vision", ({ deficiency, a, b }) => {
  const red = new Color(a);
  const green = new Color(b);
  expect(red.deltaE2000(green)).toBeGreaterThan(50);
  expect(simulate(red, "tritan").deltaE2000(simulate(green, "tritan"))).toBeGreaterThan(40);
  expect(simulate(red, deficiency).deltaE2000(simulate(green, deficiency))).toBeLessThan(10);
});
