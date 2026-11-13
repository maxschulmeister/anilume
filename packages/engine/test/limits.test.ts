import Color from "colorjs.io";
import { expect, test } from "vitest";
import { contrast, createScale, fitBase, type Categories, type ReferenceBase } from "../src/index.ts";

// Five gray steps; step 3 is the solid step.
const base: ReferenceBase = {
  name: "grays",
  solid: { step: 2, follow: [] },
  background: { light: "#ffffff" },
  scales: [
    { name: "g", kind: "gray", light: ["oklch(0.95 0 0)", "oklch(0.85 0 0)", "oklch(0.6 0 0)", "oklch(0.4 0 0)", "oklch(0.2 0 0)"] },
  ],
};
const fit = fitBase(base);
const context = { mode: "light", background: "#ffffff", gamut: "srgb" } as const;
const make = (categories: Categories, options: { solid?: string; adjustSolid?: boolean; overrides?: Record<string, string> } = {}) =>
  createScale(fit, {
    solid: options.solid ?? "oklch(0.6 0 0)",
    kind: "gray",
    shape: Object.fromEntries(Object.keys(categories).map((name) => [name, Math.round(categories[name]!.range[1] - categories[name]!.range[0]) + 1])),
    categories,
    context,
    ...(options.adjustSolid === undefined ? {} : { adjustSolid: options.adjustSolid }),
    ...(options.overrides === undefined ? {} : { overrides: options.overrides }),
  });
const onWhite = (color: string) => contrast(new Color(color), new Color("#ffffff"), "wcag");

const plain = {
  surface: { range: [1, 2], main: 1 },
  solid: { range: [3, 3], main: 3 },
  text: { range: [4, 5], main: 4 },
} as const satisfies Categories;

test("each step has its contrast to the background in both models, and comes from the ladder", () => {
  const { steps, issues } = make(plain);
  expect(steps[3]!.contrast.wcag).toBeCloseTo(onWhite(steps[3]!.color), 9);
  expect(steps[3]!.contrast.apca).toBeCloseTo(contrast(new Color(steps[3]!.color), new Color("#ffffff"), "apca"), 9);
  expect(steps.map((step) => step.source)).toEqual(["ladder", "ladder", "ladder", "ladder", "ladder"]);
  expect(issues).toEqual([]);
});

test("a step below its limit moves by the smallest change that passes", () => {
  const ladder = make(plain).steps[3]!;
  const { steps, issues } = make({ ...plain, text: { ...plain.text, limits: [{ against: "background", min: 12 }] } });
  expect(onWhite(ladder.color)).toBeLessThan(12);
  expect(steps[3]!.source).toBe("adjusted");
  expect(steps[3]!.contrast.wcag).toBeGreaterThanOrEqual(12);
  // One 8-bit step darker would still pass if the change were not the smallest.
  expect(steps[3]!.contrast.wcag).toBeLessThan(12.5);
  expect(issues).toEqual([
    expect.objectContaining({ code: "adjusted", step: 4, cause: "contrast", from: ladder.color, achieved: [expect.closeTo(onWhite(ladder.color), 6)] }),
  ]);
});

test("an APCA limit works the same way", () => {
  const { steps } = make({ ...plain, text: { ...plain.text, limits: [{ against: "background", min: 95, model: "apca" }] } });
  expect(steps[3]!.contrast.apca).toBeGreaterThanOrEqual(95);
  expect(steps[3]!.contrast.apca).toBeLessThan(97);
});

test("a limit can be against the steps of another category", () => {
  const { steps } = make({ ...plain, text: { ...plain.text, limits: [{ against: "surface", min: 12 }] } });
  for (const surface of steps.slice(0, 2)) {
    expect(contrast(new Color(steps[3]!.color), new Color(surface.color), "wcag")).toBeGreaterThanOrEqual(12);
  }
});

test("the input solid stays by default and is reported; with adjustSolid it moves", () => {
  const limited = { ...plain, solid: { ...plain.solid, limits: [{ against: "background", min: 7 }] } } as const;
  const kept = make(limited);
  expect(kept.steps[2]!.source).toBe("ladder");
  expect(kept.issues).toEqual([expect.objectContaining({ code: "contrast", step: 3, reason: "input" })]);
  const adjusted = make(limited, { adjustSolid: true });
  expect(adjusted.steps[2]!.contrast.wcag).toBeGreaterThanOrEqual(7);
  expect(adjusted.issues).toEqual([expect.objectContaining({ code: "adjusted", step: 3, cause: "contrast" })]);
});

test("a manual override stays as given and is reported when it fails a limit", () => {
  const limited = { ...plain, text: { ...plain.text, limits: [{ against: "background", min: 4.5 }] } } as const;
  const { steps, issues } = make(limited, { overrides: { "4": "#999999" } });
  expect(steps[3]).toMatchObject({ color: "#999999", source: "override" });
  expect(issues).toEqual([expect.objectContaining({ code: "contrast", step: 4, reason: "override" })]);
});

test("a limit that no lightness can reach is reported", () => {
  const { issues } = make({ ...plain, text: { ...plain.text, limits: [{ against: "background", min: 22 }] } });
  expect(issues).toEqual([
    expect.objectContaining({ code: "contrast", step: 4, reason: "unreachable" }),
    expect.objectContaining({ code: "contrast", step: 5, reason: "unreachable" }),
  ]);
});

test("a step that a correction passes moves too, so the steps keep their order", () => {
  const split = { ...plain, text: { range: [4, 4], main: 4, limits: [{ against: "background", min: 19.5 }] }, ink: { range: [5, 5], main: 5 } } as const;
  const { steps, issues } = make(split);
  expect(steps[4]!.oklch[0]).toBeLessThanOrEqual(steps[3]!.oklch[0]);
  expect(issues).toContainEqual(expect.objectContaining({ code: "adjusted", step: 5, cause: "order" }));
});

test("a limit against a category on the far side moves the step the other way", () => {
  // The text steps are dark, so the surface steps must get lighter to reach 8 against them.
  const { steps, issues } = make({ ...plain, surface: { ...plain.surface, limits: [{ against: "text", min: 8 }] } });
  expect(issues.filter((issue) => issue.code === "contrast")).toEqual([]);
  expect(steps[1]!.oklch[0]).toBeGreaterThan(make(plain).steps[1]!.oklch[0]);
});

test("the steps after an override follow its lightness", () => {
  const { steps, issues } = make(plain, { overrides: { "4": "#000000" } });
  expect(steps[4]!.oklch[0]).toBeLessThanOrEqual(steps[3]!.oklch[0]);
  expect(issues).toContainEqual(expect.objectContaining({ code: "adjusted", step: 5, cause: "order" }));
});

test("when the solid step moves, the other solid steps keep their gap to it", () => {
  const categories = {
    surface: { range: [1, 2], main: 1 },
    solid: { range: [3, 4], main: 3, limits: [{ against: "background", min: 7 }] },
    text: { range: [5, 5], main: 5 },
  } as const satisfies Categories;
  const ladder = make(categories).steps;
  const { steps } = make(categories, { adjustSolid: true });
  const gap = (s: typeof steps) => s[3]!.oklch[0] - s[2]!.oklch[0];
  expect(gap(steps)).toBeCloseTo(gap(ladder), 2);
  expect(steps[2]!.contrast.wcag).toBeGreaterThanOrEqual(7);
});

test("wrong limits and overrides are errors", () => {
  expect(() => make({ ...plain, text: { ...plain.text, limits: [{ against: "text", min: 2 }] } })).toThrow("against its own category");
  expect(() => make({ ...plain, text: { ...plain.text, limits: [{ against: "border", min: 2 }] } })).toThrow('unknown category "border"');
  expect(() => make({ ...plain, text: { ...plain.text, limits: [{ against: "background", min: 2, model: "x" as never }] } })).toThrow(
    'unknown model "x"',
  );
  expect(() => make(plain, { overrides: { "9": "#000000" } })).toThrow('Override "9" is not a step number from 1 to 5');
});
