import Color from "colorjs.io";
import { expect, test } from "vitest";
import { contrast } from "../src/index.ts";

test("WCAG 2 gives the contrast ratio, the same in both directions", () => {
  expect(contrast(new Color("#000000"), new Color("#ffffff"), "wcag")).toBeCloseTo(21, 6);
  expect(contrast(new Color("#ffffff"), new Color("#777777"), "wcag")).toBeCloseTo(4.48, 2);
});

test("APCA gives the absolute lightness contrast of text on a background", () => {
  // #777 text on white is Lc 71.1; white text on #777 is Lc -76.6.
  expect(contrast(new Color("#777777"), new Color("#ffffff"), "apca")).toBeCloseTo(71.1, 1);
  expect(contrast(new Color("#ffffff"), new Color("#777777"), "apca")).toBeCloseTo(76.6, 1);
});
