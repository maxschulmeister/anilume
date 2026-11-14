import Color from "colorjs.io";
import type { Mode } from "./base.ts";
import { contrast } from "./contrast.ts";
import type { Config, Palette, PaletteResult } from "./palette.ts";
import type { Gamut, Step } from "./scale.ts";

type Entries = [name: string, value: string][];
/** CSS variables for each mode and gamut. */
type Variables = Record<Mode, Record<Gamut, Entries>>;

const selectors: Record<Mode, string> = { light: ":root, .light, .light-theme", dark: ".dark, .dark-theme" };
const modesOf = (result: PaletteResult) => (["light", "dark"] as const).filter((mode) => result.palettes[0]?.scales[mode]);

function block(selector: string, entries: Entries, indent = ""): string {
  const lines = entries.map(([name, value]) => `${indent}  ${name}: ${value};`);
  return [`${indent}${selector} {`, ...lines, `${indent}}`].join("\n");
}

/** sRGB values first; P3 values for screens that can show them. */
function stylesheet(variables: Variables, modes: readonly Mode[]): string {
  const srgb = modes.map((mode) => block(selectors[mode], variables[mode].srgb));
  const p3 = modes.map((mode) => block(selectors[mode], variables[mode].p3, "    "));
  return [...srgb, `@supports (color: color(display-p3 1 1 1)) {\n  @media (color-gamut: p3) {\n${p3.join("\n")}\n  }\n}`].join("\n\n");
}

function collect(result: PaletteResult, entries: (palette: Palette, steps: Step[], mode: Mode, gamut: Gamut) => Entries): Variables {
  const variables = { light: { srgb: [], p3: [] }, dark: { srgb: [], p3: [] } } as Variables;
  for (const mode of modesOf(result)) {
    for (const gamut of ["srgb", "p3"] as const) {
      for (const palette of result.palettes) variables[mode][gamut].push(...entries(palette, palette.scales[mode]![gamut], mode, gamut));
    }
  }
  return variables;
}

const stepVariables = (result: PaletteResult) =>
  collect(result, (palette, steps) =>
    steps.flatMap((step, i): Entries => [
      [`--${palette.name}-${i + 1}`, step.color],
      [`--${palette.name}-a${i + 1}`, step.alpha],
    ]),
  );

/**
 * CSS variables in the Radix naming: `--brand-1` to `--brand-12` and the alpha colors `--brand-a1` to `--brand-a12`.
 * Light mode on `:root`, dark mode on `.dark`, P3 colors where the screen can show them.
 */
export function toCss(result: PaletteResult): string {
  return `${stylesheet(stepVariables(result), modesOf(result))}\n`;
}

/** Tailwind CSS v4: the CSS variables, a class-based dark variant and theme colors such as `bg-brand-9`. */
export function toTailwind(result: PaletteResult): string {
  const names = result.palettes.flatMap((palette) =>
    palette.scales[modesOf(result)[0]!]!.srgb.flatMap((_, i) => [`${palette.name}-${i + 1}`, `${palette.name}-a${i + 1}`]),
  );
  const theme = block("@theme inline", names.map((name) => [`--color-${name}`, `var(--${name})`]));
  return `@custom-variant dark (&:where(.dark, .dark *));\n\n${stylesheet(stepVariables(result), modesOf(result))}\n\n${theme}\n`;
}

/** Which palette fills each shadcn role. */
export interface ShadcnRoles {
  readonly primary?: string;
  readonly neutral?: string;
  readonly destructive?: string;
  /** Up to 5 palettes for --chart-1 to --chart-5. */
  readonly charts?: readonly string[];
}

const destructiveNames = ["destructive", "negative", "danger", "error"];

function rolesOf(result: PaletteResult, roles: ShadcnRoles) {
  const find = (name: string | undefined, role: string, fallback: () => Palette | undefined) => {
    const palette = name === undefined ? fallback() : result.palettes.find((p) => p.name === name);
    if (!palette) throw new Error(`The shadcn theme needs a ${role} palette${name === undefined ? "; name one in the roles" : `, but there is no palette "${name}"`}`);
    return palette;
  };
  const colors = result.palettes.filter((p) => p.kind === "color");
  const destructive = find(roles.destructive, "destructive", () => colors.find((p) => destructiveNames.includes(p.source)));
  const primary = find(roles.primary, "primary", () => colors.find((p) => p.name === p.source && p !== destructive));
  const neutral = find(roles.neutral, "neutral", () => result.palettes.find((p) => p.kind === "gray"));
  const counted = result.palettes.filter((p) => p.name !== p.source);
  const chartPalettes = roles.charts
    ? roles.charts.map((name) => find(name, "chart", () => undefined))
    : counted.length > 0
      ? counted
      : colors;
  return { primary, neutral, destructive, charts: Array.from({ length: 5 }, (_, i) => chartPalettes[i % chartPalettes.length]!) };
}

/** A step of a category: the first, or the last. */
function pick(palette: Palette, mode: Mode, gamut: Gamut, category: string, which: number | "last"): Step {
  const steps = palette.scales[mode]![gamut].filter((step) => step.category === category);
  const step = which === "last" ? steps.at(-1) : steps[which];
  if (!step) throw new Error(`The shadcn theme needs step ${which === "last" ? "last" : which + 1} of "${category}" in palette "${palette.name}"`);
  return step;
}

/**
 * A shadcn/ui theme: its CSS variables for light and dark mode, and the Tailwind v4 theme that maps them.
 * The roles default to: neutral, the first gray palette; primary, the first color palette; destructive,
 * a palette named destructive, negative, danger or error; charts, the palettes of a count.
 */
export function toShadcn(result: PaletteResult, roles: ShadcnRoles = {}): string {
  const { primary, neutral, destructive, charts } = rolesOf(result, roles);
  const variables = collect(result, () => []);
  for (const mode of modesOf(result)) {
    for (const gamut of ["srgb", "p3"] as const) {
      const n = (category: string, which: number | "last") => pick(neutral, mode, gamut, category, which).color;
      const solid = pick(primary, mode, gamut, "solid", 0).color;
      // Text on the primary solid: white or the darkest neutral text, whichever has more contrast.
      const ink = n("text", "last");
      const onSolid = [ink, gamut === "srgb" ? "#ffffff" : "color(display-p3 1 1 1)"].sort(
        (a, b) => contrast(new Color(b), new Color(solid), "wcag") - contrast(new Color(a), new Color(solid), "wcag"),
      )[0]!;
      const entries: Entries = [
        ["--background", n("background", 0)],
        ["--foreground", ink],
        ["--card", n("background", 0)],
        ["--card-foreground", ink],
        ["--popover", n("background", 0)],
        ["--popover-foreground", ink],
        ["--primary", solid],
        ["--primary-foreground", onSolid],
        ["--secondary", n("component", 0)],
        ["--secondary-foreground", ink],
        ["--muted", n("component", 0)],
        ["--muted-foreground", n("text", 0)],
        ["--accent", n("component", 1)],
        ["--accent-foreground", ink],
        ["--destructive", pick(destructive, mode, gamut, "solid", 0).color],
        ["--border", n("border", 0)],
        ["--input", n("border", 1)],
        ["--ring", pick(primary, mode, gamut, "border", "last").color],
        ...charts.map((palette, i): [string, string] => [`--chart-${i + 1}`, pick(palette, mode, gamut, "solid", 0).color]),
        ["--sidebar", n("background", "last")],
        ["--sidebar-foreground", ink],
        ["--sidebar-primary", solid],
        ["--sidebar-primary-foreground", onSolid],
        ["--sidebar-accent", n("component", 1)],
        ["--sidebar-accent-foreground", ink],
        ["--sidebar-border", n("border", 0)],
        ["--sidebar-ring", pick(primary, mode, gamut, "border", "last").color],
      ];
      variables[mode][gamut].push(...(mode === "light" && gamut === "srgb" ? [["--radius", "0.625rem"] as [string, string]] : []), ...entries);
    }
  }
  const names = variables.light.srgb.map(([name]) => name).filter((name) => name !== "--radius");
  const theme = block("@theme inline", [
    ...names.map((name): [string, string] => [`--color-${name.slice(2)}`, `var(${name})`]),
    ["--radius-sm", "calc(var(--radius) - 4px)"],
    ["--radius-md", "calc(var(--radius) - 2px)"],
    ["--radius-lg", "var(--radius)"],
    ["--radius-xl", "calc(var(--radius) + 4px)"],
  ]);
  return `@custom-variant dark (&:where(.dark, .dark *));\n\n${stylesheet(variables, modesOf(result))}\n\n${theme}\n`;
}

/** The config as JSON, with a link to its schema. */
export function toJson(config: Config): string {
  return `${JSON.stringify(config, null, 2)}\n`;
}
