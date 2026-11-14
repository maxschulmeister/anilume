import type { Diagnostic, Fix, Mode } from "@color/engine";
import { groupLabel, list } from "./labels.ts";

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

/** One item of the list of problems. Colors too similar are one item for all pairs. */
export interface IssueItem {
  readonly code: Diagnostic["code"];
  readonly diagnostics: readonly Diagnostic[];
  /** Each different fix of the diagnostics. */
  readonly fixes: readonly Fix[];
}

/** The items of the list of problems. The item of similar colors is at the place of the first pair. */
export function issueItems(problems: readonly Diagnostic[]): IssueItem[] {
  const pairs = problems.filter((d) => d.code === "distance");
  const fixes = [...new Map(pairs.map((d) => [JSON.stringify(d.fix.patches), d.fix])).values()];
  return problems.flatMap((d): IssueItem[] => {
    if (d.code !== "distance") return [{ code: d.code, diagnostics: [d], fixes: [d.fix] }];
    return d === pairs[0] ? [{ code: "distance", diagnostics: pairs, fixes }] : [];
  });
}

/**
 * The issues of one step: the step itself, or a step that moved with it.
 * Colors too similar have no step: they are issues of the main step of each color, in each mode.
 */
export function stepIssues(diagnostics: readonly Diagnostic[], palette: string, mode: Mode, step: number, isMain: boolean): Diagnostic[] {
  return diagnostics.filter(
    (d) => d.palettes.includes(palette) && (d.code === "distance" ? isMain : d.mode === mode && (d.step === step || d.moved?.includes(step))),
  );
}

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
    else if (root === "palettes" && key === "lightness" && path.length === 3) parts.push(`Vary the lightness of ${name}`);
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
  "no lightness reaches it": "No color reaches it.",
};

/**
 * The message of the engine without the place (the app shows it apart), in the words of the app.
 * A group of steps in quotes gets its name in the app. A color name in quotes stays as it is.
 */
export function issueMessage(diagnostic: Diagnostic): string {
  let text = diagnostic.message.replace(/^"[^"]+" step \d+ \([^)]*\) /, "");
  const contrast = /^has (.+): ([^:]+)\.$/.exec(text);
  if (contrast) text = `Contrast ${contrast[1]!.replace(/([\d.]+) for /g, "$1, target ")}. ${reasons[contrast[2]!] ?? `${contrast[2]}.`}`;
  return (text.charAt(0).toUpperCase() + text.slice(1))
    .replaceAll("the page background", "the background")
    .replaceAll("its limits", "its contrast targets")
    .replaceAll("APCA Lc ", "APCA ")
    .replace(/the override of step (\d+)/g, "step $1, the step set by hand")
    .replace(/against "([^"]+)"/g, (_, category: string) => `against ${groupName(category)}`)
    .replace(/\(of "([^"]+)"\)/g, (_, category: string) => `(a target of ${groupName(category)})`)
    .replace(/"([^"]+)"/g, "$1")
    // The numbers of the difference mean nothing to a designer. The steps editor has the minimum.
    .replace(/: distance [\d.]+, minimum [\d.]+\.$/, ".");
}
