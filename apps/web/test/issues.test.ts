import { definePalette, fix, radixCategories, type Config, type Diagnostic, type Fix } from "@color/engine";
import { expect, test } from "vitest";
import { defaultConfig } from "../src/lib/defaults.ts";
import { addPalette, setOverride, setTextContrast, toColor } from "../src/lib/edits.ts";
import { fixLabel, issueItems, issueMessage, splitIssues, stepIssues } from "../src/lib/issues.ts";

const withBrand = (color: string): Config => ({ ...defaultConfig, palettes: { ...defaultConfig.palettes, brand: { color } } });
/** A step set by hand with low contrast, and the text target AAA: one problem and notes. */
const lowContrast = setOverride(setTextContrast(withBrand("#7ce2fe"), "aaa"), "brand", "light", 11, "#aaaaaa");
const similar = (() => {
  const { config } = addPalette(defaultConfig, "accent");
  return toColor(config, "accent", "#4063d8");
})();
/** Three colors that are near each other: three pairs. */
const threeSimilar: Config = { ...similar, palettes: { ...similar.palettes, sky: { color: "#3f65da" } } };

const diagnostics = (config: Config) => definePalette(config).diagnostics;
const messages = (config: Config, code: Diagnostic["code"]) => diagnostics(config).filter((d) => d.code === code).map(issueMessage);
const solidTarget = (target: object): Config => ({
  categories: { ...radixCategories, solid: { ...radixCategories.solid!, limits: [target as never] } },
  palettes: { brand: { color: "#7ce2fe" } },
});

test("low contrast, step order and similar colors are problems; an adjusted step is a note", () => {
  const { problems, notes } = splitIssues(diagnostics(lowContrast));
  expect(problems.map((d) => d.code)).toEqual(["contrast"]);
  expect(notes.length).toBeGreaterThan(0);
  expect(notes.every((d) => d.code === "adjusted")).toBe(true);
  expect(splitIssues(diagnostics(similar)).problems.map((d) => d.code)).toEqual(["distance"]);
  expect(splitIssues(diagnostics(defaultConfig))).toEqual({ problems: [], notes: [] });
});

test("colors too similar are one item with each pair and each different fix", () => {
  const { problems } = splitIssues(diagnostics(threeSimilar));
  const pairs = problems.filter((d) => d.code === "distance");
  expect(pairs.length).toBe(3);
  const items = issueItems(problems);
  expect(items.filter((item) => item.code === "distance")).toHaveLength(1);
  const [item] = items;
  expect(item!.diagnostics).toEqual(pairs);
  const labels = item!.fixes.map(fixLabel);
  expect(new Set(labels).size).toBe(labels.length);
  expect(new Set(pairs.map((d) => fixLabel(d.fix)))).toEqual(new Set(labels));
});

test("each other problem is one item with its fix", () => {
  const { problems } = splitIssues(diagnostics(lowContrast));
  expect(issueItems(problems)).toEqual(problems.map((d) => ({ code: d.code, diagnostics: [d], fixes: [d.fix] })));
  expect(issueItems([])).toEqual([]);
});

test("a fix has a label in the words of a designer", () => {
  const labels = (config: Config) => diagnostics(config).map((d) => fixLabel(d.fix));
  expect(labels(lowContrast)).toContain("Reset step 11");
  expect(labels(lowContrast).some((label) => /^Lower the text contrast target to \d+(\.\d+)?$/.test(label))).toBe(true);
  expect(labels(similar)).toEqual(["Make the hue of accent auto"]);
  // The app chose the color of info, so the fix changes info, not the accent that the user gave.
  const purple: Config = { distance: { deficiencies: true }, palettes: { accent: { color: "#7c3aed" }, info: { hue: { rule: "spread", range: [290, 330] } } } };
  expect(labels(purple)).toEqual(["Vary the lightness of info"]);
});

test("a fix with more parts has each part in one label", () => {
  const fix = (patches: Fix["patches"]): Fix => ({ label: "engine label", patches });
  expect(fixLabel(fix([{ path: ["palettes", "brand", "adjust"], value: true }]))).toBe("Adjust brand for contrast");
  expect(fixLabel(fix([{ path: ["distance", "minimum"], value: 7 }]))).toBe("Lower the minimum difference to 7");
  expect(
    fixLabel(
      fix([
        { path: ["palettes", "brand", "overrides", "light", "3"], value: undefined },
        { path: ["palettes", "brand", "overrides", "light", "4"], value: undefined },
        { path: ["categories", "text", "limits", "0", "min"], value: 4.2 },
        { path: ["categories", "border", "limits", "0", "min"], value: 2.5 },
      ]),
    ),
  ).toBe("Reset steps 3 and 4 and lower the contrast targets of text to 4.2 and borders to 2.5");
  expect(fixLabel(fix([{ path: ["shape"], value: {} }]))).toBe("engine label");
});

const number = String.raw`\d+(\.\d+)?`;
const hex = "#[0-9a-f]{6}";
const pattern = (text: string) => new RegExp(`^${text.replaceAll("NUMBER", number).replaceAll("HEX", hex)}$`);

test("low contrast says the contrast, the target and why, for each reason", () => {
  // The color is exact.
  expect(messages(solidTarget({ against: "page", min: 7 }), "contrast")).toContainEqual(
    expect.stringMatching(pattern(String.raw`Contrast NUMBER, target WCAG 7 against the background\. The color is exact\.`)),
  );
  // The step is set by hand.
  expect(messages(lowContrast, "contrast")).toEqual([
    expect.stringMatching(pattern(String.raw`Contrast NUMBER, target WCAG 7 against the background\. The step is set by hand\.`)),
  ]);
  // No color reaches the target.
  const unreachable: Config = { categories: { ...radixCategories, text: { ...radixCategories.text!, limits: [{ against: "page", min: 22 }] } }, palettes: { brand: { color: "#3d63dd" } } };
  expect(messages(unreachable, "contrast")).toContainEqual(
    expect.stringMatching(pattern(String.raw`Contrast NUMBER, target WCAG 22 against the background\. No color reaches it\.`)),
  );
  // An APCA target against a group of steps.
  const apca: Config = {
    categories: { ...radixCategories, solid: { range: [9, 10], main: 9, limits: [{ against: "border", min: 60, model: "apca" }] } },
    palettes: { jade: { color: "#29a383" } },
  };
  expect(messages(apca, "contrast")).toContainEqual(
    expect.stringMatching(pattern(String.raw`Contrast NUMBER, target APCA 60 against borders\. The color is exact\.`)),
  );
});

test("a note says from which color the step moved, and why", () => {
  expect(messages(solidTarget({ against: "page", min: 7 }), "adjusted")).toContainEqual(
    expect.stringMatching(pattern(String.raw`Moved from HEX to reach WCAG 7 against the background\.`)),
  );
  // With the steps that moved with it.
  expect(messages({ ...solidTarget({ against: "page", min: 7 }), palettes: { brand: { color: "#7ce2fe", adjust: true } } }, "adjusted")).toContainEqual(
    expect.stringMatching(pattern(String.raw`Moved from HEX to reach WCAG 7 against the background\. Step 10 moved with it\.`)),
  );
  // Held by the target of another group.
  const held: Config = {
    categories: { ...radixCategories, background: { range: [1, 2], main: 1, limits: [{ against: "border", min: 5 }] } },
    palettes: { p: { color: "#868e87" } },
  };
  expect(messages(held, "adjusted")).toContainEqual(
    expect.stringMatching(pattern(String.raw`Moved from HEX: other steps need it there for WCAG 5 against borders \(a target of backgrounds\)\.`)),
  );
  // The order after a step that is set by hand.
  const after = setOverride({ palettes: { brand: { color: "#3d63dd" } } }, "brand", "light", 4, "#000000");
  expect(messages(after, "adjusted")).toContainEqual(
    expect.stringMatching(pattern(String.raw`Moved from HEX to keep the order after step 4, the step set by hand\.`)),
  );
});

test("step order and similar colors have a message in the words of a designer", () => {
  const order: Config = {
    categories: {
      ...radixCategories,
      border: { range: [6, 8], main: 7, limits: [{ against: "page", min: 19.5 }] },
      text: { range: [11, 12], main: 11, limits: [{ against: "border", min: 4.5 }] },
    },
    palettes: { gray: { hue: fix(0), chroma: fix(0) } },
  };
  expect(messages(order, "order")).toContainEqual(
    expect.stringMatching(pattern(String.raw`Stays nearer to the background than step \d+, because its contrast targets do not pass there\.`)),
  );
  expect(messages(similar, "distance")).toEqual([expect.stringMatching(pattern(String.raw`brand and accent are hard to tell apart: difference NUMBER, minimum 10\.`))]);
});

test("no message has a word of the engine", () => {
  const configs = [lowContrast, similar, solidTarget({ against: "page", min: 7 }), setOverride({ palettes: { brand: { color: "#3d63dd" } } }, "brand", "light", 4, "#000000")];
  for (const message of configs.flatMap((config) => diagnostics(config).map(issueMessage))) {
    expect(message).not.toMatch(/override|limit|palette|ladder|spread|relate|category|strict|chroma|solid step|page|Lc|"/);
  }
});

test("the issues of one step are found by color, mode and step", () => {
  const all = diagnostics(lowContrast);
  expect(stepIssues(all, "brand", "light", 11, false).map((d) => d.code)).toEqual(["contrast"]);
  expect(stepIssues(all, "brand", "dark", 11, false)).toEqual([]);
  expect(stepIssues(all, "neutral", "light", 11, false).map((d) => d.code)).toEqual(["adjusted"]);
  // Step 10 moves with the adjusted step 9, and has its issue.
  const adjusted = diagnostics({ ...solidTarget({ against: "page", min: 7 }), palettes: { brand: { color: "#7ce2fe", adjust: true } } });
  expect(stepIssues(adjusted, "brand", "light", 10, false)).toEqual(adjusted.filter((d) => d.mode === "light" && d.step === 9 && d.moved?.includes(10)));
  expect(stepIssues(adjusted, "brand", "light", 10, false)).toHaveLength(1);
});

test("similar colors are issues of the main step of each color, in each mode", () => {
  const all = diagnostics(similar);
  expect(stepIssues(all, "accent", "light", 9, true).map((d) => d.code)).toEqual(["distance"]);
  expect(stepIssues(all, "brand", "dark", 9, true).map((d) => d.code)).toEqual(["distance"]);
  expect(stepIssues(all, "brand", "light", 8, false)).toEqual([]);
  expect(stepIssues(all, "neutral", "light", 9, true)).toEqual([]);
});
