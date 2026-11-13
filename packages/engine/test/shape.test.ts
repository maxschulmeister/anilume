import { expect, test } from "vitest";
import { radix12, radixCategories, sampleShape } from "../src/index.ts";

test("radix-12 gives the 12 Radix steps in order, with their categories", () => {
  expect(sampleShape(radix12, radixCategories)).toEqual([
    { category: "background", position: 1 },
    { category: "background", position: 2 },
    { category: "component", position: 3 },
    { category: "component", position: 4 },
    { category: "component", position: 5 },
    { category: "border", position: 6 },
    { category: "border", position: 7 },
    { category: "border", position: 8 },
    { category: "solid", position: 9 },
    { category: "solid", position: 10 },
    { category: "text", position: 11 },
    { category: "text", position: 12 },
  ]);
});

test("a count of 1 gives the main point of the category", () => {
  expect(sampleShape({ solid: 1, text: 1, border: 1 }, radixCategories)).toEqual([
    { category: "border", position: 7 },
    { category: "solid", position: 9 },
    { category: "text", position: 11 },
  ]);
});

test("a higher count spreads the steps evenly across the range", () => {
  const positions = sampleShape({ component: 4 }, radixCategories).map((step) => step.position);
  expect(positions).toEqual([3, expect.closeTo(11 / 3, 9), expect.closeTo(13 / 3, 9), 5]);
});

test("users can define their own categories", () => {
  const categories = { surface: { range: [1, 3], main: 2 }, ink: { range: [11, 12], main: 12 } } as const;
  expect(sampleShape({ surface: 1, ink: 2 }, categories)).toEqual([
    { category: "surface", position: 2 },
    { category: "ink", position: 11 },
    { category: "ink", position: 12 },
  ]);
});

test("an unknown category or a bad count is an error", () => {
  expect(() => sampleShape({ shadow: 1 }, radixCategories)).toThrow('Unknown category "shadow"');
  expect(() => sampleShape({ text: 1.5 }, radixCategories)).toThrow('The count of "text" must be a whole number of 0 or more');
  expect(() => sampleShape({ x: 1 }, { x: { range: [3, 2], main: 3 } })).toThrow(
    'Category "x" must have range start <= main <= range end',
  );
});

test("the first and last steps are exactly at the range ends", () => {
  const positions = sampleShape({ x: 14 }, { x: { range: [0.1, 12], main: 1 } }).map((step) => step.position);
  expect(positions[0]).toBe(0.1);
  expect(positions.at(-1)).toBe(12);
});
