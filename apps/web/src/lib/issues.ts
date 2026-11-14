import type { Diagnostic, Fix, Mode } from "@color/engine";
import { groupLabel } from "./labels.ts";

// The diagnostics of the engine as issues for a designer: problems, notes, and labels in the words of the app.

const titles: Record<Diagnostic["code"], string> = {
  contrast: "Low contrast",
  adjusted: "Adjusted for contrast",
  order: "Step order",
  distance: "Colors too similar",
};

export const issueTitle = (code: Diagnostic["code"]): string => titles[code];

/** A problem needs a change. A note tells that the engine adjusted a step, and the colors pass. */
export const isProblem = (diagnostic: Diagnostic): boolean => diagnostic.code !== "adjusted";

export function splitIssues(diagnostics: readonly Diagnostic[]): { problems: Diagnostic[]; notes: Diagnostic[] } {
  return { problems: diagnostics.filter(isProblem), notes: diagnostics.filter((d) => !isProblem(d)) };
}

/** The issues of one step: the step itself, or a step that moved with it. */
export function stepIssues(diagnostics: readonly Diagnostic[], palette: string, mode: Mode, step: number): Diagnostic[] {
  return diagnostics.filter((d) => d.palettes.includes(palette) && d.mode === mode && (d.step === step || d.moved?.includes(step)));
}

/** "3", "3 and 4", "3, 4 and 5". */
const list = (items: readonly (string | number)[]) => (items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`);
const lower = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);
const groupName = (category: string) => lower(groupLabel(category));

/** The label of a fix, made from its patches. A patch that the app does not know gives the label of the engine. */
export function fixLabel(fix: Fix): string {
  const parts: string[] = [];
  const steps: string[] = [];
  const targets: string[] = [];
  for (const { path, value } of fix.patches) {
    const [root, name, key] = path;
    if (root === "palettes" && key === "overrides" && value === undefined && path.length === 5) steps.push(path[4]!);
    else if (root === "categories" && key === "limits" && path[4] === "min") targets.push(`${groupName(name!)} to ${value}`);
    else if (root === "palettes" && key === "adjust" && value === true) parts.push(`Adjust ${name} for contrast`);
    else if (root === "palettes" && (key === "hue" || (key === undefined && path.length === 2))) parts.push(`Make the hue of ${name} auto`);
    else if (root === "distance" && name === "minimum") parts.push(`Lower the minimum difference to ${value}`);
    else return fix.label;
  }
  if (targets.length === 1) parts.unshift(`Lower the ${targets[0]!.replace(" to ", " contrast target to ")}`);
  if (targets.length > 1) parts.unshift(`Lower the contrast targets of ${list(targets)}`);
  if (steps.length > 0) parts.unshift(`Reset ${steps.length === 1 ? "step" : "steps"} ${list(steps)}`);
  return parts.map((part, i) => (i === 0 ? part : lower(part))).join(" and ");
}

const reasons: Record<string, string> = {
  "the input color stays": "The color is exact.",
  "the step is a manual override": "The step is set by hand.",
  "no lightness reaches it": "No lightness reaches it.",
};

/** The message of the engine without the place (the app shows it apart), in the words of the app. */
export function issueMessage(diagnostic: Diagnostic): string {
  let text = diagnostic.message.replace(/^"[^"]+" step \d+ \([^)]*\) /, "");
  const contrast = /^has (.+): ([^:]+)\.$/.exec(text);
  if (contrast) text = `Contrast ${contrast[1]!.replace(/([\d.]+) for /g, "$1, target ")}. ${reasons[contrast[2]!] ?? `${contrast[2]}.`}`;
  // A color name in quotes stays as it is.
  text = (text.charAt(0).toUpperCase() + text.slice(1))
    .replaceAll("the page background", "the background")
    .replaceAll("its limits", "its contrast targets")
    .replace(/"([^"]+)"/g, "$1")
    .replace(/: distance /, ": difference ");
  return text;
}
