import { definePalette, type Config, type Diagnostic, type Fix } from "@color/engine";
import { expect, test } from "vitest";
import { defaultConfig } from "../src/lib/defaults.ts";
import { addPalette, setOverride, setTextContrast, toColor } from "../src/lib/edits.ts";
import { fixLabel, issueMessage, issueTitle, splitIssues, stepIssues } from "../src/lib/issues.ts";

const withBrand = (color: string): Config => ({ ...defaultConfig, palettes: { ...defaultConfig.palettes, brand: { color } } });
/** A step set by hand with low contrast, and the text target AAA: one problem and notes. */
const lowContrast = setOverride(setTextContrast(withBrand("#7ce2fe"), "aaa"), "brand", "light", 11, "#aaaaaa");
const similar = (() => {
  const { config } = addPalette(defaultConfig, "accent");
  return toColor(config, "accent", "#4063d8");
})();

test("low contrast, step order and similar colors are problems; an adjusted step is a note", () => {
  const { problems, notes } = splitIssues(definePalette(lowContrast).diagnostics);
  expect(problems.map((d) => d.code)).toEqual(["contrast"]);
  expect(notes.length).toBeGreaterThan(0);
  expect(notes.every((d) => d.code === "adjusted")).toBe(true);
  expect(splitIssues(definePalette(similar).diagnostics).problems.map((d) => d.code)).toEqual(["distance"]);
  expect(splitIssues(definePalette(defaultConfig).diagnostics)).toEqual({ problems: [], notes: [] });
});

test("each kind of issue has a title in the words of a designer", () => {
  const titles = (["contrast", "adjusted", "order", "distance"] as const).map(issueTitle);
  expect(titles).toEqual(["Low contrast", "Adjusted for contrast", "Step order", "Colors too similar"]);
});

test("a fix has a label in the words of a designer", () => {
  const labels = (config: Config) => definePalette(config).diagnostics.map((d) => fixLabel(d.fix));
  expect(labels(lowContrast)).toContain("Reset step 11");
  expect(labels(lowContrast)).toContain("Lower the text contrast target to 4.5");
  expect(labels(similar)).toEqual(["Make the hue of accent auto"]);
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

test("the message of an issue uses the words of a designer and leaves out the place", () => {
  const messages = definePalette(lowContrast).diagnostics.map(issueMessage);
  expect(messages[0]).toBe("Contrast 2.32, target WCAG 7 against the background. The step is set by hand.");
  expect(messages[1]).toMatch(/^Moved from #[0-9a-f]{6} to reach WCAG 7 against the background\.$/);
  expect(issueMessage(definePalette(similar).diagnostics[0]!)).toBe("brand and accent are hard to tell apart: difference 0.6, minimum 10.");
});

test("the issues of one step are found by color, mode and step", () => {
  const diagnostics = definePalette(lowContrast).diagnostics;
  expect(stepIssues(diagnostics, "brand", "light", 11).map((d) => d.code)).toEqual(["contrast"]);
  expect(stepIssues(diagnostics, "brand", "dark", 11)).toEqual([]);
  expect(stepIssues(diagnostics, "neutral", "light", 11).map((d) => d.code)).toEqual(["adjusted"]);
  const moved = { code: "adjusted", palettes: ["brand"], mode: "light", step: 11, moved: [12] } as unknown as Diagnostic;
  expect(stepIssues([moved], "brand", "light", 12)).toEqual([moved]);
});
