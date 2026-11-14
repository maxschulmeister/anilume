import { categorical, fix, neutral, radixCategories, relate, semantics, spread, type Config } from "@color/engine";
import { expect, test } from "vitest";
import { defaultConfig } from "../src/lib/defaults.ts";
import { addCategory, moveCategory, renameCategory, setSteps } from "../src/lib/edits.ts";
import { colorSource, groupLabel, legend, list, ruleChoice, sharedSteps, sourceHint } from "../src/lib/labels.ts";

test("a rule is exact, follows a color, or is automatic", () => {
  expect(ruleChoice(fix(10))).toBe("exact");
  expect(ruleChoice(relate("brand"))).toBe("follow");
  expect(ruleChoice(spread())).toBe("auto");
  expect(ruleChoice(undefined)).toBe("auto");
});

test("the color control tells where a color comes from", () => {
  expect(colorSource({ color: "#3d63dd" })).toEqual({ kind: "exact" });
  expect(colorSource({ hue: fix(250), chroma: fix(0.1), lightness: fix(0.6) })).toEqual({ kind: "exact" });
  expect(colorSource(neutral.tinted("brand"))).toEqual({ kind: "follow", palette: "brand" });
  expect(colorSource(neutral.harmonic("accent"))).toEqual({ kind: "follow", palette: "accent" });
  expect(colorSource({ hue: spread(), chroma: relate("brand") })).toEqual({ kind: "follow", palette: "brand" });
  expect(colorSource(semantics.classic().negative)).toEqual({ kind: "auto" });
  expect(colorSource(categorical(5))).toEqual({ kind: "auto" });
  expect(colorSource(neutral.pure())).toEqual({ kind: "auto" });
});

test("the groups of steps have the names of a designer", () => {
  expect(Object.keys(radixCategories).map(groupLabel)).toEqual(["Backgrounds", "Components", "Borders", "Solid", "Text"]);
  expect(groupLabel("hover")).toBe("hover");
});

test("the legend has each group of the shared steps, in step order", () => {
  expect(legend(defaultConfig)).toEqual([
    { category: "background", label: "Backgrounds", steps: 2 },
    { category: "component", label: "Components", steps: 3 },
    { category: "border", label: "Borders", steps: 3 },
    { category: "solid", label: "Solid", steps: 2 },
    { category: "text", label: "Text", steps: 2 },
  ]);
});

test("the legend shows a custom group with its own name, and no group without steps", () => {
  let config: Config = moveCategory(addCategory(defaultConfig, "hover"), "hover", "end", 1);
  config = renameCategory(config, "border", "lines");
  config = setSteps(config, "background", 0);
  expect(legend(config).map(({ label, steps }) => `${label} ${steps}`)).toEqual(["hover 1", "Components 3", "lines 3", "Solid 2", "Text 2"]);
});

test("the shared steps are in step order; a group without steps or without a category has none", () => {
  expect(sharedSteps(defaultConfig).map((step) => step.category)).toEqual([
    ...["background", "background"],
    ...["component", "component", "component"],
    ...["border", "border", "border"],
    ...["solid", "solid", "text", "text"],
  ]);
  const none = { ...defaultConfig, shape: { background: 0, component: 0, border: 0, solid: 0, text: 0, gone: 3 } };
  expect(sharedSteps(none)).toEqual([]);
  expect(legend(none)).toEqual([]);
});

test("a list of names has commas and a last 'and'", () => {
  expect(list([])).toBe("");
  expect(list(["a"])).toBe("a");
  expect(list([3, 4])).toBe("3 and 4");
  expect(list(["a", "b", "c"])).toBe("a, b and c");
});

test("the color control tells how the app selects a color that is not exact", () => {
  expect(sourceHint(semantics.classic().negative)).toBe("The app selects a hue that is far from your other colors.");
  expect(sourceHint(categorical(5))).toBe("The app selects a hue that is far from your other colors.");
  expect(sourceHint(neutral.pure())).toBe("The app selects the steps of this color.");
  expect(sourceHint(neutral.tinted("brand"))).toBe("The app makes it from brand.");
  expect(sourceHint({ color: "#3d63dd" })).toBeUndefined();
});
