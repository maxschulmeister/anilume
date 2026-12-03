import Color from "colorjs.io";
import type { Mode } from "./base.ts";
import { contrast } from "./contrast.ts";
import type { Config, Palette, PaletteResult } from "./palette.ts";
import type { Gamut, Step } from "./scale.ts";
import { isTextTarget, textColors, type TextTarget } from "./shape.ts";

type Entries = [name: string, value: string][];
/** CSS variables for each mode and gamut. */
type Variables = Partial<Record<Mode, Record<Gamut, Entries>>>;

const selectors: Record<Mode, string> = { light: ":root, .light", dark: ".dark" };
const gamuts = ["srgb", "p3"] as const;
const modesOf = (result: PaletteResult) => (["light", "dark"] as const).filter((mode) => result.palettes[0]?.scales[mode]);

function block(selector: string, entries: Entries, indent = ""): string {
  const lines = entries.map(([name, value]) => `${indent}  ${name}: ${value};`);
  return [`${indent}${selector} {`, ...lines, `${indent}}`].join("\n");
}

/** Makes the variables of each mode and gamut that the result has. */
function collect(result: PaletteResult, entries: (mode: Mode, gamut: Gamut) => Entries): Variables {
  return Object.fromEntries(
    modesOf(result).map((mode) => [mode, Object.fromEntries(gamuts.map((gamut) => [gamut, entries(mode, gamut)]))]),
  ) as Variables;
}

/** sRGB values first; P3 values for screens that can show them. */
function stylesheet(variables: Variables): string {
  const modes = Object.keys(variables) as Mode[];
  const srgb = modes.map((mode) => block(selectors[mode], variables[mode]!.srgb));
  const p3 = modes.map((mode) => block(selectors[mode], variables[mode]!.p3, "    "));
  return [...srgb, `@supports (color: color(display-p3 1 1 1)) {\n  @media (color-gamut: p3) {\n${p3.join("\n")}\n  }\n}`].join("\n\n");
}

/** Tailwind CSS v4: the variables, a class-based dark variant, and a theme color for each variable. */
function tailwindSheet(variables: Variables): string {
  const names = Object.values(variables)[0]!.srgb.map(([name]) => name);
  const theme = block("@theme inline", names.map((name) => [`--color-${name.slice(2)}`, `var(${name})`]));
  return `@custom-variant dark (&:where(.dark, .dark *));\n\n${stylesheet(variables)}\n\n${theme}\n`;
}

const stepVariables = (result: PaletteResult) =>
  collect(result, (mode, gamut) =>
    result.palettes.flatMap((palette) =>
      palette.scales[mode]![gamut].flatMap((step, i): Entries => [
        [`--${palette.name}-${i + 1}`, step.color],
        [`--${palette.name}-a${i + 1}`, step.alpha],
      ]),
    ),
  );

/**
 * CSS variables in the Radix naming: `--brand-1` to `--brand-12` and the alpha colors `--brand-a1` to `--brand-a12`.
 * Light mode on `:root`, dark mode on `.dark`, P3 colors where the screen can show them.
 */
export function toCss(result: PaletteResult): string {
  return `${stylesheet(stepVariables(result))}\n`;
}

/** Tailwind CSS v4: the CSS variables, a class-based dark variant and theme colors such as `bg-brand-9`. */
export function toTailwind(result: PaletteResult): string {
  return tailwindSheet(stepVariables(result));
}

/** Which palette fills each shadcn role. */
export interface ShadcnRoles {
  readonly primary?: string;
  readonly neutral?: string;
  readonly destructive?: string;
  /** 5 palettes for --chart-1 to --chart-5. */
  readonly charts?: readonly string[];
}

const destructiveNames = ["destructive", "negative", "danger", "error"];

function rolesOf(result: PaletteResult, roles: ShadcnRoles) {
  const named = (name: string, role: string) => {
    const palette = result.palettes.find((p) => p.name === name);
    if (!palette) throw new Error(`The shadcn ${role} role names "${name}", but there is no such palette`);
    return palette;
  };
  const find = (name: string | undefined, role: string, hint: string, fallback: () => Palette | undefined) => {
    const palette = name === undefined ? fallback() : named(name, role);
    if (!palette) throw new Error(`The shadcn theme needs a ${role} palette: ${hint}, or name one in the roles`);
    return palette;
  };
  const colors = result.palettes.filter((p) => p.kind === "color");
  const destructive = find(roles.destructive, "destructive", `add a palette named ${destructiveNames.join(", ")}`, () =>
    colors.find((p) => destructiveNames.includes(p.source)),
  );
  const primary = find(roles.primary, "primary", "add a color palette", () => colors.find((p) => p.name === p.source && p !== destructive));
  const neutral = find(roles.neutral, "neutral", "add a gray palette, for example neutral.tinted", () =>
    result.palettes.find((p) => p.kind === "gray"),
  );
  // Charts need 5 distinct colors: the named ones, else the palettes of a count first, then the other color palettes.
  const free = colors.filter((p) => p !== primary && p !== destructive);
  const charts = roles.charts
    ? roles.charts.map((name) => named(name, "chart"))
    : [...free.filter((p) => p.name !== p.source), ...free.filter((p) => p.name === p.source)].slice(0, 5);
  if (new Set(charts).size !== charts.length) throw new Error("The shadcn chart palettes must be 5 different palettes");
  if (charts.length !== 5) {
    throw new Error(`The shadcn theme needs 5 chart palettes and has ${charts.length}: add categorical(5), or name 5 in the roles`);
  }
  return { primary, neutral, destructive, charts };
}

/** A step of a category: the first, or the last. */
function pick(palette: Palette, mode: Mode, gamut: Gamut, category: string, which: number | "last"): Step {
  const steps = palette.scales[mode]![gamut].filter((step) => step.category === category);
  const step = which === "last" ? steps.at(-1) : steps[which];
  if (!step) {
    throw new Error(`The shadcn theme needs ${which === "last" ? "the last step" : `step ${which + 1}`} of "${category}" in palette "${palette.name}"`);
  }
  return step;
}

/** The text color that the first limit of the solid category on light or dark text asks for. Undefined without such a limit. */
export function solidText(result: PaletteResult): TextTarget | undefined {
  const limit = result.categories.solid?.limits?.find((l) => isTextTarget(l.against));
  return limit?.against as TextTarget | undefined;
}

/** Each text color in each gamut: a hex value for sRGB, a display-p3 color for P3. */
const textStrings = Object.fromEntries(
  Object.entries(textColors).map(([name, hex]) => [name, { srgb: hex, p3: new Color(hex).to("p3").toString({ precision: 4 }) }]),
) as Record<TextTarget, Record<Gamut, string>>;

/** A text color in a gamut: a hex value for sRGB, a display-p3 color for P3. */
export const textColorIn = (target: TextTarget, gamut: Gamut) => textStrings[target][gamut];

/**
 * A shadcn/ui theme: its color variables for light and dark mode, and the Tailwind v4 theme that maps them.
 * The radius stays in your own stylesheet. The roles default to: neutral, the first gray palette;
 * primary, the first color palette; destructive, a palette named destructive, negative, danger or error;
 * charts, the other color palettes (5 are needed).
 */
export function toShadcn(result: PaletteResult, roles: ShadcnRoles = {}): string {
  const { primary, neutral, destructive, charts } = rolesOf(result, roles);
  // Text on the primary solid: the text color of a solid target on light or dark text, the same in both modes.
  // Without one: white, or the darkest neutral text of light mode, whichever has more contrast.
  // The choice is made once for each mode in sRGB, so both gamuts show the same one.
  const target = solidText(result);
  const white = textStrings["light text"];
  const ink = (gamut: Gamut) => pick(neutral, "light", gamut, "text", "last").color;
  const onSolid = Object.fromEntries(
    modesOf(result).map((mode) => {
      if (target) return [mode, (gamut: Gamut) => textColorIn(target, gamut)];
      const solid = new Color(pick(primary, mode, "srgb", "solid", 0).color);
      const useWhite = contrast(new Color(white.srgb), solid, "wcag") >= contrast(new Color(ink("srgb")), solid, "wcag");
      return [mode, (gamut: Gamut) => (useWhite ? white[gamut] : ink(gamut))];
    }),
  ) as Record<Mode, (gamut: Gamut) => string>;

  const variables = collect(result, (mode, gamut): Entries => {
    const n = (category: string, which: number | "last") => pick(neutral, mode, gamut, category, which).color;
    const text = n("text", "last");
    const solid = pick(primary, mode, gamut, "solid", 0).color;
    // The page is the background that the limits are measured against. The ring is the solid step,
    // so a focus ring has at least 3:1 against the page when the solid step does.
    const page = result.contexts[mode]!;
    const ring = solid;
    const foreground = onSolid[mode](gamut);
    return [
      ["--background", page],
      ["--foreground", text],
      ["--card", page],
      ["--card-foreground", text],
      ["--popover", page],
      ["--popover-foreground", text],
      ["--primary", solid],
      ["--primary-foreground", foreground],
      ["--secondary", n("component", 0)],
      ["--secondary-foreground", text],
      ["--muted", n("component", 0)],
      ["--muted-foreground", n("text", 0)],
      ["--accent", n("component", 1)],
      ["--accent-foreground", text],
      ["--destructive", pick(destructive, mode, gamut, "solid", 0).color],
      ["--border", n("border", 0)],
      ["--input", n("border", 1)],
      ["--ring", ring],
      ...charts.map((palette, i): [string, string] => [`--chart-${i + 1}`, pick(palette, mode, gamut, "solid", 0).color]),
      ["--sidebar", n("background", "last")],
      ["--sidebar-foreground", text],
      ["--sidebar-primary", solid],
      ["--sidebar-primary-foreground", foreground],
      ["--sidebar-accent", n("component", 1)],
      ["--sidebar-accent-foreground", text],
      ["--sidebar-border", n("border", 0)],
      ["--sidebar-ring", ring],
    ];
  });
  return tailwindSheet(variables);
}

/** The config as JSON. */
export function toJson(config: Config): string {
  return `${JSON.stringify(config, null, 2)}\n`;
}
